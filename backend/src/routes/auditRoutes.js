const express = require('express');

const { listAuditLogs } = require('../controllers/auditController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.audit_read), listAuditLogs);

module.exports = router;

