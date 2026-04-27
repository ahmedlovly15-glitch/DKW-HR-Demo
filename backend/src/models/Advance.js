const mongoose = require('mongoose');

const installmentSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, index: true }, // YYYY-MM
    amount: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['Scheduled', 'Deducted'], default: 'Scheduled', index: true },
    deductedAt: { type: Date },
    payroll: { type: mongoose.Schema.Types.ObjectId, ref: 'Payroll' },
  },
  { timestamps: false }
);

const advanceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, trim: true },
    status: { type: String, enum: ['Pending', 'Approved', 'Rejected'], default: 'Pending', index: true },
    decisionBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decisionAt: { type: Date },
    decisionNote: { type: String, trim: true },
    installments: { type: [installmentSchema], default: [] },
  },
  { timestamps: true }
);

advanceSchema.index({ company: 1, employee: 1, createdAt: -1 });

module.exports = mongoose.model('Advance', advanceSchema);

