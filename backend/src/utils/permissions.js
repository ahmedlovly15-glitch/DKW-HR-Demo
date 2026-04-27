const PERMISSIONS = {
  // Company / settings
  company_manage: 'company.manage',
  roles_manage: 'roles.manage',
  audit_read: 'audit.read',

  // HR core
  employees_read: 'employees.read',
  employees_write: 'employees.write',
  departments_read: 'departments.read',
  departments_write: 'departments.write',

  // Attendance
  attendance_read: 'attendance.read',
  attendance_write: 'attendance.write',
  attendance_reports: 'attendance.reports',

  // Biometric
  biometric_devices_manage: 'biometric.devices.manage',
  biometric_logs_read: 'biometric.logs.read',
  biometric_sync: 'biometric.sync',
  biometric_map: 'biometric.map',

  // Leave
  leaves_read: 'leaves.read',
  leaves_write: 'leaves.write',
  leaves_approve: 'leaves.approve',

  // Payroll
  payroll_read: 'payroll.read',
  payroll_generate: 'payroll.generate',
  payroll_approve: 'payroll.approve',
  payroll_lock: 'payroll.lock',
  payroll_export: 'payroll.export',

  // Advances / Loans
  advances_read: 'advances.read',
  advances_write: 'advances.write',
  advances_approve: 'advances.approve',
};

const ALL_PERMISSIONS = Object.values(PERMISSIONS);

function defaultRolePermissions() {
  return {
    SuperAdmin: [PERMISSIONS.company_manage],
    Admin: [
      PERMISSIONS.company_manage,
      PERMISSIONS.roles_manage,
      PERMISSIONS.audit_read,
      PERMISSIONS.employees_read,
      PERMISSIONS.employees_write,
      PERMISSIONS.departments_read,
      PERMISSIONS.departments_write,
      PERMISSIONS.attendance_read,
      PERMISSIONS.attendance_write,
      PERMISSIONS.attendance_reports,
      PERMISSIONS.biometric_devices_manage,
      PERMISSIONS.biometric_logs_read,
      PERMISSIONS.biometric_sync,
      PERMISSIONS.biometric_map,
      PERMISSIONS.leaves_read,
      PERMISSIONS.leaves_write,
      PERMISSIONS.leaves_approve,
      PERMISSIONS.payroll_read,
      PERMISSIONS.payroll_generate,
      PERMISSIONS.payroll_approve,
      PERMISSIONS.payroll_lock,
      PERMISSIONS.payroll_export,
      PERMISSIONS.advances_read,
      PERMISSIONS.advances_write,
      PERMISSIONS.advances_approve,
    ],
    HR: [
      PERMISSIONS.company_manage,
      PERMISSIONS.audit_read,
      PERMISSIONS.employees_read,
      PERMISSIONS.employees_write,
      PERMISSIONS.departments_read,
      PERMISSIONS.departments_write,
      PERMISSIONS.attendance_read,
      PERMISSIONS.attendance_write,
      PERMISSIONS.attendance_reports,
      PERMISSIONS.biometric_devices_manage,
      PERMISSIONS.biometric_logs_read,
      PERMISSIONS.biometric_sync,
      PERMISSIONS.biometric_map,
      PERMISSIONS.leaves_read,
      PERMISSIONS.leaves_write,
      PERMISSIONS.leaves_approve,
      PERMISSIONS.payroll_read,
      PERMISSIONS.payroll_generate,
      PERMISSIONS.payroll_approve,
      PERMISSIONS.payroll_export,
      PERMISSIONS.advances_read,
      PERMISSIONS.advances_write,
      PERMISSIONS.advances_approve,
    ],
    Manager: [
      PERMISSIONS.employees_read,
      PERMISSIONS.leaves_read,
      PERMISSIONS.leaves_approve,
      PERMISSIONS.advances_read,
    ],
    Employee: [
      PERMISSIONS.leaves_read,
      PERMISSIONS.leaves_write,
      PERMISSIONS.payroll_read,
      PERMISSIONS.biometric_logs_read,
      PERMISSIONS.advances_read,
      PERMISSIONS.advances_write,
    ],
  };
}

module.exports = { PERMISSIONS, ALL_PERMISSIONS, defaultRolePermissions };

