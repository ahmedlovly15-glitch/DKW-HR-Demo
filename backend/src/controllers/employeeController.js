const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { validationResult } = require('express-validator');
const Employee = require('../models/Employee');
const User = require('../models/User');
const Leave = require('../models/Leave');
const { PERMISSIONS } = require('../utils/permissions');
const { auditLog } = require('../services/audit.service');
const { managedBranchIds, resolveManagerScopedEmployee } = require('../utils/managerScope');
const { assertCanViewEmployeeProfile } = require('../utils/profileAccess');
const { buildEmployeeLeaveSummary } = require('../services/egyptianLeaveService');
const { importFingerprintWorkbookBuffer } = require('../services/fingerprintImport.service');

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listEmployees(req, res, next) {
  try {
    const { q, department, status, branch, page = 1, limit = 25 } = req.query;
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
    const filter = { company: req.companyId };
    const andParts = [];

    // Manager: direct reports OR employees in branches this user manages
    if (req.user.role === 'Manager') {
      if (!req.user.employee) {
        res.status(400);
        throw new Error('Employee profile not linked');
      }
      const branchIds = await managedBranchIds(req.companyId, req.user.employee);
      const scopeOr = [{ manager: req.user.employee }];
      if (branchIds.length) scopeOr.push({ branch: { $in: branchIds } });
      andParts.push({ $or: scopeOr });
    }
    if (department) filter.department = department;
    if (status) filter.status = status;
    if (branch) filter.branch = branch;
    if (q) {
      andParts.push({
        $or: [
          { name: { $regex: String(q), $options: 'i' } },
          { employeeCode: { $regex: String(q), $options: 'i' } },
          { biometricUserId: { $regex: String(q), $options: 'i' } },
          { phone: { $regex: String(q), $options: 'i' } },
          { position: { $regex: String(q), $options: 'i' } },
        ],
      });
    }
    if (andParts.length) filter.$and = andParts;

    const skip = (pageNum - 1) * limitNum;
    const SORT_FALLBACK = 2147483647;

    const [idRows, total] = await Promise.all([
      Employee.aggregate([
        { $match: filter },
        {
          $addFields: {
            _codeSort: {
              $convert: {
                input: {
                  $trim: {
                    input: {
                      $toString: {
                        $ifNull: ['$employeeCode', { $ifNull: ['$biometricUserId', ''] }],
                      },
                    },
                  },
                },
                to: 'long',
                onError: SORT_FALLBACK,
                onNull: SORT_FALLBACK,
              },
            },
          },
        },
        { $sort: { _codeSort: 1, name: 1 } },
        { $skip: skip },
        { $limit: limitNum },
        { $project: { _id: 1 } },
      ]),
      Employee.countDocuments(filter),
    ]);

    const ids = idRows.map((r) => r._id);
    const itemsRaw = await Employee.find({ _id: { $in: ids } })
      .populate('department')
      .populate('branch');
    const order = new Map(ids.map((id, i) => [String(id), i]));
    const items = itemsRaw.sort((a, b) => order.get(String(a._id)) - order.get(String(b._id)));

    res.json({ items, page: pageNum, limit: limitNum, total });
  } catch (e) {
    next(e);
  }
}

