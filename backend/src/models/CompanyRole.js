const mongoose = require('mongoose');

const companyRoleSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    name: { type: String, required: true, trim: true },
    permissions: { type: [String], default: [] },
  },
  { timestamps: true }
);

companyRoleSchema.index({ company: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('CompanyRole', companyRoleSchema);

