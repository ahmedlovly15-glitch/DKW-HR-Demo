const dayjs = require('dayjs');
const Attendance = require('../models/Attendance');
const Payroll = require('../models/Payroll');
const Advance = require('../models/Advance');

async function kpis(req, res, next) {
  try {
    const { month } = req.query;
    const m = month && /^\d{4}-\d{2}$/.test(String(month)) ? String(month) : dayjs().format('YYYY-MM');

    const [att, payroll, advances] = await Promise.all([
      Attendance.aggregate([
        { $match: { company: req.companyId, day: { $regex: `^${m}` } } },
        {
          $group: {
            _id: null,
            lateMinutes: { $sum: '$lateMinutes' },
            overtimeMinutes: { $sum: '$overtimeMinutes' },
            earlyLeaveMinutes: { $sum: '$earlyLeaveMinutes' },
            workedMinutes: { $sum: '$minutesWorked' },
          },
        },
      ]),
      Payroll.aggregate([
        { $match: { company: req.companyId, month: m } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            base: { $sum: '$baseSalary' },
            deductions: { $sum: '$deductions' },
            bonuses: { $sum: '$bonuses' },
            net: { $sum: '$netSalary' },
          },
        },
      ]),
      Advance.aggregate([
        { $match: { company: req.companyId } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            amount: { $sum: '$amount' },
          },
        },
      ]),
    ]);

    res.json({
      month: m,
      attendance: att?.[0] || { lateMinutes: 0, overtimeMinutes: 0, earlyLeaveMinutes: 0, workedMinutes: 0 },
      payrollByStatus: payroll || [],
      advancesByStatus: advances || [],
    });
  } catch (e) {
    next(e);
  }
}

module.exports = { kpis };