async function getEmployee(req, res, next) {
  try {
    if (req.user.role === 'Manager') {
      if (!req.user.employee) {
        res.status(400);
        throw new Error('Employee profile not linked');
      }
      const ok = await resolveManagerScopedEmployee(req.companyId, req.user.employee, req.params.id);
      if (!ok) {
        res.status(403);
        throw new Error('Forbidden');
      }
    }
    const item = await Employee.findOne({ _id: req.params.id, company: req.companyId })
      .populate('department')
      .populate('branch');
    if (!item) {
      res.status(404);
      throw new Error('Employee not found');
    }
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function getMyEmployee(req, res, next) {
  try {
    if (!req.user.employee) {
      res.status(404);
      throw new Error('Employee profile not linked');
    }
    const item = await Employee.findOne({ _id: req.user.employee, company: req.companyId })
      .populate('department')
      .populate('branch');
    if (!item) {
      res.status(404);
      throw new Error('Employee not found');
    }
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

function sanitizeProfileEmployee(empDoc, { includeSensitive }) {
  const o = empDoc.toObject ? empDoc.toObject() : { ...empDoc };
  if (!includeSensitive) {
    delete o.salary;
    delete o.documents;
    delete o.annualLeaveAdjustmentDays;
  }
  return o;
}

async function getEmployeeProfile(req, res, next) {
  try {
    const allowed = await assertCanViewEmployeeProfile(req, req.params.id);
    if (!allowed) {
      res.status(403);
      throw new Error('Unauthorized to view this profile');
    }
    const item = await Employee.findOne({ _id: req.params.id, company: req.companyId })
      .populate('department')
      .populate('branch')
      .populate('manager', 'name email position');
    if (!item) {
      res.status(404);
      throw new Error('Employee not found');
    }
    const includeSensitive = req.permissions?.has?.(PERMISSIONS.employees_write) ?? false;
    const canEdit = includeSensitive && ['Admin', 'HR'].includes(req.user.role);
    const leave = await buildEmployeeLeaveSummary({ employee: item, companyId: req.companyId, Leave });
    res.json({
      item: sanitizeProfileEmployee(item, { includeSensitive }),
      leave,
      access: { canEdit, includeSensitive },
    });
  } catch (e) {
    next(e);
  }
}

async function patchEmployeeProfile(req, res, next) {
  try {
    assertValid(req, res);
    const emp = await Employee.findOne({ _id: req.params.id, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    if (req.body.annualLeaveAdjustmentDays !== undefined || req.body.leaveHrCredits !== undefined) {
      if (!['Admin', 'HR'].includes(req.user.role)) {
        res.status(403);
        throw new Error('Not authorized');
      }
    }

    if (req.body.name !== undefined) emp.name = req.body.name;
    if (req.body.biometricUserId !== undefined) emp.biometricUserId = req.body.biometricUserId || undefined;
    if (req.body.position !== undefined) emp.position = req.body.position || undefined;
    if (req.body.manager !== undefined) {
      if (!req.body.manager) emp.manager = undefined;
      else {
        const mgr = await Employee.findOne({ _id: req.body.manager, company: req.companyId });
        if (!mgr) {
          res.status(400);
          throw new Error('Manager not found in company');
        }
        emp.manager = mgr._id;
      }
    }
    if (req.body.dateOfBirth !== undefined) {
      emp.dateOfBirth = req.body.dateOfBirth ? new Date(req.body.dateOfBirth) : undefined;
    }
    if (req.body.annualLeaveAdjustmentDays !== undefined) {
      emp.annualLeaveAdjustmentDays = Number(req.body.annualLeaveAdjustmentDays) || 0;
    }
    if (req.body.leaveHrCredits !== undefined) {
      const c = req.body.leaveHrCredits || {};
      emp.leaveHrCredits = emp.leaveHrCredits || {};
      if (c.annualExtraDays !== undefined) emp.leaveHrCredits.annualExtraDays = Number(c.annualExtraDays) || 0;
      if (c.casualExtraDays !== undefined) emp.leaveHrCredits.casualExtraDays = Number(c.casualExtraDays) || 0;
      if (c.sickEntitledDays !== undefined) {
        emp.leaveHrCredits.sickEntitledDays =
          c.sickEntitledDays === null || c.sickEntitledDays === '' ? undefined : Number(c.sickEntitledDays);
      }
    }

    await emp.save();
    const item = await Employee.findById(emp._id)
      .populate('department')
      .populate('branch')
      .populate('manager', 'name email position');
    const leave = await buildEmployeeLeaveSummary({ employee: item, companyId: req.companyId, Leave });
    res.json({
      item: sanitizeProfileEmployee(item, { includeSensitive: true }),
      leave,
      access: { canEdit: true, includeSensitive: true },
    });
  } catch (e) {
    next(e);
  }
}

function syntheticEmployeeEmail(companyId, body) {
  const slug =
    String(body.employeeCode || body.biometricUserId || body.name || 'emp')
      .trim()
      .replace(/[^a-z0-9]/gi, '')
      .slice(0, 24) || 'emp';
  const tail = crypto.randomBytes(4).toString('hex');
  return `${slug}.${String(companyId).replace(/[^a-f0-9]/gi, '').slice(-8)}.${tail}@noemail.local`.toLowerCase();
}

async function createEmployee(req, res, next) {
  try {
    assertValid(req, res);

    let email = String(req.body.email || '').trim().toLowerCase();
    if (!email) {
      email = syntheticEmployeeEmail(req.companyId, req.body);
      let tries = 0;
      while (
        tries < 8 &&
        (await Employee.findOne({ company: req.companyId, email }).select('_id'))
      ) {
        email = syntheticEmployeeEmail(req.companyId, req.body);
        tries += 1;
      }
    }

    const emp = await Employee.create({
      company: req.companyId,
      employeeCode: req.body.employeeCode || undefined,
      branch: req.body.branch || undefined,
      name: req.body.name,
      email,
      phone: req.body.phone,
      biometricUserId: req.body.biometricUserId || undefined,
      position: req.body.position,
      department: req.body.department || undefined,
      manager: req.body.manager || undefined,
      hireDate: req.body.hireDate ? new Date(req.body.hireDate) : undefined,
      salary: Number(req.body.salary),
      status: req.body.status || 'Active',
    });

    const item = await Employee.findById(emp._id).populate('department').populate('branch');
    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function updateEmployee(req, res, next) {
  try {
    assertValid(req, res);
    const emp = await Employee.findOne({ _id: req.params.id, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const beforeSnap = {
      name: emp.name,
      email: emp.email,
      salary: emp.salary,
      biometricUserId: emp.biometricUserId,
      status: emp.status,
    };

    emp.employeeCode = req.body.employeeCode ?? emp.employeeCode;
    emp.branch = req.body.branch ?? emp.branch;
    emp.name = req.body.name ?? emp.name;
    emp.email = req.body.email ?? emp.email;
    emp.phone = req.body.phone ?? emp.phone;
    if (req.body.biometricUserId !== undefined) {
      const v = req.body.biometricUserId;
      emp.biometricUserId =
        v === null || v === '' ? undefined : String(v).trim() || undefined;
    }
    emp.position = req.body.position ?? emp.position;
    emp.department = req.body.department ?? emp.department;
    emp.manager = req.body.manager ?? emp.manager;
    emp.hireDate = req.body.hireDate !== undefined ? new Date(req.body.hireDate) : emp.hireDate;
    emp.salary = req.body.salary !== undefined ? Number(req.body.salary) : emp.salary;
    emp.status = req.body.status ?? emp.status;

    await emp.save();

    const afterSnap = {
      name: emp.name,
      email: emp.email,
      salary: emp.salary,
      biometricUserId: emp.biometricUserId,
      status: emp.status,
    };
    const changed = {};
    for (const k of Object.keys(beforeSnap)) {
      if (String(beforeSnap[k] ?? '') !== String(afterSnap[k] ?? '')) changed[k] = { from: beforeSnap[k], to: afterSnap[k] };
    }
    if (Object.keys(changed).length) {
      await auditLog({
        req,
        action: 'employee.update',
        entity: 'Employee',
        entityId: String(emp._id),
        before: beforeSnap,
        after: afterSnap,
        meta: { changed },
      });
    }

    const item = await Employee.findById(emp._id).populate('department').populate('branch');
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function addEmployeeDocument(req, res, next) {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }
    if (!req.file) {
      res.status(400);
      throw new Error('file is required');
    }
    const label = String(req.body.label || '').trim();
    emp.fileAttachments = emp.fileAttachments || [];
    emp.fileAttachments.push({
      label,
      storedName: req.file.filename,
      originalName: req.file.originalname,
      uploadedAt: new Date(),
    });
    await emp.save();
    await auditLog({
      req,
      action: 'employee.document.add',
      entity: 'Employee',
      entityId: String(emp._id),
      meta: { storedName: req.file.filename, label },
    });
    const item = await Employee.findById(emp._id).populate('department').populate('branch');
    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function removeEmployeeDocument(req, res, next) {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }
    const { storedName } = req.params;
    const idx = (emp.fileAttachments || []).findIndex((a) => a.storedName === storedName);
    if (idx < 0) {
      res.status(404);
      throw new Error('Attachment not found');
    }
    const uploadRoot = path.resolve(process.cwd(), process.env.UPLOAD_DIR || 'src/uploads');
    const fp = path.join(uploadRoot, 'employee-docs', storedName);
    try {
      fs.unlinkSync(fp);
    } catch {
      /* ignore missing file */
    }
    emp.fileAttachments.splice(idx, 1);
    await emp.save();
    await auditLog({
      req,
      action: 'employee.document.remove',
      entity: 'Employee',
      entityId: String(emp._id),
      meta: { storedName },
    });
    const item = await Employee.findById(emp._id).populate('department').populate('branch');
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function deleteEmployee(req, res, next) {
  try {
    const emp = await Employee.findOne({ _id: req.params.id, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }
    await User.updateMany({ employee: emp._id }, { $set: { employee: null } });
    await emp.deleteOne();
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

async function importFingerprintExcel(req, res, next) {
  try {
    if (!req.file?.buffer?.length) {
      res.status(400);
      throw new Error('Excel file (.xlsx) required in field "file"');
    }
    const defaultPassword = process.env.IMPORT_DEFAULT_PASSWORD || '0000';
    const result = await importFingerprintWorkbookBuffer(req.file.buffer, {
      companyId: req.companyId,
      defaultPassword,
    });
    await auditLog({
      req,
      action: 'employee.import.fingerprint_xlsx',
      entity: 'Company',
      entityId: String(req.companyId),
      meta: {
        created: result.created,
        updated: result.updated,
        skipped: result.skipped,
        errorCount: result.errors.length,
      },
    });
    res.json(result);
  } catch (e) {
    next(e);
  }
}

module.exports = {
  listEmployees,
  getEmployee,
  getMyEmployee,
  getEmployeeProfile,
  patchEmployeeProfile,
  createEmployee,
  updateEmployee,
  addEmployeeDocument,
  removeEmployeeDocument,
  deleteEmployee,
  importFingerprintExcel,
};

