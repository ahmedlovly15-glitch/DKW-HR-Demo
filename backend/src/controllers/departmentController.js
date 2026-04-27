const { validationResult } = require('express-validator');
const Department = require('../models/Department');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listDepartments(req, res, next) {
  try {
    const items = await Department.find().sort({ name: 1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function createDepartment(req, res, next) {
  try {
    assertValid(req, res);
    const dept = await Department.create({
      name: req.body.name,
      description: req.body.description,
    });
    res.status(201).json({ item: dept });
  } catch (e) {
    next(e);
  }
}

async function updateDepartment(req, res, next) {
  try {
    assertValid(req, res);
    const dept = await Department.findById(req.params.id);
    if (!dept) {
      res.status(404);
      throw new Error('Department not found');
    }
    dept.name = req.body.name ?? dept.name;
    dept.description = req.body.description ?? dept.description;
    await dept.save();
    res.json({ item: dept });
  } catch (e) {
    next(e);
  }
}

async function deleteDepartment(req, res, next) {
  try {
    const dept = await Department.findById(req.params.id);
    if (!dept) {
      res.status(404);
      throw new Error('Department not found');
    }
    await dept.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

module.exports = { listDepartments, createDepartment, updateDepartment, deleteDepartment };

