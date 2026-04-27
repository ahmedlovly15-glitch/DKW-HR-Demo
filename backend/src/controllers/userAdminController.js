const { validationResult } = require('express-validator');
const User = require('../models/User');
const CompanyRole = require('../models/CompanyRole');
const { auditLog } = require('../services/audit.service');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listUsers(req, res, next) {
  try {
    const items = await User.find({ company: req.companyId })
      .select('-passwordHash')
      .populate('roleId', 'name')
      .sort({ createdAt: -1 })
      .limit(500);
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function setUserRole(req, res, next) {
  try {
    assertValid(req, res);
    const user = await User.findOne({ _id: req.params.id, company: req.companyId });
    if (!user) {
      res.status(404);
      throw new Error('User not found');
    }

    const roleId = req.body.roleId || null;
    let roleDoc = null;
    if (roleId) {
      roleDoc = await CompanyRole.findOne({ _id: roleId, company: req.companyId }).select('_id name');
      if (!roleDoc) {
        res.status(400);
        throw new Error('Invalid roleId');
      }
    }

    const before = { roleId: user.roleId };
    user.roleId = roleDoc?._id || null;
    await user.save();

    await auditLog({
      req,
      action: 'user.setRole',
      entity: 'User',
      entityId: user._id,
      before,
      after: { roleId: user.roleId },
      meta: { roleName: roleDoc?.name || null },
    });

    const item = await User.findById(user._id).select('-passwordHash').populate('roleId', 'name');
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

module.exports = { listUsers, setUserRole };

