const ScratchCard = require('../models/ScratchCard');

/** Tanta promo stock. One 10% bin and two 25% cards are already handed out. */
const PRIZE_PLAN = [
  { count: 30, discountPercent: 10, gift: null },
  { count: 15, discountPercent: 10, gift: 'Note Book' },
  { count: 10, discountPercent: 10, gift: 'Bin' },
  { count: 10, discountPercent: 10, gift: 'ميدالية' },
  { count: 15, discountPercent: 15, gift: null },
  { count: 5, discountPercent: 15, gift: 'Note Book' },
  { count: 5, discountPercent: 15, gift: 'Bin' },
  { count: 5, discountPercent: 15, gift: 'ميدالية' },
  { count: 3, discountPercent: 20, gift: null },
  { count: 4, discountPercent: 25, gift: null },
];

const DECK_SIZE = PRIZE_PLAN.reduce((sum, prize) => sum + prize.count, 0);
// Bump this to throw away every earlier play and start a fresh deck.
const DECK_EPOCH = 5;
const REVEAL_THRESHOLD = 50;
const PRIORITY_TEXT = 'وليك الأولوية';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHUFFLE_SEED = 0x51a7c3;
const OPENING_TEN_ONLY = 30;
const HIGH_FROM_SLOT = 61;

if (DECK_SIZE !== 102) {
  throw new Error(`Scratch deck must contain 102 cards, got ${DECK_SIZE}`);
}

const BIN_WIN = {
  customerName: 'Mohamed Mahmoud',
  phone: '01557343388',
  discountPercent: 10,
  gift: 'Bin',
  revealedAt: '2026-12-03T16:06:00.000Z',
};

const CLAIMED_WINS = [
  {
    customerName: 'جانا محمد',
    phone: '01033422171',
    discountPercent: 25,
    revealedAt: '2026-12-03T14:58:00.000Z',
  },
  {
    customerName: 'احمد حسام',
    phone: '01091220140',
    discountPercent: 25,
    revealedAt: '2026-12-03T14:58:30.000Z',
  },
  {
    customerName: 'فؤاد احمد العدلي',
    phone: '01013056034',
    discountPercent: 25,
    revealedAt: '2026-12-03T11:47:00.000Z',
  },
];

