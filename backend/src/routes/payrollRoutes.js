const express = require('express');

const {
  listPayroll,
  generatePayroll,
  myPayroll,
  exportPayrollExcel,
  approvePayrollMonth,
  lockPayrollMonth,
  getPayrollPdf,
  closePayrollMonth,
} = require('../controllers/payrollController');
const { protect, requireRole, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get(
  '/',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.payroll_read),
  listPayroll
);
router.post(
  '/generate',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.payroll_generate),
  generatePayroll
);
router.post(
  '/:month/approve',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.payroll_approve),
  approvePayrollMonth
);
router.post(
  '/:month/lock',
  protect,
  requireTenant,
  requireRole('Admin'),
  requirePermission(PERMISSIONS.payroll_lock),
  lockPayrollMonth
);

// Prepare month payroll by snapshotting attendance summary into Payroll records.
// This is useful before approval/lock to keep numbers stable and ready for payroll close.
router.post(
  '/:month/close',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.payroll_generate),
  closePayrollMonth
);
router.get(
  '/export/excel',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.payroll_export),
  exportPayrollExcel
);
router.get('/me', protect, requireTenant, requirePermission(PERMISSIONS.payroll_read), myPayroll);
router.get('/:id/pdf', protect, requireTenant, requirePermission(PERMISSIONS.payroll_read), getPayrollPdf);

module.exports = router;

