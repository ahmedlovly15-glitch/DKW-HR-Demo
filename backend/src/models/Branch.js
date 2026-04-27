const mongoose = require('mongoose');

const branchSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', index: true },
    /** Optional overrides; unset fields fall back to company-wide settings. */
    attendancePolicy: {
      workStartHour: { type: Number, min: 0, max: 23 },
      workStartMinute: { type: Number, min: 0, max: 59 },
      graceMinutes: { type: Number, min: 0, max: 240 },
      expectedMinutesPerDay: { type: Number, min: 0, max: 24 * 60 },
    },
  },
  { timestamps: true }
);

branchSchema.index({ company: 1, name: 1 }, { unique: true });
branchSchema.index({ company: 1, manager: 1 });

module.exports = mongoose.model('Branch', branchSchema);

