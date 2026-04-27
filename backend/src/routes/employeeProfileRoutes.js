const express = require('express');
const { body } = require('express-validator');

const { getEmployeeProfile, patchEmployeeProfile } = require('../controllers/employeeController');
const { protect, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const { PERMISSIONS } = require('../utils/permissions');

/**
 * Mounted at /api/employees/profile so paths are /api/employees/profile/:id
 * (registered before /api/employees to avoid any router matching quirks).
 */
const router = express.Router();

router.get('/:id', protect, requireTenant, getEmployeeProfile);
router.patch(
  '/:id',
  protect,
  requireTenant,
  requirePermission(PERMISSIONS.employees_write),
  [
    body('name').optional().isString().trim().notEmpty(),
    body('biometricUserId').optional({ nullable: true }),
    body('position').optional({ nullable: true }),
    body('manager').optional({ nullable: true }).isMongoId().withMessage('Invalid manager'),
    body('dateOfBirth').optional({ nullable: true }).isISO8601(),
    body('annualLeaveAdjustmentDays').optional().isNumeric(),
    body('leaveHrCredits').optional(),
  ],
  patchEmployeeProfile
);

module.exports = router;
