const express = require('express');

const { kpis } = require('../controllers/reportsController');
const { protect, requireRole, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/kpis', protect, requireTenant, requireRole('Admin', 'HR'), requirePermission(PERMISSIONS.attendance_reports), kpis);

module.exports = router;

