const dayjs = require('dayjs');
const Attendance = require('../models/Attendance');
const CompanySettings = require('../models/CompanySettings');
const Employee = require('../models/Employee');

async function getAttendancePolicy(companyId) {
  const s = await CompanySettings.findOne({ company: companyId }).lean();
  const a = s?.attendance || {};
  const shifts = Array.isArray(a.shifts) ? a.shifts : [];
  return {
    workStartHour: Number.isFinite(a.workStartHour) ? a.workStartHour : 9,
    workStartMinute: Number.isFinite(a.workStartMinute) ? a.workStartMinute : 0,
    graceMinutes: Number.isFinite(a.graceMinutes) ? a.graceMinutes : 15,
    expectedMinutesPerDay: Number.isFinite(a.expectedMinutesPerDay) ? a.expectedMinutesPerDay : 8 * 60,
    shifts,
  };
}

/** Merge company policy with optional branch overrides for an employee. */
async function getAttendancePolicyForEmployee(companyId, employeeId) {
  const base = await getAttendancePolicy(companyId);
  if (!employeeId) return base;
  const emp = await Employee.findById(employeeId).select('branch').populate({ path: 'branch', select: 'attendancePolicy' }).lean();
  const o = emp?.branch?.attendancePolicy;
  if (!o || typeof o !== 'object') return base;
  return {
    workStartHour: Number.isFinite(o.workStartHour) ? o.workStartHour : base.workStartHour,
    workStartMinute: Number.isFinite(o.workStartMinute) ? o.workStartMinute : base.workStartMinute,
    graceMinutes: Number.isFinite(o.graceMinutes) ? o.graceMinutes : base.graceMinutes,
    expectedMinutesPerDay: Number.isFinite(o.expectedMinutesPerDay) ? o.expectedMinutesPerDay : base.expectedMinutesPerDay,
    shifts: base.shifts,
  };
}

function calcLateMinutes(checkInAt, policy) {
  const start = dayjs(checkInAt)
    .startOf('day')
    .add(policy.workStartHour, 'hour')
    .add(policy.workStartMinute, 'minute');
  const grace = start.add(policy.graceMinutes, 'minute');
  const diff = dayjs(checkInAt).diff(grace, 'minute');
  return diff > 0 ? diff : 0;
}

function calcStatus(checkInAt, policy) {
  if (!checkInAt) return 'Absent';
  return calcLateMinutes(checkInAt, policy) > 0 ? 'Late' : 'Present';
}

async function applyPunch({ companyId, employeeId, timestamp, type }) {
  const ts = new Date(timestamp);
  const day = dayjs(ts).format('YYYY-MM-DD');
  const policy = await getAttendancePolicyForEmployee(companyId, employeeId);

  const record = await Attendance.findOneAndUpdate(
    { company: companyId, employee: employeeId, day },
    {
      $setOnInsert: { company: companyId, employee: employeeId, day },
      ...(type === 'in' ? { $min: { checkInAt: ts } } : {}),
      ...(type === 'out' ? { $max: { checkOutAt: ts } } : {}),
    },
    { upsert: true, new: true }
  );

  // If we only have a check-in punch (no check-out yet), avoid showing "late" hours for an incomplete day.
  record.lateMinutes = record.checkInAt && record.checkOutAt ? calcLateMinutes(record.checkInAt, policy) : 0;
  record.status = calcStatus(record.checkInAt, policy);
  if (record.checkInAt && record.checkOutAt) {
    record.minutesWorked = Math.max(0, Math.round((record.checkOutAt - record.checkInAt) / 60000));
  }
  if (record.minutesWorked) {
    const diff = record.minutesWorked - (policy.expectedMinutesPerDay || 0);
    record.overtimeMinutes = diff > 0 ? diff : 0;
    record.earlyLeaveMinutes = diff < 0 ? Math.abs(diff) : 0;
  }
  await record.save();
  return record;
}

module.exports = { applyPunch, getAttendancePolicy, getAttendancePolicyForEmployee, calcLateMinutes, calcStatus };
