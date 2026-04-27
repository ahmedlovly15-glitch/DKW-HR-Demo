const dayjs = require('dayjs');
const { validationResult } = require('express-validator');
const XLSX = require('xlsx');

const Attendance = require('../models/Attendance');
const Employee = require('../models/Employee');
const AttendanceLog = require('../models/AttendanceLog');
const {
  applyPunch,
  getAttendancePolicyForEmployee,
  calcLateMinutes,
  calcStatus,
} = require('../services/attendanceProcessor');
const { resolveManagerScopedEmployee, managerScopedEmployeeIds } = require('../utils/managerScope');
const { findEmployeeByDevicePin } = require('../utils/biometricEmployeeLookup');

function hoursFromMinutes(m) {
  const n = Number(m || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n / 60) * 100) / 100;
}

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function resolveEmployee(req, employeeId) {
  if (req.user.role === 'Employee') {
    if (!req.user.employee) throw new Error('Employee profile not linked');
    return Employee.findOne({ _id: req.user.employee, company: req.companyId });
  }
  if (req.user.role === 'Manager') {
    if (!req.user.employee) throw new Error('Employee profile not linked');
    if (!employeeId) return null;
    return resolveManagerScopedEmployee(req.companyId, req.user.employee, employeeId);
  }
  if (!employeeId) return null;
  return Employee.findOne({ _id: employeeId, company: req.companyId });
}

async function payrollMonthlyReport(req, res, next) {
  try {
    assertValid(req, res);
    const { month, branchId, employeeId } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const empFilter = { company: req.companyId, status: 'Active' };
    if (branchId) empFilter.branch = String(branchId);
    if (employeeId) {
      const emp = await resolveEmployee(req, employeeId);
      if (!emp) {
        res.status(404);
        throw new Error('Employee not found');
      }
      empFilter._id = emp._id;
    } else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      empFilter._id = { $in: ids };
    }

    const employees = await Employee.find(empFilter)
      .select('_id name email employeeCode biometricUserId position branch')
      .sort({ name: 1 })
      .lean();
    const empIds = employees.map((e) => e._id);

    const agg =
      empIds.length === 0
        ? []
        : await Attendance.aggregate([
            {
              $match: {
                company: req.companyId,
                employee: { $in: empIds },
                day: { $regex: `^${month}` },
              },
            },
            {
              $group: {
                _id: '$employee',
                workedMinutes: { $sum: { $ifNull: ['$minutesWorked', 0] } },
                overtimeMinutes: { $sum: { $ifNull: ['$overtimeMinutes', 0] } },
                lateMinutes: { $sum: { $ifNull: ['$lateMinutes', 0] } },
                earlyLeaveMinutes: { $sum: { $ifNull: ['$earlyLeaveMinutes', 0] } },
                presentDays: { $sum: { $cond: [{ $eq: ['$status', 'Present'] }, 1, 0] } },
                lateDays: { $sum: { $cond: [{ $eq: ['$status', 'Late'] }, 1, 0] } },
                absentDays: { $sum: { $cond: [{ $eq: ['$status', 'Absent'] }, 1, 0] } },
                incompleteDays: {
                  $sum: {
                    $cond: [{ $and: [{ $ne: ['$checkInAt', null] }, { $eq: ['$checkOutAt', null] }] }, 1, 0],
                  },
                },
              },
            },
          ]);

    const byId = new Map(agg.map((x) => [String(x._id), x]));
    const items = employees.map((e) => {
      const s = byId.get(String(e._id)) || {};
      const workedMinutes = Number(s.workedMinutes || 0);
      const overtimeMinutes = Number(s.overtimeMinutes || 0);
      const lateMinutes = Number(s.lateMinutes || 0);
      const earlyLeaveMinutes = Number(s.earlyLeaveMinutes || 0);
      return {
        employeeId: String(e._id),
        employeeCode: e.employeeCode || '',
        biometricUserId: e.biometricUserId || '',
        name: e.name || '',
        email: e.email || '',
        position: e.position || '',
        branch: e.branch || null,
        month,
        workedMinutes,
        overtimeMinutes,
        lateMinutes,
        earlyLeaveMinutes,
        workedHours: hoursFromMinutes(workedMinutes),
        overtimeHours: hoursFromMinutes(overtimeMinutes),
        lateHours: hoursFromMinutes(lateMinutes),
        earlyLeaveHours: hoursFromMinutes(earlyLeaveMinutes),
        presentDays: Number(s.presentDays || 0),
        lateDays: Number(s.lateDays || 0),
        absentDays: Number(s.absentDays || 0),
        incompleteDays: Number(s.incompleteDays || 0),
      };
    });

    res.json({ ok: true, month, branchId: branchId || null, employeeId: employeeId || null, items });
  } catch (e) {
    next(e);
  }
}

