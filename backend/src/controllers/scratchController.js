const mongoose = require('mongoose');
const { playScratch, revealScratch, listScratchCards } = require('../services/scratchDeck');

function databaseUnavailable(res) {
  if (mongoose.connection.readyState === 1) return false;
  res.setHeader('Cache-Control', 'no-store');
  res.status(503).json({
    ok: false,
    status: 'unavailable',
    error: 'الخدمة لسه بتوصل بقاعدة البيانات. استنى لحظة وحاول تاني.',
  });
  return true;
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
    if (databaseUnavailable(res)) return;
    send(res, await playScratch(req.body?.phone));
  } catch (err) {
    next(err);
  }
}

async function reveal(req, res, next) {
  try {
    if (databaseUnavailable(res)) return;
    send(res, await revealScratch(req.body?.phone, req.body?.scratchPercent));
  } catch (err) {
    next(err);
  }
}

async function listCards(req, res, next) {
  try {
    send(res, await listScratchCards());
  } catch (err) {
    next(err);
  }
}

module.exports = { play, reveal, listCards };
