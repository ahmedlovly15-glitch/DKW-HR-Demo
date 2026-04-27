const Notification = require('../models/Notification');

async function listMyNotifications(req, res, next) {
  try {
    const q = { user: req.user._id };
    if (req.user.role !== 'SuperAdmin' && req.user.company) {
      q.company = req.user.company._id;
    }
    const items = await Notification.find(q).sort({ createdAt: -1 }).limit(50);
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function markRead(req, res, next) {
  try {
    const q = { _id: req.params.id, user: req.user._id };
    if (req.user.role !== 'SuperAdmin' && req.user.company) {
      q.company = req.user.company._id;
    }
    const item = await Notification.findOne(q);
    if (!item) {
      res.status(404);
      throw new Error('Notification not found');
    }
    item.readAt = new Date();
    await item.save();
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

module.exports = { listMyNotifications, markRead };

