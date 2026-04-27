const mongoose = require('mongoose');

const companySchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true, index: true },
    slug: { type: String, required: true, trim: true, unique: true, index: true },
    emailDomain: { type: String, trim: true, lowercase: true }, // optional
    status: { type: String, enum: ['Active', 'Suspended'], default: 'Active', index: true },
    plan: { type: String, enum: ['Free', 'Pro', 'Enterprise'], default: 'Free', index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Company', companySchema);

