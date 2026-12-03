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
  deckSummary,
  normalizeEgyptianMobile,
  normalizeCustomerName,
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

test('deck is 102 cards with the fixed prize mix and stable codes', () => {
  assert.equal(DECK_SIZE, 102);
  assert.equal(PRIZE_PLAN.reduce((sum, prize) => sum + prize.count, 0), 102);

  const docs = buildDeckDocuments();
  const again = buildDeckDocuments();
  assert.equal(docs.length, 102);
  assert.deepEqual(docs, again);

  const slots = new Set(docs.map((doc) => doc.slot));
  const codes = new Set(docs.map((doc) => doc.code));
  assert.equal(slots.size, 102);
  assert.equal(codes.size, 102);
  assert.equal(Math.min(...slots), 1);
  assert.equal(Math.max(...slots), 102);
  const claimed = docs.filter((doc) => doc.phone);
  assert.deepEqual(
    claimed.map((doc) => doc.phone).sort(),
    ['01013056034', '01033422171', '01091220140', '01557343388']
  );
  const mahmoud = claimed.find((doc) => doc.phone === '01557343388');
  assert.equal(mahmoud.customerName, 'Mohamed Mahmoud');
  assert.equal(mahmoud.discountPercent, 10);
  assert.equal(mahmoud.gift, 'Bin');
  for (const doc of claimed) {
    if (doc.phone === '01557343388') continue;
    assert.equal(doc.discountPercent, 25);
    assert.ok(doc.revealedAt);
    assert.ok(['جانا محمد', 'احمد حسام', 'فؤاد احمد العدلي'].includes(doc.customerName));
  }
  for (const doc of docs) {
    assert.match(doc.code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{6}$/);
  }

  assert.ok(docs.slice(0, 30).every((doc) => doc.discountPercent === 10));
  assert.ok(docs.filter((doc) => doc.discountPercent === 20 || doc.discountPercent === 25).every((doc) => doc.slot >= 61));
  const highSlots = docs
    .filter((doc) => doc.discountPercent >= 20)
    .map((doc) => doc.slot)
    .sort((left, right) => left - right);
  for (let index = 1; index < highSlots.length; index += 1) {
    assert.ok(highSlots[index] - highSlots[index - 1] >= 4);
  }
  const twentyFiveSlots = docs.filter((doc) => doc.discountPercent === 25).map((doc) => doc.slot);
  assert.equal(twentyFiveSlots.length, 4);
  for (let i = 0; i < twentyFiveSlots.length; i += 1) {
    for (let j = i + 1; j < twentyFiveSlots.length; j += 1) {
      assert.ok(Math.abs(twentyFiveSlots[i] - twentyFiveSlots[j]) >= 8);
    }
  }

  const expected = new Map(PRIZE_PLAN.map((prize) => [prizeKey(prize), prize.count]));
  const actual = new Map();
  for (const doc of docs) {
    const key = prizeKey(doc);
    actual.set(key, (actual.get(key) || 0) + 1);
  }
  assert.deepEqual(actual, expected);

  const fresh = deckSummary(docs);
  const ten = fresh.byDiscount.find((row) => row.discountPercent === 10);
  assert.equal(ten.total, 65);
  assert.equal(ten.used, 2);
  assert.equal(ten.remaining, 63);
  const twenty = fresh.byDiscount.find((row) => row.discountPercent === 20);
  assert.equal(twenty.total, 3);
  assert.equal(twenty.remaining, 3);
  const twentyFive = fresh.byDiscount.find((row) => row.discountPercent === 25);
  assert.equal(twentyFive.total, 4);
  assert.equal(twentyFive.used, 3);
  assert.equal(twentyFive.remaining, 1);
  const bin = fresh.byPrize.find((row) => row.discountPercent === 10 && row.gift === 'Bin');
  assert.equal(bin.total, 10);
  assert.equal(bin.used, 2);
  assert.equal(bin.remaining, 8);
});