async function exportPayrollMonthlyExcel(req, res, next) {
  try {
    assertValid(req, res);
    const { month } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const fakeRes = { payload: null, json(p) { this.payload = p; } };
    await payrollMonthlyReport(req, fakeRes, next);
    const items = fakeRes.payload?.items || [];

    const data = items.map((r) => ({
      month: r.month,
      employee: r.name,
      code: r.employeeCode || r.biometricUserId || '',
      position: r.position || '',
      workedHours: r.workedHours,
      overtimeHours: r.overtimeHours,
      lateHours: r.lateHours,
      earlyLeaveHours: r.earlyLeaveHours,
      presentDays: r.presentDays,
      lateDays: r.lateDays,
      absentDays: r.absentDays,
      incompleteDays: r.incompleteDays,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'PayrollSummary');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="payroll_attendance_${month}.xlsx"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
}

async function listAttendance(req, res, next) {
  try {
    const { employeeId, from, to } = req.query;
    let emp = null;
    if (req.user.role === 'Employee') emp = await resolveEmployee(req);
    else if (employeeId) emp = await resolveEmployee(req, employeeId);

    if (req.user.role === 'Employee' && !emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const filter = { company: req.companyId };
    if (emp) filter.employee = emp._id;
    else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: ids };
    }
    if (from || to) {
      filter.day = {};
      if (from) filter.day.$gte = String(from);
      if (to) filter.day.$lte = String(to);
    }

    const rows = await Attendance.find(filter).sort({ day: -1 }).lean();
    const items = rows.map((r) => {
      // If an attendance day is incomplete (check-in only), do not show "late" minutes.
      if (r?.checkInAt && !r?.checkOutAt) return { ...r, lateMinutes: 0 };
      return r;
    });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function checkIn(req, res, next) {
  try {
    assertValid(req, res);
    const { employeeId } = req.body;
    const emp = await resolveEmployee(req, employeeId);
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const now = new Date();
    const day = dayjs(now).format('YYYY-MM-DD');
    const existing = await Attendance.findOne({ company: req.companyId, employee: emp._id, day });
    if (existing?.checkInAt) {
      res.status(409);
      throw new Error('Already checked in');
    }

    const policy = await getAttendancePolicyForEmployee(req.companyId, emp._id);
    const lateMinutes = calcLateMinutes(now, policy);
    const status = lateMinutes > 0 ? 'Late' : 'Present';

    const record = await Attendance.findOneAndUpdate(
      { company: req.companyId, employee: emp._id, day },
      { $set: { company: req.companyId, checkInAt: now, lateMinutes, status } },
      { upsert: true, new: true }
    );

    res.status(201).json({ item: record });
  } catch (e) {
    next(e);
  }
}

async function checkOut(req, res, next) {
  try {
    const { id } = req.params;
    const record = await Attendance.findOne({ _id: id, company: req.companyId });
    if (!record) {
      res.status(404);
      throw new Error('Attendance record not found');
    }

    if (req.user.role === 'Employee') {
      if (!req.user.employee || String(req.user.employee) !== String(record.employee)) {
        res.status(403);
        throw new Error('Forbidden');
      }
    }

    if (!record.checkInAt) {
      res.status(400);
      throw new Error('Cannot check out without check in');
    }
    if (record.checkOutAt) {
      res.status(409);
      throw new Error('Already checked out');
    }

    const now = new Date();
    const minutesWorked = Math.max(0, Math.round((now - record.checkInAt) / 60000));
    record.checkOutAt = now;
    record.minutesWorked = minutesWorked;
    await record.save();

    res.json({ item: record });
  } catch (e) {
    next(e);
  }
}

async function deviceLog(req, res, next) {
  try {
    // expected payload: { deviceId, logs: [{ deviceUserId/email, timestamp, type: "in"|"out" }] }
    assertValid(req, res);
    const { logs = [] } = req.body;

    let processed = 0;
    for (const l of logs) {
      const ts = new Date(l.timestamp);
      if (Number.isNaN(ts.getTime())) continue;

      const deviceUserId = l.deviceUserId != null ? String(l.deviceUserId) : null;
      // eslint-disable-next-line no-await-in-loop
      const emp = deviceUserId
        ? await findEmployeeByDevicePin(req.companyId, deviceUserId)
        : await Employee.findOne({ company: req.companyId, email: String(l.email || '').toLowerCase() });
      if (!emp) continue;

      const isIn = String(l.type).toLowerCase() === 'in';
      const isOut = String(l.type).toLowerCase() === 'out';
      if (!isIn && !isOut) continue;

      // eslint-disable-next-line no-await-in-loop
      await applyPunch({ companyId: req.companyId, employeeId: emp._id, timestamp: ts, type: isIn ? 'in' : 'out' });
      processed += 1;
    }

    res.json({ ok: true, processed });
  } catch (e) {
    next(e);
  }
}

async function monthlyReport(req, res, next) {
  try {
    const { month, employeeId } = req.query; // month: YYYY-MM
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    let emp = null;
    if (req.user.role === 'Employee') emp = await resolveEmployee(req);
    else if (employeeId) emp = await resolveEmployee(req, employeeId);

    const filter = { company: req.companyId, day: { $regex: `^${month}` } };
    if (emp) filter.employee = emp._id;
    else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: ids };
    }

    const rows = await Attendance.find(filter).populate('employee', 'name email').sort({ day: 1 }).lean();
    const items = rows.map((r) => {
      if (r?.checkInAt && !r?.checkOutAt) return { ...r, lateMinutes: 0 };
      return r;
    });

    const summary = {};
    for (const a of items) {
      const key = String(a.employee?._id || a.employee);
      if (!summary[key]) {
        summary[key] = {
          employeeId: key,
          name: a.employee?.name,
          email: a.employee?.email,
          presentDays: 0,
          lateDays: 0,
          absentDays: 0,
          lateMinutes: 0,
          minutesWorked: 0,
        };
      }
      if (a.status === 'Late') summary[key].lateDays += 1;
      else if (a.status === 'Absent') summary[key].absentDays += 1;
      else summary[key].presentDays += 1;
      summary[key].lateMinutes += a.lateMinutes || 0;
      summary[key].minutesWorked += a.minutesWorked || 0;
    }

    res.json({ month, items, summary: Object.values(summary) });
  } catch (e) {
    next(e);
  }
}

async function dailySheetReport(req, res, next) {
  try {
    assertValid(req, res);
    const { month, branchId, employeeId } = req.query; // month: YYYY-MM
    const page = Math.max(1, Number(req.query?.page || 1));
    const limit = Math.min(500, Math.max(1, Number(req.query?.limit || 100)));

    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    // Scope employees
    let emp = null;
    if (employeeId) emp = await resolveEmployee(req, employeeId);
    if (employeeId && !emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const empFilter = { company: req.companyId, status: 'Active' };
    if (emp) empFilter._id = emp._id;
    if (!emp && req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      empFilter._id = { $in: ids };
    }
    if (branchId) empFilter.branch = branchId;

    const employees = await Employee.find(empFilter)
      .select('_id name position biometricUserId employeeCode')
      .sort({ name: 1 })
      .lean();

    const start = dayjs(`${month}-01`).startOf('month');
    const end = dayjs(`${month}-01`).endOf('month');
    const days = [];
    for (let d = start; d.isBefore(end) || d.isSame(end, 'day'); d = d.add(1, 'day')) {
      days.push(d.format('YYYY-MM-DD'));
    }

    const empIds = employees.map((e) => e._id);
    const pinByEmpId = new Map();
    const empIdByPin = new Map();
    for (const e of employees) {
      const pin = String(e.biometricUserId || '').trim();
      if (pin) {
        pinByEmpId.set(String(e._id), pin);
        empIdByPin.set(pin, String(e._id));
      }
    }

    const rangeFilter = { $gte: start.toDate(), $lte: end.endOf('day').toDate() };
    const logFilter = { company: req.companyId, timestamp: rangeFilter, 'raw.demo': { $ne: true } };
    if (empIds.length) {
      logFilter.$or = [{ employee: { $in: empIds } }];
      const pins = [...new Set([...pinByEmpId.values()])];
      if (pins.length) logFilter.$or.push({ deviceUserId: { $in: pins } });
    } else {
      logFilter.$or = [{ employee: { $exists: true } }];
    }

    const logs = await AttendanceLog.find(logFilter)
      .select('employee deviceUserId timestamp type')
      .sort({ timestamp: 1 })
      .lean();

    const punchesByEmpDay = new Map(); // key => { list: [] }
    for (const l of logs) {
      const empId = l.employee ? String(l.employee) : empIdByPin.get(String(l.deviceUserId || '').trim());
      if (!empId) continue;
      const day = dayjs(l.timestamp).format('YYYY-MM-DD');
      const k = `${empId}|${day}`;
      const row = punchesByEmpDay.get(k) || { list: [] };
      row.list.push(l);
      punchesByEmpDay.set(k, row);
    }

    const allRows = [];
    for (const e of employees) {
      for (const day of days) {
        const p = punchesByEmpDay.get(`${String(e._id)}|${day}`) || null;
        const list = (p?.list || []).slice().sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

        let inAt = null;
        let outAt = null;

        const typedIns = list.filter((x) => String(x.type || '').toLowerCase() === 'in');
        const typedOuts = list.filter((x) => String(x.type || '').toLowerCase() === 'out');

        if (typedIns.length) inAt = typedIns[0].timestamp;
        if (typedOuts.length) outAt = typedOuts[typedOuts.length - 1].timestamp;

        // Fallback for devices that don't provide type:
        // - if only one movement => treat as IN only (OUT remains null)
        // - if multiple movements => first is IN, last is OUT
        if (!inAt && !outAt && list.length) {
          if (list.length === 1) {
            inAt = list[0].timestamp;
            outAt = null;
          } else {
            inAt = list[0].timestamp;
            outAt = list[list.length - 1].timestamp;
          }
        }

        const minutesWorked =
          inAt && outAt ? Math.max(0, Math.round((new Date(outAt).getTime() - new Date(inAt).getTime()) / 60000)) : 0;
        allRows.push({
          employeeId: String(e._id),
          fingerPrintCode: e.biometricUserId || e.employeeCode || '',
          name: e.name || '',
          position: e.position || '',
          day,
          inAt,
          outAt,
          minutesWorked,
          status: inAt ? 'Present' : 'OFF',
        });
      }
    }

    const total = allRows.length;
    const pages = Math.max(1, Math.ceil(total / limit));
    const safePage = Math.min(page, pages);
    const startIdx = (safePage - 1) * limit;
    const items = allRows.slice(startIdx, startIdx + limit);

    res.json({
      ok: true,
      month,
      branchId: branchId || null,
      employeeId: emp?._id || null,
      page: safePage,
      limit,
      total,
      pages,
      items,
    });
  } catch (e) {
    next(e);
  }
}

async function exportAttendanceExcel(req, res, next) {
  try {
    const { month, employeeId } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }
    let emp = null;
    if (req.user.role === 'Employee') emp = await resolveEmployee(req);
    else if (employeeId) emp = await resolveEmployee(req, employeeId);

    const filter = { company: req.companyId, day: { $regex: `^${month}` } };
    if (emp) filter.employee = emp._id;
    else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: ids };
    }

    const rows = await Attendance.find(filter).populate('employee', 'name email').sort({ day: 1 });
    const data = rows.map((r) => ({
      day: r.day,
      employee: r.employee?.name || '',
      email: r.employee?.email || '',
      checkInAt: r.checkInAt ? r.checkInAt.toISOString() : '',
      checkOutAt: r.checkOutAt ? r.checkOutAt.toISOString() : '',
      workedHours: hoursFromMinutes(r.minutesWorked || 0),
      lateHours: hoursFromMinutes(r.lateMinutes || 0),
      overtimeHours: hoursFromMinutes(r.overtimeMinutes || 0),
      earlyLeaveHours: hoursFromMinutes(r.earlyLeaveMinutes || 0),
      status: r.status,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_${month}.xlsx"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
}

async function recalcAttendance(req, res, next) {
  try {
    const { month, employeeId } = req.body || {};
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const emp = await resolveEmployee(req, employeeId);
    if (employeeId && !emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const start = dayjs(`${month}-01`).startOf('month').toDate();
    const end = dayjs(`${month}-01`).endOf('month').toDate();

    const filter = { company: req.companyId, timestamp: { $gte: start, $lte: end } };
    if (emp) filter.employee = emp._id;
    else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const ids = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: ids };
    }

    const logs = await AttendanceLog.find(filter).sort({ timestamp: 1 }).select('employee timestamp type company');

    // Some devices / imports may store punches without a reliable `type`.
    // In those cases we infer:
    // - single punch in a day => IN only
    // - multiple punches => first is IN, last is OUT
    // While preserving any explicit typed punches that exist.
    const byEmpDay = new Map(); // key => logs[]
    for (const l of logs) {
      if (!l.employee) continue;
      const day = dayjs(l.timestamp).format('YYYY-MM-DD');
      const k = `${String(l.employee)}|${day}`;
      const arr = byEmpDay.get(k) || [];
      arr.push(l);
      byEmpDay.set(k, arr);
    }

    let applied = 0;
    for (const arr of byEmpDay.values()) {
      const list = arr
        .slice()
        .filter((x) => x?.timestamp && !Number.isNaN(new Date(x.timestamp).getTime()))
        .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
      if (!list.length) continue;

      const employee = list[0].employee;
      const typedIns = list.filter((x) => x.type === 'in');
      const typedOuts = list.filter((x) => x.type === 'out');

      // Apply any typed punches as-is
      for (const l of typedIns) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({ companyId: req.companyId, employeeId: employee, timestamp: l.timestamp, type: 'in' });
        applied += 1;
      }
      for (const l of typedOuts) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({ companyId: req.companyId, employeeId: employee, timestamp: l.timestamp, type: 'out' });
        applied += 1;
      }

      // Infer missing IN/OUT from raw sequence when not explicitly typed
      if (!typedIns.length) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({ companyId: req.companyId, employeeId: employee, timestamp: list[0].timestamp, type: 'in' });
        applied += 1;
      }
      if (!typedOuts.length && list.length > 1) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({
          companyId: req.companyId,
          employeeId: employee,
          timestamp: list[list.length - 1].timestamp,
          type: 'out',
        });
        applied += 1;
      }
    }

    res.json({ ok: true, month, employeeId: emp?._id || null, applied });
  } catch (e) {
    next(e);
  }
}

