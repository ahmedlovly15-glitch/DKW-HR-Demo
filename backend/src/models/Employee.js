const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    employeeCode: { type: String, trim: true, index: true },
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, trim: true },
    biometricUserId: { type: String, trim: true, index: true }, // device user id (e.g., ZKTeco PIN/UID)
    position: { type: String, trim: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: 'Department' },
    manager: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee' },
    shiftId: { type: String, trim: true }, // CompanySettings.attendance.shifts[].name (simple link)
    hireDate: { type: Date },
    dateOfBirth: { type: Date },
    /** HR adjustment (+/-) applied after Law 12/2003 annual entitlement (21/30). */
    annualLeaveAdjustmentDays: { type: Number, default: 0 },
    /** HR manual credits (extra days on top of law / caps). */
    leaveHrCredits: {
      annualExtraDays: { type: Number, default: 0 },
      casualExtraDays: { type: Number, default: 0 },
      sickEntitledDays: { type: Number, default: undefined },
    },
    salary: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['Active', 'Inactive'], default: 'Active', index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    documents: {
      cv: { type: String },
      id: { type: String },
    },
    /** HR-uploaded files (paths under UPLOAD_DIR/employee-docs). */
    fileAttachments: [
      {
        label: { type: String, trim: true, default: '' },
        storedName: { type: String, required: true },
        originalName: { type: String, trim: true },
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

employeeSchema.index({ company: 1, email: 1 }, { unique: true });
employeeSchema.index({ company: 1, biometricUserId: 1 }, { unique: true, sparse: true });
employeeSchema.index({ company: 1, employeeCode: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model('Employee', employeeSchema);

