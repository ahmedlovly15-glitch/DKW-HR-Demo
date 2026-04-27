/**
 * Import employees + login users from fingerprint Excel (one sheet per branch).
 *
 * Usage (from backend folder, with .env containing MONGO_URI):
 *   node scripts/importFingerprintFromXlsx.js "C:/path/to/file.xlsx"
 *
 * Env:
 *   IMPORT_COMPANY_SLUG  (required) — company slug, e.g. demo
 *   IMPORT_DEFAULT_PASSWORD — default login password (default: 0000)
 *   IMPORT_XLSX_PATH — optional alternative to argv path
 *
 * Columns per row: "New Code" (PIN), "Name In English", "Position"
 */

require('dotenv').config();

const path = require('path');
const fs = require('fs');
const mongoose = require('mongoose');

const Company = require('../src/models/Company');
const { importFingerprintWorkbookBuffer } = require('../src/services/fingerprintImport.service');

const DEFAULT_PIN_PASSWORD = process.env.IMPORT_DEFAULT_PASSWORD || '0000';
const COMPANY_SLUG = process.env.IMPORT_COMPANY_SLUG;
const XLSX_PATH = process.argv[2] || process.env.IMPORT_XLSX_PATH;

async function main() {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is required in .env');
  if (!COMPANY_SLUG) throw new Error('Set IMPORT_COMPANY_SLUG in .env');
  if (!XLSX_PATH) throw new Error('Pass .xlsx path as first argument or set IMPORT_XLSX_PATH');

  const abs = path.resolve(XLSX_PATH);
  // eslint-disable-next-line no-console
  console.log('Reading', abs);

  await mongoose.connect(process.env.MONGO_URI);
  const company = await Company.findOne({ slug: String(COMPANY_SLUG).toLowerCase() });
  if (!company) throw new Error(`Company not found for slug: ${COMPANY_SLUG}`);

  const buf = fs.readFileSync(abs);
  const result = await importFingerprintWorkbookBuffer(buf, {
    companyId: company._id,
    defaultPassword: DEFAULT_PIN_PASSWORD,
  });

  // eslint-disable-next-line no-console
  console.log(JSON.stringify(result, null, 2));
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});
