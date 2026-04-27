function isPrivateIPv4(ip) {
  const m = String(ip || '').match(/(\d+)\.(\d+)\.(\d+)\.(\d+)/);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 127) return true;
  return false;
}

function internalOnly(req, res, next) {
  const ip = (req.headers['x-forwarded-for'] || req.socket?.remoteAddress || req.ip || '').toString();
  // remoteAddress can be "::ffff:192.168.1.10"
  const normalized = ip.includes('::ffff:') ? ip.split('::ffff:')[1] : ip;
  if (!isPrivateIPv4(normalized)) {
    res.status(403);
    return next(new Error('Forbidden'));
  }
  next();
}

module.exports = { internalOnly };

