const AuditLog = require('../models/AuditLog');

async function auditLog({
  req,
  action,
  entity,
  entityId,
  before,
  after,
  meta,
}) {
  try {
    await AuditLog.create({
      company: req.companyId || req.user?.company?._id || null,
      actor: req.user?._id || null,
      action,
      entity,
      entityId: entityId != null ? String(entityId) : undefined,
      ip: req.headers['x-forwarded-for']?.split(',')?.[0]?.trim() || req.socket?.remoteAddress,
      userAgent: req.headers['user-agent'],
      before,
      after,
      meta,
    });
  } catch {
    // swallow audit failures
  }
}

module.exports = { auditLog };

