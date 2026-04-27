const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');
const XLSX = require('xlsx');

const Payroll = require('../models/Payroll');
const Employee = require('../models/Employee');
const Attendance = require('../models/Attendance');
const Company = require('../models/Company');
const Advance = require('../models/Advance');
const CompanySettings = require('../models/CompanySettings');
const { auditLog } = require('../services/audit.service');

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function money(n) {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function buildAttendanceSummary(attendances, month) {
  const rows = Array.isArray(attendances) ? attendances : [];
  let workedMinutes = 0;
  let overtimeMinutes = 0;
  let lateMinutes = 0;
  let earlyLeaveMinutes = 0;
  let presentDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let incompleteDays = 0;

  for (const a of rows) {
    workedMinutes += Number(a.minutesWorked || 0);
    overtimeMinutes += Number(a.overtimeMinutes || 0);
    earlyLeaveMinutes += Number(a.earlyLeaveMinutes || 0);
    lateMinutes += Number(a.lateMinutes || 0);
    if (a.status === 'Late') lateDays += 1;
    else if (a.status === 'Absent') absentDays += 1;
    else if (a.status === 'Present') presentDays += 1;
    if (a.checkInAt && !a.checkOutAt) incompleteDays += 1;
  }

  return {
    month,
    workedMinutes,
    overtimeMinutes,
    lateMinutes,
    earlyLeaveMinutes,
    presentDays,
    lateDays,
    absentDays,
    incompleteDays,
    computedAt: new Date(),
  };
}

function buildPdf({ companyName, empName, month, baseSalary, lateHours, absentDays, deductions, bonus, netSalary, lang = 'en' }) {
  const dict =
    lang === 'ar'
      ? {
          title: 'قسيمة راتب',
          employee: 'الموظف',
          month: 'الشهر',
          base: 'الراتب الأساسي',
          late: 'ساعات التأخير',
          absent: 'أيام الغياب',
          ded: 'الخصومات',
          bon: 'البدلات',
          net: 'صافي الراتب',
        }
      : {
          title: 'Payslip',
          employee: 'Employee',
          month: 'Month',
          base: 'Base Salary',
          late: 'Late Hours',
          absent: 'Absent Days',
          ded: 'Deductions',
          bon: 'Bonuses',
          net: 'Net Salary',
        };

  const pdf = new PDFDocument({ size: 'A4', margin: 50 });
  pdf.fontSize(18).text(companyName || 'Company', { align: 'center' });
  pdf.moveDown(0.5);
  pdf.fontSize(20).text(dict.title, { align: 'center' });
  pdf.moveDown();
  pdf.fontSize(12).text(`${dict.employee}: ${empName}`);
  pdf.text(`${dict.month}: ${month}`);
  pdf.moveDown(0.5);
  pdf.text(`${dict.base}: ${money(baseSalary)}`);
  pdf.text(`${dict.late}: ${Number(lateHours || 0)}`);
  pdf.text(`${dict.absent}: ${absentDays}`);
  pdf.text(`${dict.ded}: ${money(deductions)}`);
  pdf.text(`${dict.bon}: ${money(bonus)}`);
  pdf.moveDown();
  pdf.fontSize(14).text(`${dict.net}: ${money(netSalary)}`, { underline: true });
  return pdf;
}

async function listPayroll(req, res, next) {
  try {
    const { month, employeeId } = req.query;
    const filter = { company: req.companyId };
    if (month) filter.month = month;
    if (employeeId) filter.employee = employeeId;

    const items = await Payroll.find(filter).populate('employee').sort({ month: -1, createdAt: -1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function myPayroll(req, res, next) {
  try {
    if (!req.user.employee) {
      res.status(400);
      throw new Error('Employee profile not linked');
    }
    const items = await Payroll.find({ company: req.companyId, employee: req.user.employee }).sort({
      month: -1,
      createdAt: -1,
    });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function generatePayroll(req, res, next) {
  try {
    const { month, bonuses = {}, extraDeductions = {} } = req.body;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const settings = await CompanySettings.findOne({ company: req.companyId }).lean();
    const attPolicy = settings?.attendance || {};
    const workingDays = Math.max(1, Number(attPolicy.payrollWorkingDaysPerMonth || 22));
    const expectedMinutesPerDay = Math.max(0, Number(attPolicy.expectedMinutesPerDay ?? 8 * 60));
    const rateBasis = String(attPolicy.payrollRateBasis || 'scheduled');
    const overtimeMultiplier = Math.max(0, Number(attPolicy.payrollOvertimeMultiplier ?? 1.5));
    const lateMultiplier = Math.max(0, Number(attPolicy.payrollLateMultiplier ?? 1));
    const earlyLeaveMultiplier = Math.max(0, Number(attPolicy.payrollEarlyLeaveMultiplier ?? 1));

    const employees = await Employee.find({ company: req.companyId, status: 'Active' }).sort({ name: 1 });
    const results = [];

    for (const emp of employees) {
      const attendances = await Attendance.find({
        company: req.companyId,
        employee: emp._id,
        day: { $regex: `^${month}` },
      });

      const lateMinutes = attendances.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);
      const lateHours = Math.round(((Number(lateMinutes || 0) / 60) * 10)) / 10;
      const absentDays = attendances.filter((a) => a.status === 'Absent').length;
      const attendanceSummary = buildAttendanceSummary(attendances, month);

      const punchDays = new Set((attendances || []).filter((a) => a?.checkInAt).map((a) => String(a.day || ''))).size;
      let denomMinutes = Math.max(1, workingDays * expectedMinutesPerDay);
      if (rateBasis === 'workedMinutes') {
        denomMinutes = Math.max(1, Number(attendanceSummary.workedMinutes || 0));
      } else if (rateBasis === 'punchDays') {
        denomMinutes = Math.max(1, Math.max(1, punchDays) * expectedMinutesPerDay);
      }
      const minuteRate = emp.salary / denomMinutes;
      const lateDeduction = lateMinutes * minuteRate * lateMultiplier;
      const earlyLeaveDeduction = attendanceSummary.earlyLeaveMinutes * minuteRate * earlyLeaveMultiplier;
      const absentDeduction = absentDays * (emp.salary / Math.max(1, workingDays));
      const overtimeBonus = attendanceSummary.overtimeMinutes * minuteRate * overtimeMultiplier;

      const bonus = money(Number(bonuses[String(emp._id)] || 0));
      const extraDed = money(Number(extraDeductions[String(emp._id)] || 0));

      // Approved advances installments deduction for this month (scheduled only)
      // eslint-disable-next-line no-await-in-loop
      const advances = await Advance.find({
        company: req.companyId,
        employee: emp._id,
        status: 'Approved',
        installments: { $elemMatch: { month, status: 'Scheduled' } },
      }).select('installments');
      let advanceDeduction = 0;
      for (const a of advances) {
        for (const inst of a.installments || []) {
          if (inst.month === month && inst.status === 'Scheduled') advanceDeduction += Number(inst.amount || 0);
        }
      }
      advanceDeduction = money(advanceDeduction);

      const deductions = money(lateDeduction + earlyLeaveDeduction + absentDeduction + extraDed + advanceDeduction);
      const totalBonus = money(overtimeBonus + bonus);
      const netSalary = money(Math.max(0, emp.salary - deductions + totalBonus));

      const item = await Payroll.findOneAndUpdate(
        { company: req.companyId, employee: emp._id, month },
        {
          $set: {
            company: req.companyId,
            baseSalary: emp.salary,
            deductions,
            bonuses: totalBonus,
            netSalary,
            generatedAt: new Date(),
            status: 'Draft',
            approvedBy: null,
            approvedAt: null,
            lockedBy: null,
            lockedAt: null,
            attendanceSummary,
            components: [
              ...(overtimeBonus > 0 ? [{ kind: 'Earning', name: 'Overtime', amount: money(overtimeBonus), type: 'overtime' }] : []),
              ...(lateDeduction > 0 ? [{ kind: 'Deduction', name: 'Late', amount: money(lateDeduction), type: 'late' }] : []),
              ...(earlyLeaveDeduction > 0
                ? [{ kind: 'Deduction', name: 'Early leave', amount: money(earlyLeaveDeduction), type: 'earlyLeave' }]
                : []),
              ...(advanceDeduction > 0 ? [{ kind: 'Deduction', name: 'Advance repayment', amount: advanceDeduction, type: 'advance' }] : []),
              ...(bonus > 0 ? [{ kind: 'Earning', name: 'Manual bonus', amount: money(bonus), type: 'manualBonus' }] : []),
              ...(extraDed > 0 ? [{ kind: 'Deduction', name: 'Extra deduction', amount: money(extraDed), type: 'manualDeduction' }] : []),
            ],
          },
        },
        { upsert: true, new: true }
      );

      results.push(item);
    }

    res.status(201).json({ items: results });
  } catch (e) {
    next(e);
  }
}

async function approvePayrollMonth(req, res, next) {
  try {
    const { month } = req.params;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const company = await Company.findById(req.companyId).select('name');
    const items = await Payroll.find({ company: req.companyId, month, status: { $ne: 'Locked' } }).populate('employee');
    if (!items.length) return res.json({ ok: true, items: [] });

    const docDir = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'src/uploads', 'payslips');
    ensureDir(docDir);

    const out = [];
    for (const p of items) {
      // eslint-disable-next-line no-await-in-loop
      const attendances = await Attendance.find({ company: req.companyId, employee: p.employee?._id, day: { $regex: `^${month}` } });
      const lateMinutes = attendances.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);
      const absentDays = attendances.filter((a) => a.status === 'Absent').length;

      const filename = `${month}_${p.employee?._id}_${Date.now()}.pdf`;
      const pdfFullPath = path.join(docDir, filename);
      const pdfPublicPath = `/uploads/payslips/${filename}`;

      const pdf = buildPdf({
        companyName: company?.name,
        empName: p.employee?.name || 'Employee',
        month,
        baseSalary: p.baseSalary,
        lateHours,
        absentDays,
        deductions: p.deductions,
        bonus: p.bonuses,
        netSalary: p.netSalary,
        lang: 'en',
      });
      pdf.pipe(fs.createWriteStream(pdfFullPath));
      pdf.end();

      p.status = 'Approved';
      p.pdfPath = pdfPublicPath;
      p.approvedBy = req.user._id;
      p.approvedAt = new Date();
      // eslint-disable-next-line no-await-in-loop
      await p.save();

      // eslint-disable-next-line no-await-in-loop
      await auditLog({
        req,
        action: 'payroll.approve',
        entity: 'Payroll',
        entityId: p._id,
        before: { status: 'Draft' },
        after: { status: p.status, pdfPath: p.pdfPath },
        meta: { month },
      });
      out.push(p);
    }

    res.json({ ok: true, items: out });
  } catch (e) {
    next(e);
  }
}

async function lockPayrollMonth(req, res, next) {
  try {
    const { month } = req.params;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    const items = await Payroll.find({ company: req.companyId, month }).populate('employee');
    const out = [];
    for (const p of items) {
      if (p.status !== 'Approved' && p.status !== 'Locked') continue;
      if (p.status === 'Locked') {
        out.push(p);
        continue;
      }

      // Snapshot attendance summary at lock time (keeps payroll consistent even if attendance changes later)
      // eslint-disable-next-line no-await-in-loop
      const attendances = await Attendance.find({ company: req.companyId, employee: p.employee?._id, day: { $regex: `^${month}` } });
      p.attendanceSummary = buildAttendanceSummary(attendances, month);

      p.status = 'Locked';
      p.lockedBy = req.user._id;
      p.lockedAt = new Date();
      // eslint-disable-next-line no-await-in-loop
      await p.save();

      // eslint-disable-next-line no-await-in-loop
      await auditLog({
        req,
        action: 'payroll.lock',
        entity: 'Payroll',
        entityId: p._id,
        before: { status: 'Approved' },
        after: { status: p.status },
        meta: { month },
      });

      // Mark advance installments as deducted for this month (idempotent)
      // eslint-disable-next-line no-await-in-loop
      const advances = await Advance.find({
        company: req.companyId,
        employee: p.employee?._id,
        status: 'Approved',
        installments: { $elemMatch: { month, status: 'Scheduled' } },
      });
      for (const a of advances) {
        let changed = false;
        for (const inst of a.installments || []) {
          if (inst.month === month && inst.status === 'Scheduled') {
            inst.status = 'Deducted';
            inst.deductedAt = new Date();
            inst.payroll = p._id;
            changed = true;
          }
        }
        if (changed) {
          // eslint-disable-next-line no-await-in-loop
          await a.save();
        }
      }

      out.push(p);
    }
    res.json({ ok: true, items: out });
  } catch (e) {
    next(e);
  }
}

async function closePayrollMonth(req, res, next) {
  try {
    const { month } = req.params;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }

    // Ensure payroll exists (generate if missing)
    const existing = await Payroll.countDocuments({ company: req.companyId, month });
    if (!existing) {
      await generatePayroll(
        { ...req, body: { month, bonuses: req.body?.bonuses || {}, extraDeductions: req.body?.extraDeductions || {} } },
        { status: () => ({ json: () => {} }), json: () => {} },
        next
      );
    }

    const items = await Payroll.find({ company: req.companyId, month });
    const out = [];
    for (const p of items) {
      if (p.status === 'Locked') {
        out.push(p);
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const attendances = await Attendance.find({ company: req.companyId, employee: p.employee, day: { $regex: `^${month}` } });
      p.attendanceSummary = buildAttendanceSummary(attendances, month);
      // eslint-disable-next-line no-await-in-loop
      await p.save();
      out.push(p);
    }

    res.json({ ok: true, month, items: out });
  } catch (e) {
    next(e);
  }
}

async function getPayrollPdf(req, res, next) {
  try {
    const { id } = req.params;
    const lang = req.query.lang === 'ar' ? 'ar' : 'en';
    const p = await Payroll.findOne({ _id: id, company: req.companyId }).populate('employee');
    if (!p) {
      res.status(404);
      throw new Error('Payroll not found');
    }
    const company = await Company.findById(req.companyId).select('name');

    const month = p.month;
    const attendances = await Attendance.find({ company: req.companyId, employee: p.employee?._id, day: { $regex: `^${month}` } });
    const lateMinutes = attendances.reduce((sum, a) => sum + (a.lateMinutes || 0), 0);
    const lateHours = Math.round(((Number(lateMinutes || 0) / 60) * 10)) / 10;
    const absentDays = attendances.filter((a) => a.status === 'Absent').length;

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="payslip_${p.month}_${p.employee?._id}.pdf"`);
    const pdf = buildPdf({
      companyName: company?.name,
      empName: p.employee?.name || 'Employee',
      month: p.month,
      baseSalary: p.baseSalary,
      lateHours,
      absentDays,
      deductions: p.deductions,
      bonus: p.bonuses,
      netSalary: p.netSalary,
      lang,
    });
    pdf.pipe(res);
    pdf.end();
  } catch (e) {
    next(e);
  }
}

async function exportPayrollExcel(req, res, next) {
  try {
    const { month } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }
    const items = await Payroll.find({ company: req.companyId, month }).populate('employee', 'name email');
    const data = items.map((p) => ({
      month: p.month,
      employee: p.employee?.name || '',
      email: p.employee?.email || '',
      baseSalary: p.baseSalary,
      deductions: p.deductions,
      bonuses: p.bonuses,
      netSalary: p.netSalary,
      pdfPath: p.pdfPath || '',
      generatedAt: p.generatedAt ? p.generatedAt.toISOString() : '',
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Payroll');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=\"payroll_${month}.xlsx\"`);
    res.send(buf);
  } catch (e) {
    next(e);
  }
}

module.exports = {
  listPayroll,
  generatePayroll,
  myPayroll,
  exportPayrollExcel,
  approvePayrollMonth,
  lockPayrollMonth,
  closePayrollMonth,
  getPayrollPdf,
};