function mulberry32(seed) {
  let state = seed >>> 0;
  return function rand() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, seed) {
  const rand = mulberry32(seed);
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function codeForSlot(slot) {
  let x = Math.imul(slot, 0x45d9f3b) ^ 0x27bb2ee6;
  let out = '';
  for (let i = 0; i < 6; i += 1) {
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    out += CODE_ALPHABET[(x >>> 0) % CODE_ALPHABET.length];
  }
  return out;
}

function discountLabel(percent) {
  return `خصم ${percent}%`;
}

function prizeLabel(percent, gift) {
  const base = discountLabel(percent);
  return gift ? `${base} + ${gift}` : base;
}

const REMOVED_PLAYS = [{
  customerName: 'محمد الضبع',
  phone: '01019462748',
  discountPercent: 10,
  gift: 'Bin',
  revealedAt: '2026-12-03T14:36:33.934Z',
}];

function removedPlay(phone) { return REMOVED_PLAYS.find((play) => play.phone === phone) || null; }
function removedResult() { return { httpStatus: 400, ok: false, status: 'removed', error: 'الخصم ده اتلغى' }; }
function removedReport() {
  return REMOVED_PLAYS.map((play) => ({
    customerName: play.customerName,
    phone: play.phone,
    discountPercent: play.discountPercent,
    discountLabel: discountLabel(play.discountPercent),
    gift: play.gift || null,
    revealed: true,
    voided: true,
    revealedAt: play.revealedAt,
  }));
}

function slotsFrom(start, end) {
  const slots = [];
  for (let slot = start; slot <= end; slot += 1) slots.push(slot);
  return slots;
}

function takeSpaced(count, minGap, blocked) {
  const ordered = shuffle(slotsFrom(HIGH_FROM_SLOT, DECK_SIZE), SHUFFLE_SEED);
  const placed = [];
  for (const slot of ordered) {
    if (blocked.some((other) => Math.abs(other - slot) < minGap)) continue;
    if (placed.some((other) => Math.abs(other - slot) < minGap)) continue;
    placed.push(slot);
    if (placed.length === count) return placed;
  }
  throw new Error('A high scratch card could not be placed');
}

function buildDeckDocuments() {
  const grouped = { 10: [], 15: [], 20: [], 25: [] };
  for (const prize of PRIZE_PLAN) {
    for (let i = 0; i < prize.count; i += 1) {
      grouped[prize.discountPercent].push({
        discountPercent: prize.discountPercent,
        gift: prize.gift,
      });
    }
  }

  const tens = shuffle(grouped[10], SHUFFLE_SEED);
  const opening = tens.slice(0, OPENING_TEN_ONLY);
  const leftoverTens = tens.slice(OPENING_TEN_ONLY);
  const slots25 = takeSpaced(grouped[25].length, 8, []);
  const slots20 = takeSpaced(grouped[20].length, 4, slots25);
  const twentyFives = shuffle(grouped[25], SHUFFLE_SEED);
  const twenties = shuffle(grouped[20], SHUFFLE_SEED);
  const bySlot = new Map();
  slots25.forEach((slot, index) => bySlot.set(slot, twentyFives[index]));
  slots20.forEach((slot, index) => bySlot.set(slot, twenties[index]));

  const filler = shuffle([...leftoverTens, ...grouped[15]], SHUFFLE_SEED);
  let fillerIndex = 0;
  const prizes = [];
  for (let slot = 1; slot <= DECK_SIZE; slot += 1) {
    if (slot <= OPENING_TEN_ONLY) {
      prizes.push(opening[slot - 1]);
      continue;
    }
    if (bySlot.has(slot)) {
      prizes.push(bySlot.get(slot));
      continue;
    }
    prizes.push(filler[fillerIndex]);
    fillerIndex += 1;
  }
  if (fillerIndex !== filler.length || prizes.length !== DECK_SIZE || prizes.some((prize) => !prize)) {
    throw new Error('Scratch deck is not full');
  }

  return applyRecordedPlays(prizes.map((prize, index) => {
    const slot = index + 1;
    return {
      slot,
      discountPercent: prize.discountPercent,
      gift: prize.gift,
      code: codeForSlot(slot),
      phone: null,
      customerName: null,
      deckEpoch: DECK_EPOCH,
      assignedAt: null,
      revealedAt: null,
      scratchPercent: 0,
      spent: false,
    };
  }));
}

function applyRecordedPlays(docs) {
  const bins = docs
    .filter((doc) => doc.discountPercent === 10 && doc.gift === 'Bin')
    .sort((left, right) => right.slot - left.slot);
  if (!bins.length) throw new Error('Missing a 10% bin card');
  bins[0].phone = BIN_WIN.phone;
  bins[0].customerName = BIN_WIN.customerName;
  bins[0].assignedAt = BIN_WIN.revealedAt;
  bins[0].revealedAt = BIN_WIN.revealedAt;
  bins[0].scratchPercent = 100;
  bins[0].spent = false;
  if (bins.length < 2) throw new Error('Missing the second 10% bin card');
  bins[1].spent = true;

  const highCards = docs
    .filter((doc) => doc.discountPercent === 25 && !doc.gift)
    .sort((left, right) => left.slot - right.slot);
  if (highCards.length < CLAIMED_WINS.length) throw new Error('Not enough 25% cards for the recorded wins');
  CLAIMED_WINS.forEach((win, index) => {
    const card = highCards[index];
    card.phone = win.phone;
    card.customerName = win.customerName;
    card.assignedAt = win.revealedAt;
    card.revealedAt = win.revealedAt;
    card.scratchPercent = 100;
    card.spent = false;
  });
  for (let index = CLAIMED_WINS.length; index < highCards.length; index += 1) {
    highCards[index].spent = true;
  }
  return docs;
}

function normalizeEgyptianMobile(input) {
  if (input == null) return null;
  const western = String(input)
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)));
  let digits = western.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('0020')) digits = digits.slice(4);
  else if (digits.startsWith('20') && (digits.length === 12 || digits.length === 13)) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith('1')) digits = `0${digits}`;
  if (!/^01[0125]\d{8}$/.test(digits)) return null;
  return digits;
}

