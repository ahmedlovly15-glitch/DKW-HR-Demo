const Employee = require('../models/Employee');
const { resolveManagerScopedEmployee } = require('./managerScope');

async function assertCanViewEmployeeProfile(req, employeeId) {
  if (!employeeId || !req.companyId) return false;
  const idStr = String(employeeId);

  if (req.user.role === 'Admin' || req.user.role === 'HR') {
    return !!(await Employee.exists({ _id: employeeId, company: req.companyId }));
  }
  if (req.user.role === 'Manager') {
    if (!req.user.employee) return false;
    return !!(await resolveManagerScopedEmployee(req.companyId, req.user.employee, employeeId));
  }
  if (req.user.role === 'Employee') {
    return Boolean(req.user.employee && String(req.user.employee) === idStr);
  }
  return false;
}

module.exports = { assertCanViewEmployeeProfile };
