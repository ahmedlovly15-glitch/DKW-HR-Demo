const mongoose = require('mongoose');

const rolePermissionsSchema = new mongoose.Schema(
  {
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true, index: true },
    roles: { type: Object, default: {} }, // { Admin: ['perm.a', ...], HR: [...] ... }
  },
  { timestamps: true }
);

module.exports = mongoose.model('RolePermissions', rolePermissionsSchema);

