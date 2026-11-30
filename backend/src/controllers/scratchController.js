const { playScratch, revealScratch, listScratchCards } = require('../services/scratchDeck');

function send(res, result) {
  res.setHeader('Cache-Control', 'no-store');
  const status = result.httpStatus || 200;
  const body = { ...result };
  delete body.httpStatus;
  res.status(status).json(body);
}

async function play(req, res, next) {
  try {
    send(res, await playScratch(req.body?.phone));
  } catch (err) {
    next(err);
  }
}

async function reveal(req, res, next) {
  try {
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
