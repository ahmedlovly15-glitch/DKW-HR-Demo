const mongoose = require('mongoose');

const attendanceLogSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    device: { type: mongoose.Schema.Types.ObjectId, ref: 'BiometricDevice', required: true, index: true },
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', index: true },
    deviceUserId: { type: String, required: true, trim: true, index: true },
    timestamp: { type: Date, required: true, index: true },
    type: { type: String, enum: ['in', 'out', 'unknown'], default: 'unknown', index: true },
    raw: { type: Object, default: {} },
  },
  { timestamps: true }
);

attendanceLogSchema.index({ company: 1, device: 1, deviceUserId: 1, timestamp: 1, type: 1 }, { unique: true });

module.exports = mongoose.model('AttendanceLog', attendanceLogSchema);

