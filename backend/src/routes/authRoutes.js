const express = require('express');
const { body } = require('express-validator');
const { isEmail } = require('validator');

const { register, registerCompany, login, changePassword, me } = require('../controllers/authController');
const { protect, requireRole, requirePermission } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');
const User = require('../models/User');
const { authLimiter, loginLimiter } = require('../middleware/rateLimit');
const { listUsers, setUserRole } = require('../controllers/userAdminController');
const { PERMISSIONS } = require('../utils/permissions');

const router = express.Router();

/** Remove useless email values so PIN-only login never runs email validators on "", null, etc. */
function normalizeLoginBody(req, _res, next) {
  if (!req.body) return next();
  const e = req.body.email;
  if (e === undefined) return next();
  if (e === null || String(e).trim() === '') delete req.body.email;
  next();
}

/**
 * @openapi
 * /api/auth/register-company:
 *   post:
 *     summary: Register company and its admin
 *     tags: [Auth]
 */
router.post(
  '/register-company',
  authLimiter,
  [
    body('companyName').isString().trim().notEmpty().withMessage('Company name is required'),
    body('adminName').isString().trim().notEmpty().withMessage('Admin name is required'),
    body('adminEmail').isEmail().withMessage('Valid admin email is required'),
    body('password').isString().isLength({ min: 6 }).withMessage('Password must be at least 6 chars'),
  ],
  registerCompany
);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     summary: Login
 *     tags: [Auth]
 */
router.post(
  '/login',
  loginLimiter,
  normalizeLoginBody,
  [
    body('password').isString().notEmpty().withMessage('Password is required'),
    body('companySlug').optional({ checkFalsy: true }).isString().trim(),
    body('fingerprintPin').optional({ checkFalsy: true }).isString().trim(),
    body('email').optional().isString().trim(),
    body().custom((_, { req }) => {
      const fp = req.body.fingerprintPin != null && String(req.body.fingerprintPin).trim() !== '';
      const rawEm = req.body.email;
      const em = rawEm != null && String(rawEm).trim() !== '';
      if (!fp && !em) throw new Error('Provide email or fingerprint PIN');
      if (fp && em) throw new Error('Use either email or fingerprint PIN, not both');
      if (em && !isEmail(String(rawEm).trim())) throw new Error('Valid email is required');
      return true;
    }),
  ],
  login
);

router.post(
  '/change-password',
  protect,
  [
    body('currentPassword').isString().notEmpty().withMessage('Current password is required'),
    body('newPassword').isString().isLength({ min: 6 }).withMessage('New password must be at least 6 characters'),
  ],
  changePassword
);

router.get('/me', protect, me);

// company-scoped user creation (Admin/HR). SuperAdmin should manage companies elsewhere.
router.post(
  '/users',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.company_manage),
  [
    body('name').isString().trim().notEmpty(),
    body('email').isEmail(),
    body('password').isString().isLength({ min: 6 }),
    body('role').isIn(['HR', 'Manager', 'Employee']).withMessage('Invalid role'),
    body('roleId').optional().isString(),
  ],
  register
);

router.get('/users', protect, requireTenant, requireRole('Admin', 'HR'), requirePermission(PERMISSIONS.company_manage), listUsers);
router.patch(
  '/users/:id/role',
  protect,
  requireTenant,
  requireRole('Admin', 'HR'),
  requirePermission(PERMISSIONS.company_manage),
  [body('roleId').optional().isString()],
  setUserRole
);

module.exports = router;

