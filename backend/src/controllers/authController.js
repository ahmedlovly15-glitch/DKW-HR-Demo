const bcrypt = require('bcryptjs');
const { validationResult } = require('express-validator');

const User = require('../models/User');
const Company = require('../models/Company');
const Employee = require('../models/Employee');
const { signToken } = require('../utils/jwt');
const { slugify } = require('../utils/slug');
const { permissionListForUser } = require('../utils/resolvePermissions');

function sendValidationErrors(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    const msg = errors
      .array()
      .map((e) => e.msg)
      .join(', ');
    throw new Error(msg || 'Validation error');
  }
}

async function buildAuthUserPayload(userDoc) {
  const permissions = await permissionListForUser(userDoc);
  return {
    id: userDoc._id,
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    roleId: userDoc.roleId,
    employee: userDoc.employee,
    companyId: userDoc.company,
    permissions,
    mustChangePassword: Boolean(userDoc.mustChangePassword),
  };
}

async function register(req, res, next) {
  try {
    sendValidationErrors(req, res);
    const { name, email, password, role, roleId } = req.body;

    const companyId = req.user?.company?._id || req.user?.company || null;
    const exists = await User.findOne({ company: companyId, email: String(email).toLowerCase() });
    if (exists) {
      res.status(409);
      throw new Error('Email already registered');
    }

    // If roleId provided, ensure it belongs to the same company.
    if (roleId) {
      const CompanyRole = require('../models/CompanyRole');
      const okRole = await CompanyRole.findOne({ _id: roleId, company: companyId }).select('_id');
      if (!okRole) {
        res.status(400);
        throw new Error('Invalid roleId');
      }
    }

    const passwordHash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      company: companyId,
      name,
      email,
      passwordHash,
      role: role || 'Employee',
      roleId: roleId || undefined,
    });

    const token = signToken(user);
    const populated = await User.findById(user._id).populate('roleId', 'name permissions').populate('company', 'name slug status');
    res.status(201).json({
      token,
      user: await buildAuthUserPayload(populated),
    });
  } catch (e) {
    next(e);
  }
}

async function registerCompany(req, res, next) {
  try {
    sendValidationErrors(req, res);
    const { companyName, adminName, adminEmail, password } = req.body;

    const slugBase = slugify(companyName);
    if (!slugBase) {
      res.status(400);
      throw new Error('Invalid company name');
    }

    let slug = slugBase;
    for (let i = 0; i < 5; i += 1) {
      // eslint-disable-next-line no-await-in-loop
      const exists = await Company.findOne({ slug });
      if (!exists) break;
      slug = `${slugBase}-${Math.floor(Math.random() * 10000)}`;
    }

    const company = await Company.create({ name: companyName, slug });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const admin = await User.create({
      company: company._id,
      name: adminName,
      email: String(adminEmail).toLowerCase(),
      passwordHash,
      role: 'Admin',
    });

    const token = signToken(admin);
    const adminPop = await User.findById(admin._id).populate('roleId', 'name permissions').populate('company', 'name slug status');
    res.status(201).json({
      company: { id: company._id, name: company.name, slug: company.slug },
      token,
      user: await buildAuthUserPayload(adminPop),
    });
  } catch (e) {
    next(e);
  }
}

async function login(req, res, next) {
  try {
    sendValidationErrors(req, res);
    const { email, password, companySlug, fingerprintPin } = req.body;

    const pinRaw = fingerprintPin != null && String(fingerprintPin).trim() !== '' ? String(fingerprintPin).trim() : '';
    const pinNorm = (() => {
      if (!pinRaw) return '';
      const n = Number(pinRaw);
      return Number.isFinite(n) ? String(Math.trunc(n)) : pinRaw;
    })();

    let companyId = null;
    if (companySlug) {
      const company = await Company.findOne({ slug: String(companySlug).toLowerCase() });
      if (!company) {
        res.status(401);
        throw new Error('Invalid credentials');
      }
      companyId = company._id;
    } else if (pinNorm) {
      const defSlug = String(process.env.DEFAULT_COMPANY_SLUG || 'demo').toLowerCase();
      const company = await Company.findOne({ slug: defSlug });
      if (!company) {
        res.status(503);
        throw new Error('Default company not found. Run npm run seed or set DEFAULT_COMPANY_SLUG.');
      }
      companyId = company._id;
    }

    let user;
    if (pinNorm) {
      const emp = await Employee.findOne({ company: companyId, biometricUserId: pinNorm });
      if (!emp || !emp.user) {
        res.status(401);
        throw new Error('Invalid credentials');
      }
      user = await User.findById(emp.user).populate('roleId', 'name permissions');
    } else {
      const normalizedEmail = String(email || '')
        .trim()
        .toLowerCase();
      user = await User.findOne({ company: companyId, email: normalizedEmail }).populate('roleId', 'name permissions');
    }

    if (!user) {
      res.status(401);
      throw new Error('Invalid credentials');
    }

    if (user.lockUntil && user.lockUntil.getTime() > Date.now()) {
      res.status(423);
      throw new Error('Account locked. Try again later.');
    }

    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 10) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000); // 15 min
      }
      await user.save();
      res.status(401);
      throw new Error('Invalid credentials');
    }

    // reset counters on successful login
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    const token = signToken(user);
    res.json({
      token,
      user: await buildAuthUserPayload(user),
    });
  } catch (e) {
    next(e);
  }
}

async function changePassword(req, res, next) {
  try {
    sendValidationErrors(req, res);
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id);
    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }
    const ok = await bcrypt.compare(String(currentPassword), user.passwordHash);
    if (!ok) {
      res.status(400);
      throw new Error('Current password is incorrect');
    }
    user.passwordHash = await bcrypt.hash(String(newPassword), 10);
    user.mustChangePassword = false;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

async function me(req, res) {
  res.json({ user: req.user });
}

module.exports = { register, registerCompany, login, changePassword, me };

