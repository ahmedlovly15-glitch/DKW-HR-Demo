const dayjs = require('dayjs');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Payroll = require('../models/Payroll');
const Advance = require('../models/Advance');
const AttendanceLog = require('../models/AttendanceLog');
const BiometricDevice = require('../models/BiometricDevice');

async function getStats(req, res, next) {
  try {
    const employeesCount = await Employee.countDocuments({ company: req.companyId });
    const activeEmployeesCount = await Employee.countDocuments({ company: req.companyId, status: 'Active' });
    const pendingLeavesCount = await Leave.countDocuments({ company: req.companyId, status: 'pending' });

    const today = new Date().toISOString().slice(0, 10);
    const todayAttendance = await Attendance.countDocuments({ company: req.companyId, day: today });

    const month = new Date().toISOString().slice(0, 7);
    const [lateMinutesThisMonth, overtimeMinutesThisMonth] = await Promise.all([
      Attendance.aggregate([
        { $match: { company: req.companyId, day: { $regex: `^${month}` } } },
        { $group: { _id: null, total: { $sum: '$lateMinutes' } } },
      ]),
      Attendance.aggregate([
        { $match: { company: req.companyId, day: { $regex: `^${month}` } } },
        { $group: { _id: null, total: { $sum: '$overtimeMinutes' } } },
      ]),
    ]);
    const lateMinutesTotal = lateMinutesThisMonth?.[0]?.total || 0;
    const overtimeMinutesTotal = overtimeMinutesThisMonth?.[0]?.total || 0;

    const payrollLockedCount = await Payroll.countDocuments({ company: req.companyId, month, status: 'Locked' });
    const advancesPendingCount = await Advance.countDocuments({ company: req.companyId, status: 'Pending' });

    const since = dayjs().subtract(7, 'day').toDate();
    const unmappedPunchCount = await AttendanceLog.countDocuments({
      company: req.companyId,
      employee: { $exists: false },
      timestamp: { $gte: since },
    });
    const devicesWithErrors = await BiometricDevice.countDocuments({
      company: req.companyId,
      lastError: { $exists: true, $nin: [null, ''] },
    });

    res.json({
      employeesCount,
      activeEmployeesCount,
      pendingLeavesCount,
      todayAttendance,
      month,
      lateHoursThisMonth: Math.round((Number(lateMinutesTotal) / 60) * 100) / 100,
      overtimeHoursThisMonth: Math.round((Number(overtimeMinutesTotal) / 60) * 100) / 100,
      payrollLockedCount,
      advancesPendingCount,
      unmappedPunchCount7d: unmappedPunchCount,
      biometricDevicesWithErrors: devicesWithErrors,
    });
  } catch (e) {
    next(e);
  }
}

/** Linked employee: today attendance, leave & advance snapshot. */
async function getMeDaily(req, res, next) {
  try {
    if (!req.user.employee) {
      res.status(400);
      throw new Error('Employee profile not linked');
    }
    const today = new Date().toISOString().slice(0, 10);
    const [todayAttendance, pendingLeaves, draftLeaves, recentLeaves, pendingAdvances] = await Promise.all([
      Attendance.findOne({ company: req.companyId, employee: req.user.employee, day: today }).lean(),
      Leave.countDocuments({ company: req.companyId, employee: req.user.employee, status: 'pending' }),
      Leave.countDocuments({ company: req.companyId, employee: req.user.employee, status: 'draft' }),
      Leave.find({ company: req.companyId, employee: req.user.employee })
        .sort({ updatedAt: -1 })
        .limit(5)
        .select('type from to days status')
        .lean(),
      Advance.countDocuments({ company: req.companyId, employee: req.user.employee, status: 'Pending' }),
    ]);

    res.json({
      today,
      todayAttendance,
      pendingLeaves,
      draftLeaves,
      recentLeaves,
      pendingAdvances,
    });
  } catch (e) {
    next(e);
  }
}

module.exports = { getStats, getMeDaily };
