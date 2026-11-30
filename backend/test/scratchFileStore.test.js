const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const statePath = path.join(os.tmpdir(), `scratch-state-${process.pid}-${Date.now()}.json`);
process.env.SCRATCH_STATE_PATH = statePath;

const { playScratch, revealScratch } = require('../src/services/scratchFileStore');

test('file deck keeps one card per phone and reveals it after half a scratch', async () => {
  try {
    const first = await playScratch('01550103095');
    assert.equal(first.ok, true);
    assert.equal(first.status, 'ready');
    assert.equal(first.revealed, false);
    assert.equal(first.phone, '01550103095');
    assert.equal(first.code, undefined);

    const again = await playScratch('015 5010 3095');
    assert.equal(again.status, 'ready');
    assert.equal(again.phone, '01550103095');
    assert.deepEqual(again, first);

    const early = await revealScratch('01550103095', 10);
    assert.equal(early.httpStatus, 400);
    assert.equal(early.status, 'keep_scratching');
    assert.equal(early.code, undefined);

    const shown = await revealScratch('01550103095', 55);
    assert.equal(shown.status, 'revealed');
    assert.equal(shown.revealed, true);
    assert.equal(shown.phone, '01550103095');
    assert.match(shown.discountLabel, /^خصم \d+%$/);
    assert.ok(shown.code);

    const replay = await playScratch('01550103095');
    assert.equal(replay.code, shown.code);
    assert.equal(replay.status, 'revealed');
    assert.equal(new Date(shown.validUntil).getTime() - new Date(shown.validFrom).getTime(), 24 * 60 * 60 * 1000);
    assert.equal(replay.validFrom, shown.validFrom);
    assert.equal(replay.validUntil, shown.validUntil);
  } finally {
    await fs.promises.rm(statePath, { force: true });
    await fs.promises.rm(`${statePath}.${process.pid}.tmp`, { force: true });
  }
});
