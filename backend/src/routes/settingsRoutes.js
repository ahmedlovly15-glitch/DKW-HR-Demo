const express = require('express');

const { getSettings, updateSettings } = require('../controllers/settingsController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.company_manage), getSettings);
router.put('/', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.company_manage), updateSettings);

module.exports = router;

