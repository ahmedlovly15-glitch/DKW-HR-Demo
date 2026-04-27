const RolePermissions = require('../models/RolePermissions');
const { defaultRolePermissions, ALL_PERMISSIONS } = require('./permissions');

/**
 * Effective permission strings for a user document (same rules as `protect` middleware).
 * SuperAdmin gets every permission so UI + APIs stay consistent for full access.
 */
async function permissionListForUser(user) {
  if (!user) return [];
  if (user.role === 'SuperAdmin') return [...ALL_PERMISSIONS];
  if (user.roleId && Array.isArray(user.roleId.permissions)) {
    return [...user.roleId.permissions];
  }
  const companyId = user.company?._id || user.company;
  if (!companyId) return [];
  const rp = await RolePermissions.findOne({ company: companyId });
  const roles = rp?.roles || defaultRolePermissions();
  return [...(roles[user.role] || [])];
}

module.exports = { permissionListForUser };
