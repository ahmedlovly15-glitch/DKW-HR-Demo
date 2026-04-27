const { normalizeCompanyIdFromUser } = require('../utils/companyContext');

function requireTenant(req, res, next) {
  if (!req.user) {
    res.status(401);
    return next(new Error('Not authorized'));
  }
  if (req.user.role === 'SuperAdmin') {
    req.companyId = null;
    return next();
  }
  if (!req.user.company) {
    res.status(401);
    return next(new Error('Company context missing'));
  }
  req.companyId = normalizeCompanyIdFromUser(req.user);
  if (!req.companyId) {
    res.status(401);
    return next(new Error('Company context missing'));
  }
  next();
}

/** Use after requireTenant on company-scoped resources (blocks SuperAdmin without a company). */
function requireCompanyId(req, res, next) {
  if (!req.companyId) {
    res.status(400);
    return next(new Error('Company context required'));
  }
  next();
}

module.exports = { requireTenant, requireCompanyId, normalizeCompanyIdFromUser };

