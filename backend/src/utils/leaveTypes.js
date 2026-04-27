const BUILTIN_LEAVE_TYPES = ['annual', 'casual', 'sick', 'unpaid'];

function normalizeCustomLeaveTypes(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => ({
      code: String(x.code || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .replace(/_+/g, '_'),
      label: String(x.label || '').trim(),
    }))
    .filter((x) => x.code && x.label && !BUILTIN_LEAVE_TYPES.includes(x.code));
}

async function getCompanyCustomLeaveTypes(CompanySettings, companyId) {
  const s = await CompanySettings.findOne({ company: companyId }).select('leave.customTypes').lean();
  return normalizeCustomLeaveTypes(s?.leave?.customTypes);
}

function isAllowedLeaveType(type, customCodes) {
  if (!type || typeof type !== 'string') return false;
  if (BUILTIN_LEAVE_TYPES.includes(type)) return true;
  return customCodes.includes(type);
}

module.exports = {
  BUILTIN_LEAVE_TYPES,
  normalizeCustomLeaveTypes,
  getCompanyCustomLeaveTypes,
  isAllowedLeaveType,
};
