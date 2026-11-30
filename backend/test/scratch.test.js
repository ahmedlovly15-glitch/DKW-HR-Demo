const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const mongoose = require('mongoose');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'scratch-test-secret';
process.env.SCRATCH_PUBLIC_LIMIT = '100000';

const {
  PRIZE_PLAN,
  DECK_SIZE,
  PRIORITY_TEXT,
  buildDeckDocuments,
  normalizeEgyptianMobile,
  playScratch,
  revealScratch,
  listScratchCards,
} = require('../src/services/scratchDeck');
const ScratchCard = require('../src/models/ScratchCard');
const scratchRoutes = require('../src/routes/scratchRoutes');
const { errorHandler } = require('../src/middleware/errorMiddleware');

function prizeKey(prize) {
  return `${prize.discountPercent}|${prize.gift || ''}`;
}

test('deck is 100 cards with the fixed prize mix and stable codes', () => {
  assert.equal(DECK_SIZE, 100);
  assert.equal(PRIZE_PLAN.reduce((sum, prize) => sum + prize.count, 0), 100);

  const docs = buildDeckDocuments();
  const again = buildDeckDocuments();
  assert.equal(docs.length, 100);
  assert.deepEqual(docs, again);

  const slots = new Set(docs.map((doc) => doc.slot));
  const codes = new Set(docs.map((doc) => doc.code));
  assert.equal(slots.size, 100);
  assert.equal(codes.size, 100);
  assert.equal(Math.min(...slots), 1);
  assert.equal(Math.max(...slots), 100);
  for (const doc of docs) {
    assert.match(doc.code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    assert.equal(doc.phone, null);
  }

  const expected = new Map(PRIZE_PLAN.map((prize) => [prizeKey(prize), prize.count]));
  const actual = new Map();
  for (const doc of docs) {
    const key = prizeKey(doc);
    actual.set(key, (actual.get(key) || 0) + 1);
  }
  assert.deepEqual(actual, expected);
});

test('normalizes Egyptian mobile numbers and rejects everything else', () => {
  assert.equal(normalizeEgyptianMobile('01012345678'), '01012345678');
  assert.equal(normalizeEgyptianMobile('010 1234 5678'), '01012345678');
  assert.equal(normalizeEgyptianMobile('+20 10 1234 5678'), '01012345678');
  assert.equal(normalizeEgyptianMobile('00201012345678'), '01012345678');
  assert.equal(normalizeEgyptianMobile('201012345678'), '01012345678');
  assert.equal(normalizeEgyptianMobile('٠١٠١٢٣٤٥٦٧٨'), '01012345678');
  assert.equal(normalizeEgyptianMobile('01112345678'), '01112345678');
  assert.equal(normalizeEgyptianMobile('01212345678'), '01212345678');
  assert.equal(normalizeEgyptianMobile('01512345678'), '01512345678');
  assert.equal(normalizeEgyptianMobile('01312345678'), null);
  assert.equal(normalizeEgyptianMobile('0101234567'), null);
  assert.equal(normalizeEgyptianMobile('02123456789'), null);
  assert.equal(normalizeEgyptianMobile(''), null);
  assert.equal(normalizeEgyptianMobile(null), null);
});

test('play, reveal, and the finished deck', async () => {
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());

  const app = express();
  app.use(express.json());
  app.use('/api/scratch', scratchRoutes);
  app.use(errorHandler);
  const server = app.listen(0);
  const port = server.address().port;

  async function post(path, body) {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }

  try {
    const first = await playScratch('01011111111');
    assert.equal(first.status, 'ready');
    assert.equal(first.revealed, false);
    assert.equal(first.phone, '01011111111');
    assert.equal(first.discountPercent, undefined);
    assert.equal(first.gift, undefined);
    assert.equal(first.code, undefined);
    assert.equal(JSON.stringify(first).includes('خصم'), false);
    assert.equal(JSON.stringify(first).includes(PRIORITY_TEXT), false);

    const again = await playScratch('+20 101 111 1111');
    assert.deepEqual(again, first);
    const arabic = await playScratch('٠١٠١١١١١١١١');
    assert.deepEqual(arabic, first);

    const phone = '01122222222';
    const [left, right] = await Promise.all([playScratch(phone), playScratch(phone)]);
    assert.equal(left.status, 'ready');
    assert.equal(right.status, 'ready');
    assert.equal(await ScratchCard.countDocuments({ phone }), 1);

    const hidden = await revealScratch('01011111111', 49);
    assert.equal(hidden.httpStatus, 400);
    assert.equal(hidden.status, 'keep_scratching');
    assert.equal(hidden.code, undefined);
    assert.equal(hidden.discountPercent, undefined);

    const shown = await revealScratch('010 1111 1111', 50);
    assert.equal(shown.status, 'revealed');
    assert.equal(shown.priority, PRIORITY_TEXT);
    assert.match(shown.discountLabel, /^خصم (10|15|20|25)%$/);
    assert.match(shown.code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
    if (shown.gift) assert.ok(['Note Book', 'Bin', 'ميدالية'].includes(shown.gift));

    const replay = await playScratch('01011111111');
    assert.equal(replay.code, shown.code);
    assert.equal(replay.discountLabel, shown.discountLabel);
    assert.equal(replay.gift, shown.gift);
    assert.equal(replay.priority, PRIORITY_TEXT);

    const played = await post('/api/scratch/play', { phone: '01233333333' });
    assert.equal(played.status, 200);
    assert.equal(played.body.revealed, false);
    assert.equal(played.body.code, undefined);

    const tooSoon = await post('/api/scratch/reveal', { phone: '01233333333', scratchPercent: 10 });
    assert.equal(tooSoon.status, 400);
    assert.equal(tooSoon.body.status, 'keep_scratching');
    assert.equal(tooSoon.body.code, undefined);

    const revealed = await post('/api/scratch/reveal', { phone: '01233333333', scratchPercent: 63 });
    assert.equal(revealed.status, 200);
    assert.equal(revealed.body.revealed, true);
    assert.equal(revealed.body.priority, PRIORITY_TEXT);

    const staff = await fetch(`http://127.0.0.1:${port}/api/scratch/cards`);
    assert.equal(staff.status, 401);

    for (let i = 0; i < 97; i += 1) {
      const nextPhone = `015${String(10000000 + i)}`;
      const result = await playScratch(nextPhone);
      assert.equal(result.status, 'ready', nextPhone);
    }
    assert.equal(await ScratchCard.countDocuments({ phone: { $type: 'string' } }), 100);

    const extra = await playScratch('01099999999');
    assert.equal(extra.status, 'finished');
    assert.match(extra.message, /انتهى العرض/);
    assert.equal(extra.code, undefined);

    const original = await playScratch('01011111111');
    assert.equal(original.status, 'revealed');
    assert.ok(original.code);

    const summary = await listScratchCards();
    assert.equal(summary.total, 100);
    assert.equal(summary.assigned, 100);
    assert.equal(summary.remaining, 0);
    assert.equal(summary.revealed, 2);

    const counts = new Map();
    for (const card of summary.cards) {
      const key = prizeKey(card);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const expected = new Map(PRIZE_PLAN.map((prize) => [prizeKey(prize), prize.count]));
    assert.deepEqual(counts, expected);
  } finally {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
    await mongoose.disconnect();
    await mongod.stop();
  }
});
