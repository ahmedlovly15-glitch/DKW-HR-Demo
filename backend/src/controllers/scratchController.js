const mongoose = require('mongoose');
const mongoStore = require('../services/scratchDeck');
const fileStore = require('../services/scratchFileStore');

function activeStore() {
  // The saved Atlas host no longer exists. Keep the cards on disk until it does.
  if (mongoose.connection.readyState === 1) return mongoStore;
  return fileStore;
}

function send(res, result) {
  res.setHeader('Cache-Control', 'no-store');
  const status = result.httpStatus || 200;
  const body = { ...result };
  delete body.httpStatus;
  res.status(status).json(body);
}

async function play(req, res, next) {
  try {
    send(res, await activeStore().playScratch(req.body?.phone, req.body?.name));
  } catch (err) {
    next(err);
  }
}

async function reveal(req, res, next) {
  try {
    send(res, await activeStore().revealScratch(req.body?.phone, req.body?.scratchPercent));
  } catch (err) {
    next(err);
  }
}

async function listCards(req, res, next) {
  try {
    send(res, await activeStore().listScratchCards());
  } catch (err) {
    next(err);
  }
}

async function desk(req, res, next) {
  try {
    const summary = await activeStore().listScratchCards();
    const players = (summary.cards || [])
      .filter((card) => card.phone)
      .map((card) => ({
        slot: card.slot,
        customerName: card.customerName || null,
        phone: card.phone,
        discountPercent: card.discountPercent,
        discountLabel: card.discountLabel,
        gift: card.gift || null,
        revealed: Boolean(card.revealed),
        assignedAt: card.assignedAt || null,
        revealedAt: card.revealedAt || null,
      }));
    for (const play of summary.removed || []) {
      players.push({
        customerName: play.customerName || null,
        phone: play.phone,
        discountPercent: play.discountPercent,
        discountLabel: play.discountLabel,
        gift: play.gift || null,
        revealed: true,
        voided: true,
        revealedAt: play.revealedAt || null,
      });
    }
    send(res, {
      ok: true,
      total: summary.total,
      used: summary.used,
      revealed: summary.revealed,
      remaining: summary.remaining,
      byDiscount: summary.byDiscount,
      byPrize: summary.byPrize,
      players,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { play, reveal, listCards, desk };
