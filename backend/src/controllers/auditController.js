const AuditLog = require('../models/AuditLog');

async function listAuditLogs(req, res, next) {
  try {
    const { action, entity, actorId, from, to, limit = 200 } = req.query;
    const filter = { company: req.companyId };
    if (action) filter.action = String(action);
    if (entity) filter.entity = String(entity);
    if (actorId) filter.actor = actorId;
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) filter.createdAt.$lte = new Date(to);
    }

    const items = await AuditLog.find(filter)
      .populate('actor', 'name email role')
      .sort({ createdAt: -1 })
      .limit(Math.min(Number(limit) || 200, 1000));

    res.json({ items });
  } catch (e) {
    next(e);
  }
}

module.exports = { listAuditLogs };

