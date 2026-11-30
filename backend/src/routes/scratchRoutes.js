const express = require('express');
const rateLimit = require('express-rate-limit');
const { play, reveal, listCards, desk } = require('../controllers/scratchController');
const { protect, requireRole } = require('../middleware/authMiddleware');

const router = express.Router();

const scratchPublicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.SCRATCH_PUBLIC_LIMIT || 40),
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات كتير. استنى دقيقة وحاول تاني.', status: 'rate_limited' },
});

router.post('/play', scratchPublicLimiter, play);
router.post('/reveal', scratchPublicLimiter, reveal);
router.get('/desk', scratchPublicLimiter, desk);
router.get('/cards', protect, requireRole('SuperAdmin', 'Admin', 'HR'), listCards);

module.exports = router;
