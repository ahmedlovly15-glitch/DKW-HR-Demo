const mongoose = require('mongoose');

/**
 * Resolve Company ObjectId from req.user.company (populated doc, raw ObjectId, or 24-char hex string).
 */
function normalizeCompanyIdFromUser(user) {
  if (!user?.company) return null;
  const c = user.company;

  if (c instanceof mongoose.Types.ObjectId) return c;

  if (typeof c === 'object' && c != null) {
    const inner = c._id != null ? c._id : c.id;
    if (inner instanceof mongoose.Types.ObjectId) return inner;
    if (typeof inner === 'string' && /^[a-fA-F0-9]{24}$/.test(inner)) {
      return new mongoose.Types.ObjectId(inner);
    }
  }

  if (typeof c === 'string' && /^[a-fA-F0-9]{24}$/.test(c)) {
    return new mongoose.Types.ObjectId(c);
  }

  return null;
}

module.exports = { normalizeCompanyIdFromUser };
