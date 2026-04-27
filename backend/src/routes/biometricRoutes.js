const express = require('express');
const { body } = require('express-validator');

const {
  listDevices,
  createDevice,
  updateDevice,
  deleteDevice,
  testConnection,
  syncNow,
  syncAll,
  demoLogs,
  receiveLog,
  listLogs,
  listUnmappedLogs,
  mapPinToEmployee,
  devicesStatus,
  relinkLogs,
  branchReport,
  getSchedulerConfig,
  setSchedulerConfig,
} = require('../controllers/biometricController');
const { protect } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { requirePermission } = require('../middleware/authMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

// Admin panel endpoints
router.get('/devices', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.biometric_devices_manage), listDevices);
router.post(
  '/devices',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  [
    body('name').isString().trim().notEmpty(),
    body('ip').isString().trim().notEmpty(),
    body('port').optional().isInt({ min: 1, max: 65535 }),
    body('commKey').optional().isInt({ min: 0 }),
    body('timeoutMs').optional().isInt({ min: 1000, max: 60000 }),
    body('branch').optional().isString().trim().notEmpty(),
  ],
  createDevice
);
router.patch(
  '/devices/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  [
    body('name').optional().isString().trim().notEmpty(),
    body('ip').optional().isString().trim().notEmpty(),
    body('port').optional().isInt({ min: 1, max: 65535 }),
    body('commKey').optional().isInt({ min: 0 }),
    body('timeoutMs').optional().isInt({ min: 1000, max: 60000 }),
    body('status').optional().isIn(['Active', 'Disabled']),
    body('branch').optional().isString().trim().notEmpty(),
  ],
  updateDevice
);
router.delete(
  '/devices/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  deleteDevice
);

router.post(
  '/devices/:id/test',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  testConnection
);
router.post(
  '/devices/sync-all',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_sync),
  syncAll
);
router.post(
  '/devices/:id/sync',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_sync),
  syncNow
);
router.post(
  '/devices/:id/demo-logs',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_sync),
  demoLogs
);

// Fingerprint logs report
router.get(
  '/logs',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_logs_read),
  listLogs
);

router.get(
  '/logs/unmapped',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_map),
  listUnmappedLogs
);

router.post(
  '/map-pin',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_map),
  [body('deviceUserId').isString().trim().notEmpty(), body('employeeId').isString().trim().notEmpty()],
  mapPinToEmployee
);

// Push mode (optional) - keep protected by tenant auth + internal only + secret header
router.post(
  '/receive-log',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_sync),
  [body('deviceId').isString(), body('logs').isArray()],
  receiveLog
);

// Runtime status across devices (online/offline + last attempt/error)
router.get(
  '/devices/status',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  devicesStatus
);

// Re-link previously unmapped logs to employees (after assigning biometricUserId)
router.post(
  '/logs/relink',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_map),
  [body('limit').optional().isInt({ min: 1, max: 2000 })],
  relinkLogs
);

// Branch fingerprint report (employees + their punches in range)
router.get(
  '/reports/branch/:branchId',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_logs_read),
  branchReport
);

// Scheduler control (start/stop + interval)
router.get(
  '/scheduler',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  getSchedulerConfig
);
router.post(
  '/scheduler',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.biometric_devices_manage),
  [
    body('enabled').optional().isBoolean(),
    body('intervalMinutes').optional().isInt({ min: 1, max: 720 }),
    body('schedule').optional().isString().trim().notEmpty(),
  ],
  setSchedulerConfig
);

module.exports = router;

