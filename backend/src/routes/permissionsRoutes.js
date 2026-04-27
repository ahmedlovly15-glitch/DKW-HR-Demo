const express = require('express');

const { getPermissions, updatePermissions } = require('../controllers/permissionsController');
const { protect, requireRole, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

// Admin manages company permissions
router.get('/', protect, requireTenant, requireRole('Admin'), requirePermission(PERMISSIONS.roles_manage), getPermissions);
router.put('/', protect, requireTenant, requireRole('Admin'), requirePermission(PERMISSIONS.roles_manage), updatePermissions);

module.exports = router;

