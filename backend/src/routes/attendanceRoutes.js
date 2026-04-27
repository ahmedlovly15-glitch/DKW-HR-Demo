const express = require('express');
const { body, query } = require('express-validator');

const {
  listAttendance,
  checkIn,
  checkOut,
  deviceLog,
  monthlyReport,
  dailySheetReport,
  payrollMonthlyReport,
  exportPayrollMonthlyExcel,
  exportAttendanceExcel,
  exportAttendanceSummaryExcel,
  recalcAttendance,
} = require('../controllers/attendanceController');
const { protect, requireRole, requirePermission, requireLinkedEmployeeProfile } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

// Attendance listing:
// - Admin/HR: can list across company (optionally filtered by employeeId) with attendance.read permission
// - Employee: can list their own attendance (self-service) if linked to an Employee profile
function allowAttendanceList(req, res, next) {
  if (req.user?.role === 'Employee') return requireLinkedEmployeeProfile(req, res, next);
  return requireRole('Admin', 'HR')(req, res, (err) => {
    if (err) return next(err);
    return requirePermission(PERMISSIONS.attendance_read)(req, res, next);
  });
}

router.get(
  '/',
  protect,
  requireTenant,
  allowAttendanceList,
  [
    query('from').optional().isISO8601().withMessage('from must be ISO date'),
    query('to').optional().isISO8601().withMessage('to must be ISO date'),
    query('employeeId').optional().isString(),
  ],
  listAttendance
);

router.post(
  '/check-in',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_write),
  [body('employeeId').optional().isString()],
  checkIn
);

router.patch(
  '/:id/check-out',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_write),
  checkOut
);

// biometric / device integration (company-scoped)
router.post(
  '/device-log',
  protect,
  requireTenant,
  requirePermission(PERMISSIONS.biometric_sync),
  [
    body('deviceId').optional().isString(),
    body('logs').isArray().withMessage('logs array is required'),
    body('logs.*.deviceUserId').optional().isString(),
    body('logs.*.email').optional().isEmail(),
    body('logs.*.timestamp').isString().withMessage('timestamp is required'),
    body('logs.*.type').isIn(['in', 'out']).withMessage('type must be in|out'),
  ],
  deviceLog
);

router.get(
  '/report/monthly',
  protect,
  requireTenant,
  requirePermission(PERMISSIONS.attendance_reports),
  [query('month').isString()],
  monthlyReport
);

router.get(
  '/report/payroll-monthly',
  protect,
  requireTenant,
  requirePermission(PERMISSIONS.attendance_reports),
  [query('month').isString(), query('branchId').optional().isString(), query('employeeId').optional().isString()],
  payrollMonthlyReport
);

router.get(
  '/export/payroll-monthly-excel',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_reports),
  [query('month').isString(), query('branchId').optional().isString(), query('employeeId').optional().isString()],
  exportPayrollMonthlyExcel
);

router.get(
  '/report/daily-sheet',
  protect,
  requireTenant,
  requirePermission(PERMISSIONS.attendance_reports),
  [
    query('month').isString(),
    query('branchId').optional().isString(),
    query('employeeId').optional().isString(),
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 500 }),
  ],
  dailySheetReport
);
router.get(
  '/export/excel',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_reports),
  [query('month').isString()],
  exportAttendanceExcel
);
router.get(
  '/export/summary-excel',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_reports),
  [query('month').isString(), query('employeeId').optional().isString()],
  exportAttendanceSummaryExcel
);

router.post(
  '/recalc',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.attendance_reports),
  [body('month').isString(), body('employeeId').optional().isString()],
  recalcAttendance
);

module.exports = router;

