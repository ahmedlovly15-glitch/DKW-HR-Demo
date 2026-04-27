const { validationResult } = require('express-validator');
const CompanyRole = require('../models/CompanyRole');
const { ALL_PERMISSIONS, PERMISSIONS, defaultRolePermissions } = require('../utils/permissions');
const { auditLog } = require('../services/audit.service');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listRoles(req, res, next) {
  try {
    const items = await CompanyRole.find({ company: req.companyId }).sort({ name: 1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

/** Preset permission bundles for quick role creation. */
async function listTemplates(req, res, next) {
  try {
    const d = defaultRolePermissions();
    const items = [
      { id: 'full_hr', name: 'HR — all HR permissions', permissions: [...d.HR] },
      { id: 'manager_team', name: 'Manager — team scope', permissions: [...d.Manager] },
      {
        id: 'payroll_clerk',
        name: 'Payroll clerk',
        permissions: [
          PERMISSIONS.employees_read,
          PERMISSIONS.payroll_read,
          PERMISSIONS.payroll_generate,
          PERMISSIONS.payroll_export,
          PERMISSIONS.payroll_approve,
        ],
      },
      {
        id: 'biometric_ops',
        name: 'Biometric operator',
        permissions: [
          PERMISSIONS.employees_read,
          PERMISSIONS.biometric_devices_manage,
          PERMISSIONS.biometric_sync,
          PERMISSIONS.biometric_map,
          PERMISSIONS.biometric_logs_read,
          PERMISSIONS.attendance_read,
          PERMISSIONS.attendance_reports,
        ],
      },
      {
        id: 'leave_clerk',
        name: 'Leave clerk',
        permissions: [
          PERMISSIONS.employees_read,
          PERMISSIONS.leaves_read,
          PERMISSIONS.leaves_write,
          PERMISSIONS.leaves_approve,
        ],
      },
    ];
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function createRole(req, res, next) {
  try {
    assertValid(req, res);
    const allowed = new Set(ALL_PERMISSIONS);
    const permissions = Array.isArray(req.body.permissions) ? req.body.permissions.filter((p) => allowed.has(p)) : [];
    const item = await CompanyRole.create({ company: req.companyId, name: req.body.name, permissions });
    await auditLog({ req, action: 'companyRole.create', entity: 'CompanyRole', entityId: item._id, after: { name: item.name } });
    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function updateRole(req, res, next) {
  try {
    assertValid(req, res);
    const item = await CompanyRole.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Role not found');
    }
    const before = { name: item.name, permissions: item.permissions };
    if (req.body.name) item.name = req.body.name;
    if (req.body.permissions) {
      const allowed = new Set(ALL_PERMISSIONS);
      item.permissions = Array.isArray(req.body.permissions) ? req.body.permissions.filter((p) => allowed.has(p)) : [];
    }
    await item.save();
    await auditLog({ req, action: 'companyRole.update', entity: 'CompanyRole', entityId: item._id, before, after: { name: item.name, permissions: item.permissions } });
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function deleteRole(req, res, next) {
  try {
    const item = await CompanyRole.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Role not found');
    }
    await auditLog({ req, action: 'companyRole.delete', entity: 'CompanyRole', entityId: item._id, before: { name: item.name } });
    await item.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

module.exports = { listRoles, listTemplates, createRole, updateRole, deleteRole };

