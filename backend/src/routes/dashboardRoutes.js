const express = require('express');
const { getStats, getMeDaily } = require('../controllers/dashboardController');
const { protect, requireRole } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/stats', protect, requireTenant, requireRole('Admin', 'HR'), getStats);
router.get('/me-daily', protect, requireTenant, requireRole('Employee'), getMeDaily);

module.exports = router;
