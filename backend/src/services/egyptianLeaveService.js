const dayjs = require('dayjs');
const Leave = require('../models/Leave');
const CompanySettings = require('../models/CompanySettings');
const { normalizeCustomLeaveTypes } = require('../utils/leaveTypes');

const BASE_ANNUAL = 21;
const EXTENDED_ANNUAL = 30;
const CASUAL_CAP = 6;
const SERVICE_YEARS_FOR_EXTENDED = 10;
const AGE_FOR_EXTENDED = 50;

function getServiceYearWindowContainingDate(hireDate, dateInYear) {
  const d = dayjs(dateInYear).startOf('day');
  if (!hireDate) {
    const y = d.year();
    return {
      start: dayjs(`${y}-01-01`).startOf('day'),
      end: dayjs(`${y}-12-31`).endOf('day'),
    };
  }
  const h = dayjs(hireDate).startOf('day');
  const ref = d;
  let n = ref.diff(h, 'year');
  let start = h.add(n, 'year');
  if (start.isAfter(ref)) {
    n -= 1;
    start = h.add(n, 'year');
  }
  const end = start.add(1, 'year').subtract(1, 'day').endOf('day');
  return { start, end };
}

function completedYearsOfService(hireDate, ref = new Date()) {
  if (!hireDate) return 0;
  return Math.max(0, dayjs(ref).diff(dayjs(hireDate), 'year'));
}

function ageOnDate(dateOfBirth, ref = new Date()) {
  if (!dateOfBirth) return null;
  return dayjs(ref).diff(dayjs(dateOfBirth), 'year');
}

function extendedAnnualReason(employee, refDate = new Date()) {
  const yos = completedYearsOfService(employee.hireDate, refDate);
  if (yos >= SERVICE_YEARS_FOR_EXTENDED) return '10_years_service';
  const age = ageOnDate(employee.dateOfBirth, refDate);
  if (age != null && age >= AGE_FOR_EXTENDED) return 'age_50';
  return null;
}

function casualCapForEmployee(employee) {
  return CASUAL_CAP + (Number(employee.leaveHrCredits?.casualExtraDays) || 0);
}

function computeAnnualEntitlement(employee, refDate = new Date()) {
  const reason = extendedAnnualReason(employee, refDate);
  const base = reason ? EXTENDED_ANNUAL : BASE_ANNUAL;
  const adj = Number(employee.annualLeaveAdjustmentDays) || 0;
  const hrEx = Number(employee.leaveHrCredits?.annualExtraDays) || 0;
  return { days: Math.max(0, base + adj + hrEx), extended: Boolean(reason), reason, baseBeforeAdjustment: base };
}

async function sumLeaveDaysInWindow(LeaveModel, { companyId, employeeId, types, window, statusIn, excludeLeaveId }) {
  const match = {
    company: companyId,
    employee: employeeId,
    type: { $in: types },
    status: { $in: statusIn },
    from: { $lte: window.end.toDate() },
    to: { $gte: window.start.toDate() },
  };
  if (excludeLeaveId) match._id = { $ne: excludeLeaveId };
  const docs = await LeaveModel.find(match).select('days').lean();
  return docs.reduce((a, x) => a + (Number(x.days) || 0), 0);
}

async function validateAnnualCasualLeaveOrThrow({
  employee,
  type,
  days,
  fromDate,
  LeaveModel = Leave,
  companyId,
  excludeLeaveId,
}) {
  if (type !== 'annual' && type !== 'casual') return;
  const win = getServiceYearWindowContainingDate(employee.hireDate, fromDate);
  const ref = dayjs(fromDate).toDate();
  const { days: E } = computeAnnualEntitlement(employee, ref);

  const poolOthers = await sumLeaveDaysInWindow(LeaveModel, {
    companyId,
    employeeId: employee._id,
    types: ['annual', 'casual'],
    window: win,
    statusIn: ['approved', 'pending'],
    excludeLeaveId,
  });
  if (poolOthers + days > E) {
    throw new Error(
      `Leave exceeds annual entitlement for this service year (${E} days including casual, per Law 12/2003)`
    );
  }
  if (type === 'casual') {
    const cap = casualCapForEmployee(employee);
    const casualOthers = await sumLeaveDaysInWindow(LeaveModel, {
      companyId,
      employeeId: employee._id,
      types: ['casual'],
      window: win,
      statusIn: ['approved', 'pending'],
      excludeLeaveId,
    });
    if (casualOthers + days > cap) {
      throw new Error(`Casual leave (عارضة) cannot exceed ${cap} days per service year`);
    }
  }
}

