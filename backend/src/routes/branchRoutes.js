const express = require('express');
const { body } = require('express-validator');

const { listBranches, createBranch, updateBranch, deleteBranch } = require('../controllers/branchController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/', protect, requireTenant, requirePermission(PERMISSIONS.departments_read), listBranches);

router.post(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  [body('name').isString().trim().notEmpty().withMessage('Name is required')],
  createBranch
);

router.patch(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  [
    body('name').optional().isString().trim().notEmpty(),
    body('address').optional().isString().trim(),
    body('attendancePolicy').optional(),
  ],
  updateBranch
);

router.delete(
  '/:id',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.departments_write),
  deleteBranch
);

module.exports = router;

