const express = require('express');
const { body } = require('express-validator');

const { listRoles, listTemplates, createRole, updateRole, deleteRole } = require('../controllers/companyRoleController');
const { protect, requireRole, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/templates', protect, requireTenant, requireRole('Admin'), requirePermission(PERMISSIONS.roles_manage), listTemplates);

router.get('/', protect, requireTenant, requireRole('Admin'), requirePermission(PERMISSIONS.roles_manage), listRoles);

router.post(
  '/',
  protect,
  requireTenant,
  requireRole('Admin'),
  requirePermission(PERMISSIONS.roles_manage),
  [body('name').isString().trim().notEmpty(), body('permissions').optional().isArray()],
  createRole
);

router.patch(
  '/:id',
  protect,
  requireTenant,
  requireRole('Admin'),
  requirePermission(PERMISSIONS.roles_manage),
  [body('name').optional().isString().trim().notEmpty(), body('permissions').optional().isArray()],
  updateRole
);

router.delete(
  '/:id',
  protect,
  requireTenant,
  requireRole('Admin'),
  requirePermission(PERMISSIONS.roles_manage),
  deleteRole
);

module.exports = router;

