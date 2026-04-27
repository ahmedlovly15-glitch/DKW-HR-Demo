const express = require('express');

const { seedData } = require('../utils/seedData');

const router = express.Router();

function requireDevSecret(req, res, next) {
  const secret = process.env.DEV_SEED_SECRET;
  if (!secret) {
    res.status(400);
    return next(new Error('DEV_SEED_SECRET is not set'));
  }
  if (req.headers['x-dev-secret'] !== secret) {
    res.status(401);
    return next(new Error('Unauthorized'));
  }
  next();
}

router.post('/seed', requireDevSecret, async (req, res, next) => {
  try {
    const summary = await seedData();
    res.json({ ok: true, summary });
  } catch (e) {
    next(e);
  }
});

module.exports = router;

