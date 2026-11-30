const ScratchCard = require('../models/ScratchCard');

/** Fixed promo deck. Counts are part of the offer and must stay at 100. */
const PRIZE_PLAN = [
  { count: 25, discountPercent: 10, gift: null },
  { count: 15, discountPercent: 10, gift: 'Note Book' },
  { count: 10, discountPercent: 10, gift: 'Bin' },
  { count: 10, discountPercent: 10, gift: 'ميدالية' },
  { count: 15, discountPercent: 15, gift: null },
  { count: 5, discountPercent: 15, gift: 'Note Book' },
  { count: 5, discountPercent: 15, gift: 'Bin' },
  { count: 5, discountPercent: 15, gift: 'ميدالية' },
  { count: 5, discountPercent: 20, gift: null },
  { count: 5, discountPercent: 25, gift: null },
];

const DECK_SIZE = PRIZE_PLAN.reduce((sum, prize) => sum + prize.count, 0);
const REVEAL_THRESHOLD = 50;
const PRIORITY_TEXT = 'وليك الأولوية';
const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const SHUFFLE_SEED = 0xd6a11e;

if (DECK_SIZE !== 100) {
  throw new Error(`Scratch deck must contain 100 cards, got ${DECK_SIZE}`);
}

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

function buildDeckDocuments() {
  const prizes = [];
  for (const prize of PRIZE_PLAN) {
    for (let i = 0; i < prize.count; i += 1) {
      prizes.push({ discountPercent: prize.discountPercent, gift: prize.gift });
    }
  }
  const shuffled = shuffle(prizes, SHUFFLE_SEED);
  return shuffled.map((prize, index) => {
    const slot = index + 1;
    return {
      slot,
      discountPercent: prize.discountPercent,
      gift: prize.gift,
      code: codeForSlot(slot),
      phone: null,
      assignedAt: null,
      revealedAt: null,
      scratchPercent: 0,
    };
  });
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

function validityWindow(revealedAt) {
  const start = new Date(revealedAt);
  const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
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
    };
  }
  return {
    ok: true,
    status: 'revealed',
    revealed: true,
    phone: card.phone,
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
  const count = await ScratchCard.countDocuments();
  if (count >= DECK_SIZE) return;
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

async function playScratch(rawPhone) {
  const phone = normalizeEgyptianMobile(rawPhone);
  if (!phone) {
    return {
      httpStatus: 400,
      ok: false,
      status: 'invalid_phone',
      error: 'أدخل رقم موبايل مصري صحيح',
    };
  }

  await ensureScratchDeck();
  const existing = await ScratchCard.findOne({ phone });
  if (existing) return toPublic(existing);

  try {
    const card = await ScratchCard.findOneAndUpdate(
      { phone: null },
      { $set: { phone, assignedAt: new Date() } },
      { sort: { slot: 1 }, returnDocument: 'after' }
    );
    if (!card) return finishedResult();
    return toPublic(card);
  } catch (err) {
    if (!isDuplicateKey(err)) throw err;
    const again = await ScratchCard.findOne({ phone });
    if (again) return toPublic(again);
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

async function listScratchCards() {
  await ensureScratchDeck();
  const cards = await ScratchCard.find().sort({ slot: 1 }).lean();
  const assigned = cards.filter((card) => card.phone).length;
  const revealed = cards.filter((card) => card.revealedAt).length;
  return {
    ok: true,
    total: cards.length,
    assigned,
    revealed,
    remaining: cards.length - assigned,
    cards: cards.map((card) => ({
      slot: card.slot,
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
  REVEAL_THRESHOLD,
  PRIORITY_TEXT,
  buildDeckDocuments,
  normalizeEgyptianMobile,
  validityWindow,
  ensureScratchDeck,
  playScratch,
  revealScratch,
  listScratchCards,
};
