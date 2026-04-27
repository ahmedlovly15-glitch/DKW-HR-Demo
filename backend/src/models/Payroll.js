const mongoose = require('mongoose');

const payrollSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    month: { type: String, required: true, index: true }, // YYYY-MM
    baseSalary: { type: Number, required: true, min: 0 },
    deductions: { type: Number, default: 0, min: 0 },
    bonuses: { type: Number, default: 0, min: 0 },
    netSalary: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['Draft', 'Approved', 'Locked'], default: 'Draft', index: true },
    attendanceSummary: {
      month: { type: String }, // YYYY-MM
      workedMinutes: { type: Number, default: 0 },
      overtimeMinutes: { type: Number, default: 0 },
      lateMinutes: { type: Number, default: 0 },
      earlyLeaveMinutes: { type: Number, default: 0 },
      presentDays: { type: Number, default: 0 },
      lateDays: { type: Number, default: 0 },
      absentDays: { type: Number, default: 0 },
      incompleteDays: { type: Number, default: 0 },
      computedAt: { type: Date },
    },
    components: [
      {
        kind: { type: String, enum: ['Earning', 'Deduction'], required: true },
        name: { type: String, required: true, trim: true },
        amount: { type: Number, required: true },
        type: { type: String, trim: true }, // optional machine id
      },
    ],
    notes: { type: String, trim: true },
    pdfPath: { type: String },
    generatedAt: { type: Date, default: Date.now },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    lockedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    lockedAt: { type: Date },
  },
  { timestamps: true }
);

payrollSchema.index({ company: 1, employee: 1, month: 1 }, { unique: true });

module.exports = mongoose.model('Payroll', payrollSchema);

