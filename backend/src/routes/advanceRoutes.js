const express = require('express');
const { body } = require('express-validator');

const { createAdvance, myAdvances, pendingAdvances, decideAdvance } = require('../controllers/advanceController');
const { protect, requirePermission, requireLinkedEmployeeProfile } = require('../middleware/authMiddleware');
const { requireTenant, requireCompanyId } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

/** Own advances: linked Employee profile required; no advances.read/write permission (custom roles were blocking). */
router.post(
  '/',
  protect,
  requireTenant,
  requireCompanyId,
  requireLinkedEmployeeProfile,
  [body('amount').isNumeric().withMessage('amount is required'), body('reason').optional().isString().trim()],
  createAdvance
);

router.get('/me', protect, requireTenant, requireCompanyId, requireLinkedEmployeeProfile, myAdvances);

router.get(
  '/pending',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.advances_approve),
  pendingAdvances
);

router.patch(
  '/:id/decision',
  protect,
  requireTenant,
  requireCompanyId,
  requirePermission(PERMISSIONS.advances_approve),
  [
    body('status').isIn(['approved', 'rejected']).withMessage('status must be approved|rejected'),
    body('installmentsCount').optional().isInt({ min: 1, max: 60 }),
    body('startMonth').optional().isString(),
    body('note').optional().isString().trim(),
  ],
  decideAdvance
);

module.exports = router;

