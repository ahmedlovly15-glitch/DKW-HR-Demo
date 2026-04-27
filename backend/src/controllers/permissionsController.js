const RolePermissions = require('../models/RolePermissions');
const { ALL_PERMISSIONS, defaultRolePermissions } = require('../utils/permissions');
const { auditLog } = require('../services/audit.service');

async function getPermissions(req, res, next) {
  try {
    const rp = await RolePermissions.findOne({ company: req.companyId });
    res.json({
      all: ALL_PERMISSIONS,
      roles: rp?.roles || defaultRolePermissions(),
    });
  } catch (e) {
    next(e);
  }
}

async function updatePermissions(req, res, next) {
  try {
    const before = await RolePermissions.findOne({ company: req.companyId }).lean();
    const roles = req.body.roles || {};
    const safe = {};
    const allowedSet = new Set(ALL_PERMISSIONS);

    for (const [role, perms] of Object.entries(roles)) {
      if (!Array.isArray(perms)) continue;
      safe[role] = perms.filter((p) => allowedSet.has(p));
    }

    const rp = await RolePermissions.findOneAndUpdate(
      { company: req.companyId },
      { $set: { roles: safe } },
      { upsert: true, new: true }
    );

    await auditLog({
      req,
      action: 'permissions.update',
      entity: 'RolePermissions',
      entityId: rp?._id,
      before: before?.roles,
      after: rp?.roles,
    });

    res.json({ roles: rp.roles });
  } catch (e) {
    next(e);
  }
}

module.exports = { getPermissions, updatePermissions };