async function buildEmployeeLeaveSummary({ employee, companyId, LeaveModel = Leave }) {
  const ref = new Date();
  const win = getServiceYearWindowContainingDate(employee.hireDate, ref);
  const ent = computeAnnualEntitlement(employee, ref);
  const casualCap = casualCapForEmployee(employee);
  const settings = await CompanySettings.findOne({ company: companyId }).select('leave.customTypes').lean();
  const customTypes = normalizeCustomLeaveTypes(settings?.leave?.customTypes || []);

  const annualUsedApproved = await sumLeaveDaysInWindow(LeaveModel, {
    companyId,
    employeeId: employee._id,
    types: ['annual'],
    window: win,
    statusIn: ['approved'],
    excludeLeaveId: null,
  });
  const casualUsedApproved = await sumLeaveDaysInWindow(LeaveModel, {
    companyId,
    employeeId: employee._id,
    types: ['casual'],
    window: win,
    statusIn: ['approved'],
    excludeLeaveId: null,
  });
  const sickUsedApproved = await sumLeaveDaysInWindow(LeaveModel, {
    companyId,
    employeeId: employee._id,
    types: ['sick'],
    window: win,
    statusIn: ['approved'],
    excludeLeaveId: null,
  });
  const poolUsed = annualUsedApproved + casualUsedApproved;
  const poolRemaining = Math.max(0, ent.days - poolUsed);
  const casualRemaining = Math.max(0, Math.min(casualCap - casualUsedApproved, poolRemaining));

  const sickEntitled =
    employee.leaveHrCredits?.sickEntitledDays != null && Number.isFinite(Number(employee.leaveHrCredits.sickEntitledDays))
      ? Number(employee.leaveHrCredits.sickEntitledDays)
      : null;
  const sickRemaining = sickEntitled == null ? null : Math.max(0, sickEntitled - sickUsedApproved);

  const rows = [
    {
      key: 'annual',
      label: null,
      entitled: ent.days,
      used: annualUsedApproved,
      remaining: Math.max(0, ent.days - poolUsed),
    },
    {
      key: 'casual',
      label: null,
      entitled: casualCap,
      used: casualUsedApproved,
      remaining: casualRemaining,
    },
    {
      key: 'sick',
      label: null,
      entitled: sickEntitled,
      used: sickUsedApproved,
      remaining: sickRemaining,
    },
  ];

  for (const ct of customTypes) {
    // eslint-disable-next-line no-await-in-loop
    const used = await sumLeaveDaysInWindow(LeaveModel, {
      companyId,
      employeeId: employee._id,
      types: [ct.code],
      window: win,
      statusIn: ['approved'],
      excludeLeaveId: null,
    });
    rows.push({
      key: `custom:${ct.code}`,
      label: ct.label,
      code: ct.code,
      entitled: null,
      used,
      remaining: null,
    });
  }

  return {
    law: {
      act: 'Egypt Labor Law 12/2003 (annual leave framework)',
      serviceYear: { start: win.start.toISOString(), end: win.end.toISOString() },
      annualEntitlementDays: ent.days,
      baseTierDays: ent.baseBeforeAdjustment,
      extendedAnnual: ent.extended,
      extendedReason: ent.reason,
      casualCapPerYear: casualCap,
      yearsOfService: completedYearsOfService(employee.hireDate, ref),
      age: ageOnDate(employee.dateOfBirth, ref),
      adjustmentDays: Number(employee.annualLeaveAdjustmentDays) || 0,
      hrAnnualExtra: Number(employee.leaveHrCredits?.annualExtraDays) || 0,
      hrCasualExtra: Number(employee.leaveHrCredits?.casualExtraDays) || 0,
    },
    rows,
  };
}

module.exports = {
  getServiceYearWindowContainingDate,
  computeAnnualEntitlement,
  casualCapForEmployee,
  validateAnnualCasualLeaveOrThrow,
  buildEmployeeLeaveSummary,
  CASUAL_CAP,
  BASE_ANNUAL,
  EXTENDED_ANNUAL,
};
