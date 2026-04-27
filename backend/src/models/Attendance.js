const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true, index: true },
    day: { type: String, required: true, index: true }, // YYYY-MM-DD
    checkInAt: { type: Date },
    checkOutAt: { type: Date },
    minutesWorked: { type: Number, default: 0 },
    lateMinutes: { type: Number, default: 0 },
    overtimeMinutes: { type: Number, default: 0 },
    earlyLeaveMinutes: { type: Number, default: 0 },
    status: { type: String, enum: ['Present', 'Late', 'Absent'], default: 'Present', index: true },
  },
  { timestamps: true }
);

attendanceSchema.index({ company: 1, employee: 1, day: 1 }, { unique: true });

module.exports = mongoose.model('Attendance', attendanceSchema);

