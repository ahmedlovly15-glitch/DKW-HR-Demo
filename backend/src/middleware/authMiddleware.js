const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { permissionListForUser } = require('../utils/resolvePermissions');
async function protect(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [type, token] = header.split(' ');
    if (type !== 'Bearer' || !token) {
      res.status(401);
      throw new Error('Not authorized');
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id)
      .select('-passwordHash')
      .populate('company', 'name slug status')
      .populate('roleId', 'name permissions');
    if (!user) {
      res.status(401);
      throw new Error('Not authorized');
    }

    if (user.role !== 'SuperAdmin') {
      if (!user.company) {
        res.status(401);
        throw new Error('Company context missing');
      }
      if (user.company.status !== 'Active') {
        res.status(403);
        throw new Error('Company is suspended');
      }
    }

    req.user = user;
    req.tenant = { companyId: user.company?._id || null };

    const list = await permissionListForUser(user);
    req.permissions = new Set(list);
    if (user.roleId && user.roleId._id) {
      req.effectiveRole = { type: 'custom', id: user.roleId._id, name: user.roleId.name };
    } else if (user.role !== 'SuperAdmin') {
      req.effectiveRole = { type: 'builtin', name: user.role };
    }
    next();
  } catch (e) {
    res.status(401);
    next(e);
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      return next(new Error('Not authorized'));
    }
    if (!roles.includes(req.user.role)) {
      res.status(403);
      return next(new Error('Forbidden'));
    }
    next();
  };
}

function requireCompany(req, res, next) {
  if (!req.user) {
    res.status(401);
    return next(new Error('Not authorized'));
  }
  if (req.user.role === 'SuperAdmin') return next();
  if (!req.user.company) {
    res.status(401);
    return next(new Error('Company context missing'));
  }
  next();
}

/** Self-service employee APIs (e.g. my advances): any tenant user with a linked Employee record. Avoids 403 when role is Manager/HR but profile is still linked, or legacy/custom role edge cases. */
function requireLinkedEmployeeProfile(req, res, next) {
  if (!req.user) {
    res.status(401);
    return next(new Error('Not authorized'));
  }
  if (!req.user.employee) {
    res.status(400);
    return next(new Error('Employee profile not linked'));
  }
  next();
}

function requirePermission(...perms) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401);
      return next(new Error('Not authorized'));
    }
    const set = req.permissions || new Set();
    const ok = perms.every((p) => set.has(p));
    if (!ok) {
      res.status(403);
      return next(new Error('Forbidden'));
    }
    next();
  };
}

module.exports = { protect, requireRole, requireCompany, requirePermission, requireLinkedEmployeeProfile };

