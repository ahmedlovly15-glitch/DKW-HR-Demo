const { validationResult } = require('express-validator');
const dayjs = require('dayjs');
const Advance = require('../models/Advance');
const Employee = require('../models/Employee');
const CompanySettings = require('../models/CompanySettings');
const { auditLog } = require('../services/audit.service');
const { normalizeCompanyIdFromUser } = require('../utils/companyContext');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

function buildInstallments({ amount, startMonth, count }) {
  const n = Math.max(1, Number(count) || 1);
  const start = startMonth && /^\d{4}-\d{2}$/.test(String(startMonth)) ? String(startMonth) : dayjs().format('YYYY-MM');
  const per = Math.floor((Number(amount) / n) * 100) / 100;
  const items = [];
  let remaining = Math.round((Number(amount) - per * n) * 100) / 100;
  for (let i = 0; i < n; i += 1) {
    const month = dayjs(`${start}-01`).add(i, 'month').format('YYYY-MM');
    let a = per;
    if (i === n - 1) a = Math.round((per + remaining) * 100) / 100;
    items.push({ month, amount: a, status: 'Scheduled' });
  }
  return items;
}

async function createAdvance(req, res, next) {
  try {
    assertValid(req, res);
    const companyId = req.companyId || normalizeCompanyIdFromUser(req.user);
    if (!companyId) {
      res.status(400);
      throw new Error('Company context required');
    }
    req.companyId = companyId;

    if (!req.user.employee) {
      res.status(400);
      throw new Error('Employee profile not linked');
    }
    const emp = await Employee.findOne({ _id: req.user.employee, company: req.companyId }).select('_id');
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      res.status(400);
      throw new Error('amount is required');
    }

    let settings = await CompanySettings.findOne({ company: req.companyId }).lean();
    if (!settings) {
      settings = await CompanySettings.create({ company: req.companyId });
      settings = settings.toObject();
    }
    const pol = settings.advances || {};
    const maxAmt = Number(pol.maxAmountPerRequest) || 0;
    if (maxAmt > 0 && amount > maxAmt) {
      res.status(400);
      throw new Error(`Advance exceeds company maximum (${maxAmt})`);
    }
    const maxActive = Number(pol.maxActivePerEmployee) || 0;
    if (maxActive > 0) {
      const activeCount = await Advance.countDocuments({
        company: req.companyId,
        employee: emp._id,
        status: { $in: ['Pending', 'Approved'] },
      });
      if (activeCount >= maxActive) {
        res.status(400);
        throw new Error(`Maximum ${maxActive} active advance(s) allowed per employee`);
      }
    }

    const item = await Advance.create({
      company: req.companyId,
      employee: emp._id,
      requestedBy: req.user._id,
      amount,
      reason: req.body.reason,
      status: 'Pending',
      installments: [],
    });

    await auditLog({
      req,
      action: 'advance.create',
      entity: 'Advance',
      entityId: item._id,
      after: { amount: item.amount, status: item.status },
    });

    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function myAdvances(req, res, next) {
  try {
    const companyId = req.companyId || normalizeCompanyIdFromUser(req.user);
    if (!companyId) {
      res.status(400);
      throw new Error('Company context required');
    }
    req.companyId = companyId;

    if (!req.user.employee) {
      res.status(400);
      throw new Error('Employee profile not linked');
    }
    const items = await Advance.find({ company: companyId, employee: req.user.employee })
      .sort({ createdAt: -1 })
      .limit(300);
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function pendingAdvances(req, res, next) {
  try {
    const items = await Advance.find({ company: req.companyId, status: 'Pending' })
      .populate('employee', 'name email employeeCode')
      .sort({ createdAt: -1 })
      .limit(300);
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function decideAdvance(req, res, next) {
  try {
    assertValid(req, res);
    const item = await Advance.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Advance not found');
    }
    if (item.status !== 'Pending') {
      res.status(409);
      throw new Error('Advance already decided');
    }

    const status = String(req.body.status || '').toLowerCase();
    if (!['approved', 'rejected'].includes(status)) {
      res.status(400);
      throw new Error('status must be approved|rejected');
    }

    const before = { status: item.status, installments: item.installments };
    item.status = status === 'approved' ? 'Approved' : 'Rejected';
    item.decisionBy = req.user._id;
    item.decisionAt = new Date();
    item.decisionNote = req.body.note;

    if (item.status === 'Approved') {
      const count = Number(req.body.installmentsCount || 1);
      const startMonth = req.body.startMonth;
      item.installments = buildInstallments({ amount: item.amount, startMonth, count });
    }

    await item.save();

    await auditLog({
      req,
      action: 'advance.decision',
      entity: 'Advance',
      entityId: item._id,
      before,
      after: { status: item.status, installments: item.installments },
    });

    res.json({ item });
  } catch (e) {
    next(e);
  }
}

module.exports = { createAdvance, myAdvances, pendingAdvances, decideAdvance };

