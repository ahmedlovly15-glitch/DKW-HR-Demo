const fs = require('fs');
const path = require('path');
const {
  buildDeckDocuments,
  normalizeEgyptianMobile,
  normalizeCustomerName,
  deckSummary,
  DECK_SIZE,
  DECK_EPOCH,
  PRIORITY_TEXT,
  REVEAL_THRESHOLD,
  validityWindow,
  removedPlay,
  removedResult,
  removedReport,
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

function invalidPhone() {
  return {
    httpStatus: 400,
    ok: false,
    status: 'invalid_phone',
    error: 'أدخل رقم موبايل مصري صحيح',
  };
}

function invalidName() {
  return {
    httpStatus: 400,
    ok: false,
    status: 'invalid_name',
    error: 'اكتب اسمك',
  };
}

async function loadDeck() {
  const file = statePath();
  try {
    const raw = await fs.promises.readFile(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      !Array.isArray(parsed) &&
      parsed.epoch === DECK_EPOCH &&
      Array.isArray(parsed.cards) &&
      parsed.cards.length === DECK_SIZE
    ) {
      return parsed.cards;
    }
    const cards = buildDeckDocuments();
    await saveDeck(cards);
    return cards;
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
  await fs.promises.writeFile(tmp, JSON.stringify({ epoch: DECK_EPOCH, cards }));
  await fs.promises.rename(tmp, file);
}

async function playScratch(rawPhone, rawName) {
  return enqueue(async () => {
    const phone = normalizeEgyptianMobile(rawPhone);
    if (!phone) return invalidPhone();
    const name = normalizeCustomerName(rawName);
    if (!name) return invalidName();
    if (removedPlay(phone)) return removedResult();

    const cards = await loadDeck();
    const existing = cards.find((card) => card.phone === phone);
    if (existing) {
      if (!existing.customerName) {
        existing.customerName = name;
        await saveDeck(cards);
      }
      return toPublic(existing);
    }

    const next = cards
      .filter((card) => !card.phone && !card.spent)
      .sort((left, right) => left.slot - right.slot)[0];
    if (!next) {
      return {
        ok: true,
        status: 'finished',
        message: 'انتهى العرض. كل الكروت اتوزعت.',
      };
    }

    next.phone = phone;
    next.customerName = name;
    next.assignedAt = new Date().toISOString();
    await saveDeck(cards);
    return toPublic(next);
  });
}

async function revealScratch(rawPhone, scratchPercent) {
  return enqueue(async () => {
    const phone = normalizeEgyptianMobile(rawPhone);
    if (!phone) return invalidPhone();
    if (removedPlay(phone)) return removedResult();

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
  });
}

module.exports = { playScratch, revealScratch, listScratchCards };
