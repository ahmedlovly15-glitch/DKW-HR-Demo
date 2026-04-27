const CompanySettings = require('../models/CompanySettings');
const { normalizeCustomLeaveTypes } = require('../utils/leaveTypes');

async function getSettings(req, res, next) {
  try {
    const item =
      (await CompanySettings.findOne({ company: req.companyId })) ||
      (await CompanySettings.create({ company: req.companyId }));
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function updateSettings(req, res, next) {
  try {
    const updates = req.body || {};
    const item =
      (await CompanySettings.findOne({ company: req.companyId })) ||
      (await CompanySettings.create({ company: req.companyId }));

    if (updates.attendance) {
      item.attendance = { ...item.attendance.toObject?.(), ...item.attendance, ...updates.attendance };
    }
    if (updates.leave) {
      const nextLeave = { ...(item.leave?.toObject?.() || item.leave || {}), ...updates.leave };
      if (updates.leave.customTypes !== undefined) {
        nextLeave.customTypes = normalizeCustomLeaveTypes(updates.leave.customTypes);
      }
      item.leave = nextLeave;
    }
    if (updates.advances) {
      item.advances = { ...(item.advances?.toObject?.() || item.advances || {}), ...updates.advances };
    }

    await item.save();
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

module.exports = { getSettings, updateSettings };

