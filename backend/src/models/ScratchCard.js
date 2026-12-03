const mongoose = require('mongoose');

const scratchCardSchema = new mongoose.Schema(
  {
    slot: { type: Number, required: true, unique: true, min: 1, max: 102 },
    discountPercent: { type: Number, required: true, enum: [10, 15, 20, 25] },
    gift: { type: String, default: null },
    code: { type: String, required: true, unique: true },
    phone: { type: String, default: null },
    customerName: { type: String, default: null },
    deckEpoch: { type: Number, default: 5 },
    spent: { type: Boolean, default: false },
    assignedAt: { type: Date, default: null },
    revealedAt: { type: Date, default: null },
    scratchPercent: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// One card per phone. Unassigned cards store null and are excluded.
scratchCardSchema.index(
  { phone: 1 },
  { unique: true, partialFilterExpression: { phone: { $type: 'string' } } }
);

module.exports = mongoose.model('ScratchCard', scratchCardSchema);
