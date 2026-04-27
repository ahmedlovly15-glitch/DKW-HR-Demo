const express = require('express');
const { body, query } = require('express-validator');

const {
  listLeaveTypes,
  listLeaves,
  calendarLeaves,
  applyLeave,
  submitDraft,
  pendingLeaves,
  decideLeave,
} = require('../controllers/leaveController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

router.get('/types', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.leaves_read), listLeaveTypes);

router.get(
  '/calendar',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.leaves_read),
  [query('month').isString().trim().matches(/^\d{4}-\d{2}$/)],
  calendarLeaves
);

router.get(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.leaves_read),
  [query('status').optional().isString(), query('employeeId').optional().isString()],
  listLeaves
);

router.post(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.leaves_write),
  [
    body('employeeId').optional().isString(),
    body('type').isString().trim().notEmpty().withMessage('Leave type is required'),
    body('from').isISO8601().withMessage('from must be ISO date'),
    body('to').isISO8601().withMessage('to must be ISO date'),
    body('reason').optional().isString().trim(),
    body('draft').optional().isBoolean(),
  ],
  applyLeave
);

router.post('/:id/submit', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.leaves_write), submitDraft);

router.get('/pending', protect, requireTenant, requireCompanyId, requirePermission(PERMISSIONS.leaves_approve), pendingLeaves);

router.patch(
  '/:id/decision',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.leaves_approve),
  [
    body('status').isIn(['approved', 'rejected']).withMessage('Invalid status'),
    body('note').optional().isString().trim(),
    body('hrNote').optional().isString().trim(),
  ],
  decideLeave
);

module.exports = router;
