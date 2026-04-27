const Employee = require('../models/Employee');

/**
 * Normalize ZKTeco / device user id for matching (same idea as auth fingerprint login).
 * @param {unknown} v
 * @returns {string}
 */
function normalizeDevicePin(v) {
  if (v === '' || v == null) return '';
  const s = String(v).trim();
  if (!s) return '';
  const n = Number(s);
  if (Number.isFinite(n)) return String(Math.trunc(n));
  return s;
}

/**
 * All string variants to try against employeeCode / biometricUserId.
 * @param {unknown} raw
 * @returns {string[]}
 */
function devicePinVariants(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return [];
  const out = new Set([s]);
  const norm = normalizeDevicePin(s);
  if (norm) out.add(norm);
  return [...out];
}

/**
 * Find employee for a company from device punch user id (PIN).
 * Tries biometricUserId and employeeCode with numeric normalization.
 * @param {import('mongoose').Types.ObjectId} companyId
 * @param {unknown} deviceUserIdRaw
 * @returns {Promise<import('mongoose').Document|null>}
 */
async function findEmployeeByDevicePin(companyId, deviceUserIdRaw) {
  const variants = devicePinVariants(deviceUserIdRaw);
  if (!variants.length) return null;

  return Employee.findOne({
    company: companyId,
    $or: [{ biometricUserId: { $in: variants } }, { employeeCode: { $in: variants } }],
  }).select('_id');
}

module.exports = {
  normalizeDevicePin,
  devicePinVariants,
  findEmployeeByDevicePin,
};
