const express = require('express');
const { listMyNotifications, markRead } = require('../controllers/notificationController');
const { protect } = require('../middleware/authMiddleware');
const { requireTenant } = require('../middleware/tenantMiddleware');

const router = express.Router();

router.get('/me', protect, requireTenant, listMyNotifications);
router.patch('/:id/read', protect, requireTenant, markRead);

module.exports = router;

