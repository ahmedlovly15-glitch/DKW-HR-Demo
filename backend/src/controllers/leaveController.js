const { validationResult } = require('express-validator');
const dayjs = require('dayjs');

const Leave = require('../models/Leave');
const Employee = require('../models/Employee');
const Branch = require('../models/Branch');
const Notification = require('../models/Notification');
const User = require('../models/User');
const CompanySettings = require('../models/CompanySettings');
const { resolveManagerScopedEmployee, managerScopedEmployeeIds } = require('../utils/managerScope');
const { getCompanyCustomLeaveTypes, isAllowedLeaveType } = require('../utils/leaveTypes');
const { validateAnnualCasualLeaveOrThrow } = require('../services/egyptianLeaveService');
const { normalizeCompanyIdFromUser } = require('../utils/companyContext');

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
    return Employee.findById(req.user.employee);
  }
  if (req.user.role === 'Manager') {
    if (!req.user.employee) throw new Error('Employee profile not linked');
    if (!employeeId) return null;
    return resolveManagerScopedEmployee(req.companyId, req.user.employee, employeeId);
  }
  return Employee.findById(employeeId);
}

function calcDays(from, to) {
  const a = dayjs(from).startOf('day');
  const b = dayjs(to).startOf('day');
  const diff = b.diff(a, 'day') + 1;
  return diff <= 0 ? 0 : diff;
}

async function notifyApproversNewLeave(req, emp, item, days) {
  const hrAdmins = await User.find({ company: req.companyId, role: { $in: ['Admin', 'HR'] } }).select('_id').lean();
  const byId = new Map();
  for (const u of hrAdmins) byId.set(String(u._id), u._id);

  const empLean = await Employee.findById(emp._id).select('manager branch').lean();
  if (empLean?.manager) {
    const u = await User.findOne({ company: req.companyId, employee: empLean.manager }).select('_id').lean();
    if (u) byId.set(String(u._id), u._id);
  }
  if (empLean?.branch) {
    const br = await Branch.findOne({ _id: empLean.branch, company: req.companyId }).select('manager').lean();
    if (br?.manager) {
      const u = await User.findOne({ company: req.companyId, employee: br.manager }).select('_id').lean();
      if (u) byId.set(String(u._id), u._id);
    }
  }

  const userIds = [...byId.values()];
  if (!userIds.length) return;

  await Notification.insertMany(
    userIds.map((uid) => ({
      company: req.companyId,
      user: uid,
      type: 'leave',
      title: 'New leave request',
      message: `${emp.name} requested ${item.type} leave (${days} days)`,
      meta: { leaveId: item._id, employeeId: emp._id },
    }))
  );
  const io = req.app.get('io');
  if (io) io.to(`company:${req.companyId}`).emit('notification:new', { type: 'leave', leaveId: item._id });
}

async function listLeaveTypes(req, res, next) {
  try {
    const customs = await getCompanyCustomLeaveTypes(CompanySettings, req.companyId);
    const items = [
      { code: 'annual', label: 'Annual' },
      { code: 'casual', label: 'Casual (عارضة)' },
      { code: 'sick', label: 'Sick' },
      { code: 'unpaid', label: 'Unpaid' },
      ...customs.map((c) => ({ code: c.code, label: c.label })),
    ];
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function listLeaves(req, res, next) {
  try {
    const { status, employeeId } = req.query;
    const filter = { company: req.companyId };

    if (req.user.role === 'Employee') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      filter.employee = req.user.employee;
    } else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const teamIds = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: teamIds };
      filter.status = { $ne: 'draft' };
    } else if (employeeId) {
      filter.employee = employeeId;
    }

    if (status) filter.status = status;
    const raw = await Leave.find(filter).populate('employee').sort({ createdAt: -1 }).lean();
    const items =
      req.user.role === 'Employee'
        ? raw.map((r) => {
            const { hrNote, ...rest } = r;
            return rest;
          })
        : raw;
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

/** Approved/pending leaves overlapping a month (for calendar). */
async function calendarLeaves(req, res, next) {
  try {
    const { month } = req.query;
    if (!month || !/^\d{4}-\d{2}$/.test(String(month))) {
      res.status(400);
      throw new Error('month is required in format YYYY-MM');
    }
    const start = dayjs(`${month}-01`).startOf('day').toDate();
    const end = dayjs(`${month}-01`).endOf('month').endOf('day').toDate();
    const filter = {
      company: req.companyId,
      status: { $in: ['pending', 'approved'] },
      from: { $lte: end },
      to: { $gte: start },
    };

    if (req.user.role === 'Employee') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      filter.employee = req.user.employee;
    } else if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const teamIds = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter.employee = { $in: teamIds };
    }

    const items = await Leave.find(filter)
      .populate('employee', 'name email')
      .select('employee type from to status days reason')
      .sort({ from: 1 })
      .lean();

    const sanitized =
      req.user.role === 'Employee'
        ? items.map((r) => {
            const { hrNote, ...rest } = r;
            return rest;
          })
        : items;

    res.json({ month, items: sanitized });
  } catch (e) {
    next(e);
  }
}

