const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const Company = require('../models/Company');
const User = require('../models/User');
const Employee = require('../models/Employee');
const Branch = require('../models/Branch');
const Department = require('../models/Department');
const { departmentNameFromPosition } = require('../utils/positionDepartmentMap');

function normPin(v) {
  if (v === '' || v == null) return '';
  const s = String(v).trim();
  if (!s) return '';
  const n = Number(s);
  if (Number.isFinite(n)) return String(Math.trunc(n));
  return s;
}

function normalizeHeaderKey(k) {
  return String(k || '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pickPin(row) {
  for (const [k, v] of Object.entries(row)) {
    const kn = normalizeHeaderKey(k);
    if (
      kn === 'new code' ||
      kn === 'code' ||
      kn === 'pin' ||
      kn === 'fingerprint' ||
      kn === 'device id' ||
      kn === 'userid' ||
      kn === 'user id'
    ) {
      const p = normPin(v);
      if (p) return p;
    }
  }
  return normPin(row['New Code'] ?? row['new code'] ?? row.Code ?? row.PIN ?? row.pin);
}

function pickName(row) {
  for (const [k, v] of Object.entries(row)) {
    const kn = normalizeHeaderKey(k);
    if (kn === 'name in english' || kn === 'name' || kn === 'employee name' || kn === 'full name') {
      const s = String(v || '').trim();
      if (s) return s;
    }
    if (kn.includes('name') && kn.includes('english')) {
      const s = String(v || '').trim();
      if (s) return s;
    }
  }
  for (const [k, v] of Object.entries(row)) {
    const kn = normalizeHeaderKey(k);
    if (kn.includes('اسم')) {
      const s = String(v || '').trim();
      if (s) return s;
    }
  }
  return String(row['Name In English'] || row.name || '').trim();
}

function pickPosition(row) {
  for (const [k, v] of Object.entries(row)) {
    const kn = normalizeHeaderKey(k);
    if (kn === 'position' || kn === 'job' || kn === 'title' || kn === 'role' || kn === 'الوظيفة') {
      const s = String(v || '').trim();
      if (s) return s;
    }
  }
  return String(row.Position || row.position || '').trim();
}

/** Optional column "Department" / "القسم" in sheet; else department is inferred from Position. */
function pickDepartment(row) {
  for (const [k, v] of Object.entries(row)) {
    const kn = normalizeHeaderKey(k);
    if (
      kn === 'department' ||
      kn === 'dept' ||
      kn === 'section' ||
      kn === 'division' ||
      kn === 'القسم' ||
      kn === 'قسم'
    ) {
      const s = String(v || '').trim();
      if (s) return s;
    }
  }
  return String(row.Department || row.department || row.Section || '').trim();
}

async function ensureDepartment(companyId, name) {
  const n = String(name || '').trim();
  if (!n) return null;
  let d = await Department.findOne({ company: companyId, name: n });
  if (!d) d = await Department.create({ company: companyId, name: n });
  return d;
}

function isLikelyHeaderRow(pin, name) {
  const n = String(name || '').toLowerCase();
  const p = String(pin || '').toLowerCase();
  if (n.includes('name in english') || n === 'name' || n === 'position') return true;
  if (p === 'new code' || p === 'code') return true;
  return false;
}

function buildEmail(company, pin) {
  const idPart = String(company._id).replace(/[^a-f0-9]/gi, '').slice(-10);
  return `fp.${pin}.u${idPart}@import.example.com`.toLowerCase();
}

/**
 * @param {Buffer} buffer - .xlsx file
 * @param {{ companyId: import('mongoose').Types.ObjectId, defaultPassword?: string }} opts
 */
async function importFingerprintWorkbookBuffer(buffer, opts) {
  const companyId = opts.companyId;
  const defaultPassword = opts.defaultPassword != null ? String(opts.defaultPassword) : '0000';

  const company = await Company.findById(companyId).lean();
  if (!company) throw new Error('Company not found');

  const wb = XLSX.read(buffer, { type: 'buffer' });
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const result = {
    companySlug: company.slug,
    defaultPassword,
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [],
  };

  for (const sheetName of wb.SheetNames) {
    const nameTrim = String(sheetName).trim();
    if (!nameTrim) continue;

    let branch = await Branch.findOne({ company: companyId, name: nameTrim });
    if (!branch) {
      branch = await Branch.create({ company: companyId, name: nameTrim });
    }

    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });
    for (const row of rows) {
      const pin = pickPin(row);
      const empName = pickName(row);
      const position = pickPosition(row);

      if (!pin || !empName) continue;
      if (isLikelyHeaderRow(pin, empName)) {
        result.skipped += 1;
        continue;
      }

      const explicitDept = pickDepartment(row);
      const deptName = explicitDept || departmentNameFromPosition(position);
      // eslint-disable-next-line no-await-in-loop
      const deptDoc = deptName ? await ensureDepartment(companyId, deptName) : null;

      try {
        const email = buildEmail({ _id: companyId }, pin);
        let emp = await Employee.findOne({ company: companyId, biometricUserId: pin });

        if (emp) {
          emp.name = empName;
          emp.position = position || undefined;
          emp.branch = branch._id;
          if (deptDoc) emp.department = deptDoc._id;
          if (!emp.employeeCode) emp.employeeCode = pin;
          if (!emp.email || emp.email.includes('@import.example.com')) {
            emp.email = email;
          }
          await emp.save();

          if (emp.user) {
            const u = await User.findById(emp.user);
            if (u) {
              u.name = empName;
              if (String(u.email).toLowerCase() !== email) {
                const clash = await User.findOne({ company: companyId, email, _id: { $ne: u._id } });
                if (!clash) u.email = email;
              }
              await u.save();
            }
          } else {
            const user = await User.create({
              company: companyId,
              name: empName,
              email,
              passwordHash,
              role: 'Employee',
              employee: emp._id,
              mustChangePassword: true,
            });
            emp.user = user._id;
            await emp.save();
          }
          result.updated += 1;
          continue;
        }

        const clash = await Employee.findOne({ company: companyId, email });
        if (clash) {
          result.errors.push({ sheet: nameTrim, pin, message: 'Email already used by another employee' });
          continue;
        }

        emp = await Employee.create({
          company: companyId,
          branch: branch._id,
          department: deptDoc ? deptDoc._id : undefined,
          employeeCode: pin,
          name: empName,
          email,
          biometricUserId: pin,
          position: position || undefined,
          salary: 0,
          status: 'Active',
        });

        const user = await User.create({
          company: companyId,
          name: empName,
          email,
          passwordHash,
          role: 'Employee',
          employee: emp._id,
          mustChangePassword: true,
        });

        emp.user = user._id;
        await emp.save();
        result.created += 1;
      } catch (e) {
        result.errors.push({ sheet: nameTrim, pin, message: e.message || String(e) });
        if (result.errors.length > 50) break;
      }
    }
    if (result.errors.length > 50) break;
  }

  return result;
}

module.exports = {
  importFingerprintWorkbookBuffer,
  normPin,
  pickPin,
  pickName,
  pickPosition,
  pickDepartment,
  ensureDepartment,
};
