const express = require('express');
const { body } = require('express-validator');

const {
  listDepartments,
  createDepartment,
  updateDepartment,
  deleteDepartment,
} = require('../controllers/departmentController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/', protect, requireTenant, requirePermission(PERMISSIONS.departments_read), listDepartments);

router.post(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  [body('name').isString().trim().notEmpty().withMessage('Name is required')],
  createDepartment
);

router.patch(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  [
    body('name').optional().isString().trim().notEmpty(),
    body('description').optional().isString().trim(),
  ],
  updateDepartment
);

router.delete(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  deleteDepartment
);

module.exports = router;