async function applyLeave(req, res, next) {
  try {
    assertValid(req, res);
    const companyId = req.companyId || normalizeCompanyIdFromUser(req.user);
    if (!companyId) {
      res.status(400);
      throw new Error('Company context required');
    }
    req.companyId = companyId;

    const emp = await resolveEmployee(req, req.body.employeeId);
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }
    if (String(emp.company) !== String(companyId)) {
      res.status(403);
      throw new Error('Employee not in company');
    }

    const from = new Date(req.body.from);
    const to = new Date(req.body.to);
    const days = calcDays(from, to);
    if (!days) {
      res.status(400);
      throw new Error('Invalid date range');
    }

    const typeNorm = String(req.body.type || '')
      .trim()
      .toLowerCase();
    const customList = await getCompanyCustomLeaveTypes(CompanySettings, companyId);
    const customCodes = customList.map((x) => x.code);
    if (!isAllowedLeaveType(typeNorm, customCodes)) {
      res.status(400);
      throw new Error('Invalid leave type');
    }

    const asDraft = Boolean(req.body.draft);
    const item = await Leave.create({
      company: companyId,
      employee: emp._id,
      type: typeNorm,
      from,
      to,
      days,
      reason: req.body.reason,
      status: asDraft ? 'draft' : 'pending',
    });

    if (!asDraft) {
      await notifyApproversNewLeave(req, emp, item, days);
    }

    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function submitDraft(req, res, next) {
  try {
    const item = await Leave.findOne({ _id: req.params.id, company: req.companyId }).populate('employee');
    if (!item) {
      res.status(404);
      throw new Error('Leave not found');
    }
    if (item.status !== 'draft') {
      res.status(409);
      throw new Error('Not a draft');
    }
    if (req.user.role === 'Employee') {
      if (!req.user.employee || String(item.employee._id) !== String(req.user.employee)) {
        res.status(403);
        throw new Error('Forbidden');
      }
    }

    const t = String(item.type || '').toLowerCase();
    if (['annual', 'casual'].includes(t)) {
      try {
        await validateAnnualCasualLeaveOrThrow({
          employee: item.employee,
          type: t,
          days: item.days,
          fromDate: item.from,
          companyId: req.companyId,
          excludeLeaveId: item._id,
        });
      } catch (e) {
        res.status(400);
        throw e;
      }
    }

    item.status = 'pending';
    await item.save();
    await notifyApproversNewLeave(req, item.employee, item, item.days);

    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function pendingLeaves(req, res, next) {
  try {
    const base = { company: req.companyId, status: 'pending' };
    let filter = base;
    if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const teamIds = await managerScopedEmployeeIds(req.companyId, req.user.employee);
      filter = { ...base, employee: { $in: teamIds } };
    }
    const items = await Leave.find(filter).populate('employee').sort({ createdAt: -1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function decideLeave(req, res, next) {
  try {
    assertValid(req, res);
    const item = await Leave.findOne({ _id: req.params.id, company: req.companyId }).populate('employee');
    if (!item) {
      res.status(404);
      throw new Error('Leave not found');
    }
    if (item.status !== 'pending') {
      res.status(409);
      throw new Error('Leave already decided');
    }

    if (req.user.role === 'Manager') {
      if (!req.user.employee) throw new Error('Employee profile not linked');
      const allowed = await resolveManagerScopedEmployee(req.companyId, req.user.employee, item.employee._id);
      if (!allowed) {
        res.status(403);
        throw new Error('You can only decide leaves for your team');
      }
    }

    if (req.body.status === 'approved' && ['annual', 'casual'].includes(String(item.type || '').toLowerCase())) {
      try {
        await validateAnnualCasualLeaveOrThrow({
          employee: item.employee,
          type: String(item.type || '').toLowerCase(),
          days: item.days,
          fromDate: item.from,
          companyId: req.companyId,
          excludeLeaveId: item._id,
        });
      } catch (e) {
        res.status(400);
        throw e;
      }
    }

    item.status = req.body.status;
    item.decidedBy = req.user._id;
    item.decisionNote = req.body.note || '';
    if (req.body.hrNote !== undefined && ['Admin', 'HR'].includes(req.user.role)) {
      item.hrNote = String(req.body.hrNote || '').trim() || undefined;
    }
    await item.save();

    const employeeUser = await User.findOne({ employee: item.employee._id }).select('_id');
    if (employeeUser) {
      await Notification.create({
        company: req.companyId,
        user: employeeUser._id,
        type: 'leave',
        title: `Leave ${item.status}`,
        message: `Your leave request has been ${item.status}.`,
        meta: { leaveId: item._id },
      });
    }

    const io = req.app.get('io');
    if (io) io.to(`company:${req.companyId}`).emit('leave:decided', { leaveId: item._id, status: item.status });

    res.json({ item });
  } catch (e) {
    next(e);
  }
}

module.exports = {
  listLeaveTypes,
  listLeaves,
  calendarLeaves,
  applyLeave,
  submitDraft,
  pendingLeaves,
  decideLeave,
};
