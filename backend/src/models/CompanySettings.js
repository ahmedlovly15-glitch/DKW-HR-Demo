const mongoose = require('mongoose');

const companySettingsSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true, index: true },
    attendance: {
      workStartHour: { type: Number, default: 9, min: 0, max: 23 },
      workStartMinute: { type: Number, default: 0, min: 0, max: 59 },
      graceMinutes: { type: Number, default: 15, min: 0, max: 180 },
      expectedMinutesPerDay: { type: Number, default: 8 * 60, min: 0, max: 24 * 60 },
      // Payroll calculation knobs (used by payroll/generate and month close snapshots)
      payrollWorkingDaysPerMonth: { type: Number, default: 22, min: 1, max: 31 },
      payrollRateBasis: {
        type: String,
        enum: ['scheduled', 'punchDays', 'workedMinutes'],
        default: 'scheduled',
      },
      payrollOvertimeMultiplier: { type: Number, default: 1.5, min: 0, max: 10 },
      payrollLateMultiplier: { type: Number, default: 1, min: 0, max: 10 },
      payrollEarlyLeaveMultiplier: { type: Number, default: 1, min: 0, max: 10 },
      shifts: {
        type: [
          {
            name: { type: String, required: true, trim: true },
            startHour: { type: Number, default: 9, min: 0, max: 23 },
            startMinute: { type: Number, default: 0, min: 0, max: 59 },
            graceMinutes: { type: Number, default: 15, min: 0, max: 180 },
            expectedMinutes: { type: Number, default: 8 * 60, min: 0, max: 24 * 60 },
          },
        ],
        default: [],
      },
    },
    leave: {
      customTypes: {
        type: [
          {
            code: { type: String, required: true, trim: true, lowercase: true },
            label: { type: String, required: true, trim: true },
          },
        ],
        default: [],
      },
    },
    advances: {
      /** 0 = no limit */
      maxAmountPerRequest: { type: Number, default: 0, min: 0 },
      /** Max concurrent active advances (Pending + Approved) per employee; 0 = no limit */
      maxActivePerEmployee: { type: Number, default: 0, min: 0 },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('CompanySettings', companySettingsSchema);

