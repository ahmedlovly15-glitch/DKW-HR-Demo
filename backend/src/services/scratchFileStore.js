const fs = require('fs');
const path = require('path');
const {
  buildDeckDocuments,
  normalizeEgyptianMobile,
  DECK_SIZE,
  PRIORITY_TEXT,
  REVEAL_THRESHOLD,
  validityWindow,
} = require('./scratchDeck');

let queue = Promise.resolve();

function statePath() {
  return process.env.SCRATCH_STATE_PATH || path.join(process.cwd(), 'data', 'scratch-state.json');
}

function enqueue(work) {
  const run = queue.then(work, work);
  queue = run.then(
    () => {},
    () => {}
  );
  return run;
}

function discountLabel(percent) {
  return `خصم ${percent}%`;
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

function invalidPhone() {
  return {
    httpStatus: 400,
    ok: false,
    status: 'invalid_phone',
    error: 'أدخل رقم موبايل مصري صحيح',
  };
}

async function loadDeck() {
  const file = statePath();
  try {
    const raw = await fs.promises.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length === DECK_SIZE) return parsed;
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      // eslint-disable-next-line no-console
      console.error('Scratch file deck could not be read', err?.message || err);
    }
  }
  return buildDeckDocuments();
}

async function saveDeck(cards) {
  const file = statePath();
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.promises.writeFile(tmp, JSON.stringify(cards));
  await fs.promises.rename(tmp, file);
}

async function playScratch(rawPhone) {
  return enqueue(async () => {
    const phone = normalizeEgyptianMobile(rawPhone);
    if (!phone) return invalidPhone();

    const cards = await loadDeck();
    const existing = cards.find((card) => card.phone === phone);
    if (existing) return toPublic(existing);

    const next = cards
      .filter((card) => !card.phone)
      .sort((left, right) => left.slot - right.slot)[0];
    if (!next) {
      return {
        ok: true,
        status: 'finished',
        message: 'انتهى العرض. كل الكروت اتوزعت.',
      };
    }

    next.phone = phone;
    next.assignedAt = new Date().toISOString();
    await saveDeck(cards);
    return toPublic(next);
  });
}

async function revealScratch(rawPhone, scratchPercent) {
  return enqueue(async () => {
    const phone = normalizeEgyptianMobile(rawPhone);
    if (!phone) return invalidPhone();

    const cards = await loadDeck();
    const card = cards.find((item) => item.phone === phone);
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

    card.revealedAt = new Date().toISOString();
    card.scratchPercent = Math.min(100, Math.round(pct * 10) / 10);
    await saveDeck(cards);
    return toPublic(card);
  });
}

async function listScratchCards() {
  return enqueue(async () => {
    const cards = (await loadDeck()).slice().sort((left, right) => left.slot - right.slot);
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
  });
}

module.exports = { playScratch, revealScratch, listScratchCards };