async function exportAttendanceSummaryExcel(req, res, next) {
  try {
    const { month, employeeId } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }
    let emp = null;
    if (employeeId) emp = await resolveEmployee(req, employeeId);

    const filter = { company: req.companyId, day: { $regex: `^${month}` } };
    if (emp) filter.employee = emp._id;

    const rows = await Attendance.find(filter).populate('employee', 'name email').sort({ day: 1 });
    const summary = {};
    for (const a of rows) {
      const key = String(a.employee?._id || a.employee);
      if (!summary[key]) {
        summary[key] = {
          employee: a.employee?.name || '',
          email: a.employee?.email || '',
          presentDays: 0,
          lateDays: 0,
          absentDays: 0,
          lateHours: 0,
          workedHours: 0,
        };
      }
      if (a.status === 'Late') summary[key].lateDays += 1;
      else if (a.status === 'Absent') summary[key].absentDays += 1;
      else summary[key].presentDays += 1;
      summary[key].lateHours += hoursFromMinutes(a.lateMinutes || 0);
      summary[key].workedHours += hoursFromMinutes(a.minutesWorked || 0);
    }
    const data = Object.values(summary);
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Summary');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="attendance_summary_${month}.xlsx"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
}

module.exports = {
  listAttendance,
  checkIn,
  checkOut,
  deviceLog,
  monthlyReport,
  dailySheetReport,
  payrollMonthlyReport,
  exportPayrollMonthlyExcel,
  exportAttendanceExcel,
  exportAttendanceSummaryExcel,
  recalcAttendance,
};

