/**
 * Import employees + Users from multiple CSV files (one file per branch).
 *
 * Usage (from backend folder, .env with MONGO_URI):
 *   node scripts/importFingerprintFromCsvDir.js "C:/path/to/folder"
 *
 * Each *.csv in the folder is processed. Branch name:
 *   - From filename after last " - " if present (e.g. "report - Alex.csv" -> "Alex")
 *   - Else the whole basename without .csv (e.g. "Mokkatam.csv" -> "Mokkatam")
 *
 * Columns (header row): New Code, Name In English, Position (flexible names via pickPin/pickName/pickPosition)
 *
 * Env:
 *   IMPORT_COMPANY_SLUG  (default: demo)
 *   IMPORT_DEFAULT_PASSWORD (default: 0000)
 *
 * Duplicate rule: if Employee with same biometricUserId (New Code) exists for the company, row is skipped.
 */

require('dotenv').config();

const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const Company = require('../src/models/Company');
const User = require('../src/models/User');
const Employee = require('../src/models/Employee');
const Branch = require('../src/models/Branch');
const { departmentNameFromPosition } = require('../src/utils/positionDepartmentMap');
const {
  pickPin,
  pickName,
  pickPosition,
  pickDepartment,
  ensureDepartment,
} = require('../src/services/fingerprintImport.service');

function isLikelyHeaderRow(pin, name) {
  const n = String(name || '').toLowerCase();
  const p = String(pin || '').toLowerCase();
  if (n.includes('name in english') || n === 'name' || n === 'position') return true;
  if (p === 'new code' || p === 'code') return true;
  return false;
}

function branchNameFromCsvFilename(basename) {
  const name = basename.replace(/\.csv$/i, '').trim();
  const sep = ' - ';
  const i = name.lastIndexOf(sep);
  if (i >= 0) return name.slice(i + sep.length).trim();
  return name;
}

function readCsvRows(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

function buildImportEmail(companyId, pin) {
  const idPart = String(companyId).replace(/[^a-f0-9]/gi, '').slice(-10);
  return `fp.${pin}.u${idPart}@import.example.com`.toLowerCase();
}

async function main() {
  const dirArg = process.argv[2] || process.env.CSV_IMPORT_DIR;
  if (!dirArg) {
    throw new Error('Pass folder path: node scripts/importFingerprintFromCsvDir.js <dir>');
  }
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required in .env');

  const slug = String(process.env.IMPORT_COMPANY_SLUG || 'demo').toLowerCase();
  const defaultPassword = String(process.env.IMPORT_DEFAULT_PASSWORD || '0000');

  const abs = path.resolve(dirArg);
  if (!fs.existsSync(abs)) throw new Error(`Path not found: ${abs}`);
  if (!fs.statSync(abs).isDirectory()) throw new Error(`Not a directory: ${abs}`);

  await mongoose.connect(process.env.MONGO_URI);
  const company = await Company.findOne({ slug });
  if (!company) throw new Error(`Company not found for slug: ${slug}`);

  const passwordHash = await bcrypt.hash(defaultPassword, 10);
  const files = fs
    .readdirSync(abs)
    .filter((f) => f.toLowerCase().endsWith('.csv'))
    .sort((a, b) => a.localeCompare(b));

  const perBranch = [];
  let totalCreated = 0;
  let totalSkippedDuplicate = 0;
  let totalSkippedEmpty = 0;

  for (const file of files) {
    const branchLabel = branchNameFromCsvFilename(file);
    let branch = await Branch.findOne({ company: company._id, name: branchLabel });
    if (!branch) {
      branch = await Branch.create({ company: company._id, name: branchLabel });
    }

    const fp = path.join(abs, file);
    const rows = await readCsvRows(fp);
    const stats = {
      branch: branchLabel,
      file,
      created: 0,
      skippedDuplicate: 0,
      skippedEmpty: 0,
      errors: [],
    };

    for (const row of rows) {
      const pin = pickPin(row);
      let empName = pickName(row);
      let position = pickPosition(row);
      empName = String(empName || '').trim();
      position = String(position || '').trim();
      if (position === '') position = undefined;

      if (!pin || !empName) {
        stats.skippedEmpty += 1;
        continue;
      }
      if (isLikelyHeaderRow(pin, empName)) {
        stats.skippedEmpty += 1;
        continue;
      }

      const explicitDept = pickDepartment(row);
      const deptName = explicitDept || departmentNameFromPosition(position);
      // eslint-disable-next-line no-await-in-loop
      const deptDoc = deptName ? await ensureDepartment(company._id, deptName) : null;

      const exists = await Employee.findOne({ company: company._id, biometricUserId: pin });
      if (exists) {
        stats.skippedDuplicate += 1;
        continue;
      }

      try {
        const email = buildImportEmail(company._id, pin);
        const emailClash = await Employee.findOne({ company: company._id, email });
        if (emailClash) {
          stats.errors.push({ pin, message: 'Synthetic email already used by another employee' });
          continue;
        }

        const emp = await Employee.create({
          company: company._id,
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
          company: company._id,
          name: empName,
          email,
          passwordHash,
          role: 'Employee',
          employee: emp._id,
          mustChangePassword: true,
        });

        emp.user = user._id;
        await emp.save();
        stats.created += 1;
      } catch (e) {
        stats.errors.push({ pin, message: e.message || String(e) });
      }
    }

    perBranch.push(stats);
    totalCreated += stats.created;
    totalSkippedDuplicate += stats.skippedDuplicate;
    totalSkippedEmpty += stats.skippedEmpty;
  }

  const summary = {
    companySlug: slug,
    defaultPassword,
    csvFilesProcessed: files.length,
    totalCreated,
    totalSkippedDuplicate,
    totalSkippedEmpty,
    perBranch: perBranch.map((s) => ({
      branch: s.branch,
      file: s.file,
      imported: s.created,
      skippedDuplicate: s.skippedDuplicate,
      skippedEmptyOrHeader: s.skippedEmpty,
      errorCount: s.errors.length,
      errors: s.errors.slice(0, 10),
    })),
  };

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(summary, null, 2));
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
