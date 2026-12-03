const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const statePath = path.join(os.tmpdir(), `scratch-state-${process.pid}-${Date.now()}.json`);
process.env.SCRATCH_STATE_PATH = statePath;

const { playScratch, revealScratch, listScratchCards } = require('../src/services/scratchFileStore');

test('file deck keeps one card per phone and reveals it after half a scratch', async () => {
  try {
    const first = await playScratch('01550103095', 'سارة علي');
    assert.equal(first.ok, true);
    assert.equal(first.status, 'ready');
    assert.equal(first.revealed, false);
    assert.equal(first.phone, '01550103095');
    assert.equal(first.customerName, 'سارة علي');
    assert.equal(first.code, undefined);

    const again = await playScratch('015 5010 3095', 'اسم مختلف');
    assert.equal(again.status, 'ready');
    assert.equal(again.phone, '01550103095');
    assert.equal(again.customerName, 'سارة علي');
    assert.deepEqual(again, first);

    const raw = JSON.parse(await fs.promises.readFile(statePath, 'utf8'));
    const stored = raw.cards.find((card) => card.phone === '01550103095');
    stored.customerName = null;
    await fs.promises.writeFile(statePath, JSON.stringify(raw));
    const filled = await playScratch('01550103095', 'نور محمد');
    assert.equal(filled.customerName, 'نور محمد');
    const kept = await playScratch('01550103095', 'اسم آخر');
    assert.equal(kept.customerName, 'نور محمد');

    const bad = await playScratch('01012345678', '1');
    assert.equal(bad.httpStatus, 400);
    assert.equal(bad.status, 'invalid_name');
    assert.equal(bad.error, 'اكتب اسمك');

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

    const replay = await playScratch('01550103095', 'اسم آخر');
    assert.equal(replay.code, shown.code);
    assert.equal(replay.customerName, 'نور محمد');
    assert.equal(replay.status, 'revealed');
    assert.equal(new Date(shown.validUntil).getTime() - new Date(shown.validFrom).getTime(), 48 * 60 * 60 * 1000);
    assert.equal(replay.validFrom, shown.validFrom);
    assert.equal(replay.validUntil, shown.validUntil);

    const removed = await playScratch('01019462748', 'محمد الضبع');
    assert.equal(removed.status, 'removed');

    const summary = await listScratchCards();
    assert.equal(summary.used, summary.assigned);
    assert.equal(summary.used, 7);
    assert.equal(summary.byDiscount.find((row) => row.discountPercent === 10).remaining, 62);
    assert.equal(summary.byDiscount.find((row) => row.discountPercent === 25).remaining, 0);
    assert.equal(summary.cards.some((card) => card.phone === '01557343388' && card.customerName === 'Mohamed Mahmoud' && card.gift === 'Bin'), true);
    assert.equal(summary.byPrize.find((row) => row.discountPercent === 10 && row.gift === 'Bin').total, 10);
    assert.equal(summary.cards.some((card) => card.phone === '01033422171' && card.customerName === 'جانا محمد'), true);
    assert.equal(summary.cards.some((card) => card.phone === '01091220140' && card.customerName === 'احمد حسام'), true);
    assert.equal(summary.cards.some((card) => card.phone === '01013056034' && card.customerName === 'فؤاد احمد العدلي'), true);
    assert.ok(summary.removed.some((play) => play.voided && play.phone === '01019462748'));
    assert.equal(summary.byDiscount.length, 4);
    assert.equal(summary.byDiscount.reduce((sum, row) => sum + row.total, 0), 102);
    assert.equal(summary.cards.find((card) => card.phone === '01550103095').customerName, 'نور محمد');
  } finally {
    await fs.promises.rm(statePath, { force: true });
    await fs.promises.rm(`${statePath}.${process.pid}.tmp`, { force: true });
  }
});