function normalizeCustomerName(input) {
  if (input == null) return null;
  const name = String(input).replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 40) return null;
  if (!/^[\p{L}][\p{L}\s.'’-]*$/u.test(name)) return null;
  return name;
}

function invalidName() {
  return {
    httpStatus: 400,
    ok: false,
    status: 'invalid_name',
    error: 'اكتب اسمك',
  };
}

function validityWindow(revealedAt) {
  const start = new Date(revealedAt);
  const end = new Date(start.getTime() + 48 * 60 * 60 * 1000);
  return {
    validFrom: start.toISOString(),
    validUntil: end.toISOString(),
  };
}

function toPublic(card) {
  if (!card.revealedAt) {
    return {
      ok: true,
      status: 'ready',
      revealed: false,
      phone: card.phone,
      customerName: card.customerName || null,
    };
  }
  return {
    ok: true,
    status: 'revealed',
    revealed: true,
    phone: card.phone,
    customerName: card.customerName || null,
    discountPercent: card.discountPercent,
    discountLabel: discountLabel(card.discountPercent),
    gift: card.gift || null,
    code: card.code,
    priority: PRIORITY_TEXT,
    ...validityWindow(card.revealedAt),
  };
}

function finishedResult() {
  return {
    ok: true,
    status: 'finished',
    message: 'انتهى العرض. كل الكروت اتوزعت.',
  };
}

function isDuplicateKey(err) {
  if (!err) return false;
  if (err.code === 11000) return true;
  const writeErrors = err.writeErrors || [];
  return writeErrors.length > 0 && writeErrors.every((item) => item.code === 11000 || item.err?.code === 11000);
}

let deckPromise = null;

async function seedDeck() {
  await ScratchCard.init();
  const ready = await ScratchCard.countDocuments({ deckEpoch: DECK_EPOCH });
  if (ready >= DECK_SIZE) return;
  await ScratchCard.deleteMany({});
  const docs = buildDeckDocuments();
  try {
    await ScratchCard.insertMany(docs, { ordered: false });
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
  }
  const after = await ScratchCard.countDocuments();
  if (after < DECK_SIZE) {
    const error = new Error('Scratch deck could not be created');
    error.statusCode = 500;
    throw error;
  }
}

function ensureScratchDeck() {
  if (!deckPromise) {
    deckPromise = seedDeck().catch((err) => {
      deckPromise = null;
      throw err;
    });
  }
  return deckPromise;
}

async function rememberName(card, name) {
  if (!card || card.customerName) return card;
  card.customerName = name;
  await card.save();
  return card;
}

async function playScratch(rawPhone, rawName) {
  const phone = normalizeEgyptianMobile(rawPhone);
  if (!phone) {
    return {
      httpStatus: 400,
      ok: false,
      status: 'invalid_phone',
      error: 'أدخل رقم موبايل مصري صحيح',
    };
  }
  const name = normalizeCustomerName(rawName);
  if (!name) return invalidName();
  if (removedPlay(phone)) return removedResult();

  await ensureScratchDeck();
  const existing = await ScratchCard.findOne({ phone });
  if (existing) return toPublic(await rememberName(existing, name));

  try {
    const card = await ScratchCard.findOneAndUpdate(
      { phone: null, spent: { $ne: true } },
      { $set: { phone, customerName: name, assignedAt: new Date() } },
      { sort: { slot: 1 }, returnDocument: 'after' }
    );
    if (!card) return finishedResult();
    return toPublic(card);
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    const again = await ScratchCard.findOne({ phone });
    if (again) return toPublic(await rememberName(again, name));
    throw err;
  }
}

async function revealScratch(rawPhone, scratchPercent) {
  const phone = normalizeEgyptianMobile(rawPhone);
  if (!phone) {
    return {
      httpStatus: 400,
      ok: false,
      status: 'invalid_phone',
      error: 'أدخل رقم موبايل مصري صحيح',
    };
  }
  if (removedPlay(phone)) return removedResult();

  await ensureScratchDeck();
  const card = await ScratchCard.findOne({ phone });
  if (!card) {
    return {
      httpStatus: 404,
      ok: false,
      status: 'not_found',
      revealed: false,
      error: 'الكارت ده مش متسجل. ابدأ اللعب الأول.',
    };
  }
  if (card.revealedAt) return toPublic(card);

  const pct = Number(scratchPercent);
  if (!Number.isFinite(pct) || pct < REVEAL_THRESHOLD) {
    return {
      httpStatus: 400,
      ok: false,
      status: 'keep_scratching',
      revealed: false,
      error: 'اكشط حوالي نص الكارت عشان الجائزة تظهر',
    };
  }

  card.revealedAt = new Date();
  card.scratchPercent = Math.min(100, Math.round(pct * 10) / 10);
  await card.save();
  return toPublic(card);
}

function deckSummary(cards) {
  const list = Array.isArray(cards) ? cards : [];
  const taken = (card) => Boolean(card.phone) || card.spent === true;
  const assigned = list.filter(taken).length;
  const revealed = list.filter((card) => card.revealedAt).length;
  const byDiscount = [10, 15, 20, 25].map((discountPercent) => {
    const group = list.filter((card) => card.discountPercent === discountPercent);
    const used = group.filter(taken).length;
    return {
      discountPercent,
      discountLabel: discountLabel(discountPercent),
      total: group.length,
      used,
      remaining: group.length - used,
    };
  });
  const byPrize = PRIZE_PLAN.map((prize) => {
    const group = list.filter(
      (card) => card.discountPercent === prize.discountPercent && (card.gift || null) === (prize.gift || null)
    );
    const used = group.filter(taken).length;
    return {
      discountPercent: prize.discountPercent,
      gift: prize.gift || null,
      label: prizeLabel(prize.discountPercent, prize.gift),
      total: group.length,
      used,
      remaining: group.length - used,
    };
  });
  return {
    ok: true,
    total: list.length,
    assigned,
    used: assigned,
    revealed,
    remaining: list.length - assigned,
    byDiscount,
    byPrize,
  };
}

async function listScratchCards() {
  await ensureScratchDeck();
  const cards = await ScratchCard.find().sort({ slot: 1 }).lean();
  return {
    ...deckSummary(cards),
    removed: removedReport(),
    cards: cards.map((card) => ({
      slot: card.slot,
      customerName: card.customerName || null,
      phone: card.phone || null,
      discountPercent: card.discountPercent,
      discountLabel: discountLabel(card.discountPercent),
      gift: card.gift || null,
      code: card.code,
      revealed: Boolean(card.revealedAt),
      assignedAt: card.assignedAt || null,
      revealedAt: card.revealedAt || null,
      scratchPercent: card.scratchPercent || 0,
    })),
  };
}

module.exports = {
  PRIZE_PLAN,
  DECK_SIZE,
  DECK_EPOCH,
  REVEAL_THRESHOLD,
  PRIORITY_TEXT,
  REMOVED_PLAYS,
  buildDeckDocuments,
  normalizeEgyptianMobile,
  normalizeCustomerName,
  deckSummary,
  validityWindow,
  removedPlay,
  removedResult,
  removedReport,
  ensureScratchDeck,
  playScratch,
  revealScratch,
  listScratchCards,
};