test('normalizes customer names and rejects everything else', () => {
  assert.equal(normalizeCustomerName('  أحمد   علي  '), 'أحمد علي');
  assert.equal(normalizeCustomerName('أب'), 'أب');
  assert.equal(normalizeCustomerName("O'Brien"), "O'Brien");
  assert.equal(normalizeCustomerName('O’Brien'), 'O’Brien');
  assert.equal(normalizeCustomerName('Anne-Marie'), 'Anne-Marie');
  assert.equal(normalizeCustomerName('أ'.repeat(40)), 'أ'.repeat(40));
  assert.equal(normalizeCustomerName('أ'), null);
  assert.equal(normalizeCustomerName('   '), null);
  assert.equal(normalizeCustomerName('123'), null);
  assert.equal(normalizeCustomerName('أ'.repeat(41)), null);
  assert.equal(normalizeCustomerName(null), null);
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
    const first = await playScratch('01011111111', 'أحمد علي');
    assert.equal(first.status, 'ready');
    assert.equal(first.revealed, false);
    assert.equal(first.phone, '01011111111');
    assert.equal(first.customerName, 'أحمد علي');
    assert.equal(first.discountPercent, undefined);
    assert.equal(first.gift, undefined);
    assert.equal(first.code, undefined);
    assert.equal(JSON.stringify(first).includes('خصم'), false);
    assert.equal(JSON.stringify(first).includes(PRIORITY_TEXT), false);

    const again = await playScratch('+20 101 111 1111', 'اسم مختلف');
    assert.equal(again.customerName, 'أحمد علي');
    assert.deepEqual(again, first);
    const arabic = await playScratch('٠١٠١١١١١١١١', '  أحمد   علي  ');
    assert.deepEqual(arabic, first);

    const unnamed = await ScratchCard.findOne({ phone: '01011111111' });
    unnamed.customerName = null;
    await unnamed.save();
    const filled = await playScratch('01011111111', 'منى حسن');
    assert.equal(filled.customerName, 'منى حسن');
    const kept = await playScratch('01011111111', 'اسم تاني');
    assert.equal(kept.customerName, 'منى حسن');

    const badName = await playScratch('01088888888', 'أ');
    assert.equal(badName.httpStatus, 400);
    assert.equal(badName.status, 'invalid_name');
    assert.equal(badName.error, 'اكتب اسمك');
    assert.equal(await ScratchCard.countDocuments({ phone: '01088888888' }), 0);

    const phone = '01122222222';
    const [left, right] = await Promise.all([playScratch(phone, 'سارة أحمد'), playScratch(phone, 'ليلى محمد')]);
    assert.equal(left.status, 'ready');
    assert.equal(right.status, 'ready');
    assert.equal(left.customerName, right.customerName);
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

    const replay = await playScratch('01011111111', 'اسم تاني');
    assert.equal(replay.customerName, 'منى حسن');
    assert.equal(replay.code, shown.code);
    assert.equal(replay.discountLabel, shown.discountLabel);
    assert.equal(replay.gift, shown.gift);
    assert.equal(replay.priority, PRIORITY_TEXT);

    const played = await post('/api/scratch/play', { phone: '01233333333', name: 'ليلى حسن' });
    assert.equal(played.status, 200);
    assert.equal(played.body.revealed, false);
    assert.equal(played.body.customerName, 'ليلى حسن');
    assert.equal(played.body.code, undefined);

    const nameless = await post('/api/scratch/play', { phone: '01244444444', name: ' ' });
    assert.equal(nameless.status, 400);
    assert.equal(nameless.body.status, 'invalid_name');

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

    const deskRes = await fetch(`http://127.0.0.1:${port}/api/scratch/desk`);
    assert.equal(deskRes.status, 200);
    const deskText = await deskRes.text();
    assert.equal(deskText.toLowerCase().includes('code'), false);
    const desk = JSON.parse(deskText);
    assert.equal(desk.ok, true);
    assert.equal(desk.players.some((player) => player.phone === '01011111111' && player.customerName === 'منى حسن'), true);
    assert.equal(desk.byDiscount.length, 4);
    assert.equal(desk.players.some((player) => Object.prototype.hasOwnProperty.call(player, 'code')), false);
    assert.equal(
      desk.players.some((player) => player.phone === '01033422171' && player.customerName === 'جانا محمد' && player.discountPercent === 25),
      true
    );
    assert.equal(
      desk.players.some((player) => player.phone === '01091220140' && player.customerName === 'احمد حسام' && player.discountPercent === 25),
      true
    );
    assert.equal(
      desk.players.some((player) => player.phone === '01013056034' && player.customerName === 'فؤاد احمد العدلي' && player.discountPercent === 25),
      true
    );
    assert.equal(desk.byPrize.find((row) => row.discountPercent === 25).remaining, 1);
    assert.equal(
      desk.players.some((player) => player.phone === '01557343388' && player.customerName === 'Mohamed Mahmoud' && player.discountPercent === 10 && player.gift === 'Bin'),
      true
    );

    const spent = await ScratchCard.countDocuments({ spent: true });
    const taken = await ScratchCard.countDocuments({ phone: { $type: 'string' } });
    for (let i = 0; i < DECK_SIZE - spent - taken; i += 1) {
      const nextPhone = `015${String(10000000 + i)}`;
      const result = await playScratch(nextPhone, 'لاعب');
      assert.equal(result.status, 'ready', nextPhone);
    }
    assert.equal(await ScratchCard.countDocuments({ phone: { $type: 'string' } }), DECK_SIZE - spent);

    const extra = await playScratch('01099999999', 'زيادة');
    assert.equal(extra.status, 'finished');
    assert.match(extra.message, /انتهى العرض/);
    assert.equal(extra.code, undefined);

    const original = await playScratch('01011111111', 'اسم تاني');
    assert.equal(original.status, 'revealed');
    assert.equal(original.customerName, 'منى حسن');
    assert.ok(original.code);

    const summary = await listScratchCards();
    assert.equal(summary.total, DECK_SIZE);
    assert.equal(summary.assigned, DECK_SIZE);
    assert.equal(summary.used, DECK_SIZE);
    assert.equal(summary.remaining, 0);
    assert.equal(summary.revealed, 6);
    assert.equal(summary.byDiscount.reduce((sum, row) => sum + row.total, 0), DECK_SIZE);
    assert.equal(summary.byDiscount.reduce((sum, row) => sum + row.used, 0), DECK_SIZE);
    assert.equal(summary.byDiscount.reduce((sum, row) => sum + row.remaining, 0), 0);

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
