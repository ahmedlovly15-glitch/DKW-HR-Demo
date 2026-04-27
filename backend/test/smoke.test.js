const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { ALL_PERMISSIONS, defaultRolePermissions, PERMISSIONS } = require('../src/utils/permissions');
const { normalizeCompanyIdFromUser } = require('../src/utils/companyContext');

test('exports a non-empty permission catalog', () => {
  assert.ok(Array.isArray(ALL_PERMISSIONS));
  assert.ok(ALL_PERMISSIONS.length > 10);
  assert.ok(PERMISSIONS.employees_read);
});

test('defaultRolePermissions returns HR and Manager bundles', () => {
  const d = defaultRolePermissions();
  assert.ok(Array.isArray(d.HR));
  assert.ok(d.HR.length > 5);
  assert.ok(Array.isArray(d.Manager));
});

test('normalizeCompanyIdFromUser handles ObjectId and populated company', () => {
  const id = new mongoose.Types.ObjectId();
  assert.equal(String(normalizeCompanyIdFromUser({ company: id })), String(id));
  assert.equal(String(normalizeCompanyIdFromUser({ company: { _id: id, name: 'X' } })), String(id));
  assert.equal(String(normalizeCompanyIdFromUser({ company: String(id) })), String(id));
  assert.equal(normalizeCompanyIdFromUser({ company: null }), null);
});
