const { validationResult } = require('express-validator');
const Branch = require('../models/Branch');
const Employee = require('../models/Employee');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listBranches(req, res, next) {
  try {
    const items = await Branch.find({ company: req.companyId }).populate('manager', 'name email').sort({ name: 1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function assertBranchManager(req, res, managerId) {
  if (managerId === undefined) return undefined;
  if (managerId === null || managerId === '') return null;
  const mgr = await Employee.findOne({ _id: managerId, company: req.companyId }).select('_id');
  if (!mgr) {
    res.status(400);
    throw new Error('Branch manager must be an employee in this company');
  }
  return mgr._id;
}

async function createBranch(req, res, next) {
  try {
    assertValid(req, res);
    const manager = await assertBranchManager(req, res, req.body.manager);
    const item = await Branch.create({
      company: req.companyId,
      name: req.body.name,
      address: req.body.address,
      ...(manager !== undefined ? { manager } : {}),
    });
    const populated = await Branch.findById(item._id).populate('manager', 'name email');
    res.status(201).json({ item: populated });
  } catch (e) {
    next(e);
  }
}

async function updateBranch(req, res, next) {
  try {
    assertValid(req, res);
    const item = await Branch.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Branch not found');
    }
    item.name = req.body.name ?? item.name;
    item.address = req.body.address ?? item.address;
    if (req.body.manager !== undefined) {
      item.manager = await assertBranchManager(req, res, req.body.manager);
    }
    if (req.body.attendancePolicy !== undefined) {
      if (req.body.attendancePolicy === null) {
        item.attendancePolicy = undefined;
      } else {
        const ap = req.body.attendancePolicy || {};
        item.attendancePolicy = {
          ...(item.attendancePolicy?.toObject?.() || item.attendancePolicy || {}),
          ...ap,
        };
      }
    }
    await item.save();
    const populated = await Branch.findById(item._id).populate('manager', 'name email');
    res.json({ item: populated });
  } catch (e) {
    next(e);
  }
}

async function deleteBranch(req, res, next) {
  try {
    const item = await Branch.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Branch not found');
    }
    await item.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

module.exports = { listBranches, createBranch, updateBranch, deleteBranch };

