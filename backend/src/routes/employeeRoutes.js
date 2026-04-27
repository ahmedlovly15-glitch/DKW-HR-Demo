const express = require('express');
const multer = require('multer');
const { body } = require('express-validator');

const {
  listEmployees,
  getEmployee,
  getMyEmployee,
  createEmployee,
  updateEmployee,
  addEmployeeDocument,
  removeEmployeeDocument,
  deleteEmployee,
  importFingerprintExcel,
} = require('../controllers/employeeController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');
const { createUploader } = require('../utils/upload');

const router = express.Router();
const docUpload = createUploader({ subdir: 'employee-docs' });
const xlsxUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
});

router.get(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_read),
  listEmployees
);
router.get('/me', protect, requireTenant, getMyEmployee);

router.post(
  '/import-fingerprint-xlsx',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  xlsxUpload.single('file'),
  importFingerprintExcel
);

router.post(
  '/:id/documents',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  docUpload.single('file'),
  addEmployeeDocument
);
router.delete(
  '/:id/documents/:storedName',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  removeEmployeeDocument
);

router.get(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_read),
  getEmployee
);

router.post(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  [
    body('name').isString().trim().notEmpty().withMessage('Name is required'),
    body('employeeCode').optional().isString().trim().notEmpty(),
    body('branch').optional().isString().trim().notEmpty(),
    body('email').optional({ checkFalsy: true }).isEmail().withMessage('Valid email is required'),
    body('salary').isNumeric().withMessage('Salary is required'),
    body('status').optional().isIn(['Active', 'Inactive']),
    body('department').optional().isString(),
    body('hireDate').optional().isISO8601(),
    body('biometricUserId').optional().isString(),
  ],
  createEmployee
);

router.patch(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  [
    body('name').optional().isString().trim().notEmpty(),
    body('employeeCode').optional().isString().trim().notEmpty(),
    body('branch').optional().isString().trim().notEmpty(),
    body('email').optional().isEmail(),
    body('salary').optional().isNumeric(),
    body('status').optional().isIn(['Active', 'Inactive']),
    body('department').optional().isString(),
    body('hireDate').optional().isISO8601(),
    body('biometricUserId').optional({ nullable: true }),
  ],
  updateEmployee
);

router.delete(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.employees_write),
  deleteEmployee
);

module.exports = router;

