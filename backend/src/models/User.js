const mongoose = require('mongoose');

const ROLES = ['SuperAdmin', 'Admin', 'HR', 'Manager', 'Employee'];

const userSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', index: true }, // null for SuperAdmin
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ROLES, default: 'Employee', index: true },
    roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'CompanyRole', index: true }, // optional company custom role
    employee: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    /** When true, UI must force password change (e.g. after fingerprint import with default PIN). */
    mustChangePassword: { type: Boolean, default: false, index: true },
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: { type: Date },
  },
  { timestamps: true }
);

userSchema.statics.ROLES = ROLES;

// email is unique per company (SuperAdmin uses company=null)
userSchema.index({ company: 1, email: 1 }, { unique: true });

module.exports = mongoose.model('User', userSchema);

