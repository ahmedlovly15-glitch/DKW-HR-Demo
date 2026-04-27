const mongoose = require('mongoose');

const biometricDeviceSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    name: { type: String, required: true, trim: true },
    ip: { type: String, required: true, trim: true },
    port: { type: Number, default: 4370 },
    commKey: { type: Number, default: 0 },
    timeoutMs: { type: Number, default: 8000 },
    status: { type: String, enum: ['Active', 'Disabled'], default: 'Active', index: true },
    lastSyncAt: { type: Date },
    lastError: { type: String, trim: true },
  },
  { timestamps: true }
);

biometricDeviceSchema.index({ company: 1, ip: 1, port: 1 }, { unique: true });

module.exports = mongoose.model('BiometricDevice', biometricDeviceSchema);

