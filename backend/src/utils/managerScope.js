const Employee = require('../models/Employee');
const Branch = require('../models/Branch');

/**
 * Branch ids where this employee is assigned as branch manager.
 */
async function managedBranchIds(companyId, managerEmployeeId) {
  if (!managerEmployeeId) return [];
  return Branch.find({ company: companyId, manager: managerEmployeeId }).distinct('_id');
}

/**
 * Employees visible to a Manager: direct reports OR anyone in a branch they manage.
 */
async function managerScopedEmployeeIds(companyId, managerEmployeeId) {
  const branchIds = await managedBranchIds(companyId, managerEmployeeId);
  const orConds = [{ manager: managerEmployeeId }];
  if (branchIds.length) orConds.push({ branch: { $in: branchIds } });
  const rows = await Employee.find({ company: companyId, $or: orConds }).select('_id').lean();
  return rows.map((r) => r._id);
}

/**
 * Resolve target employee if Manager may act on them (direct report or branch-managed).
 */
async function resolveManagerScopedEmployee(companyId, managerEmployeeId, employeeId) {
  if (!employeeId) return null;
  const emp = await Employee.findOne({ _id: employeeId, company: companyId });
  if (!emp) return null;
  if (emp.manager && String(emp.manager) === String(managerEmployeeId)) return emp;
  if (!emp.branch) return null;
  const ok = await Branch.exists({ _id: emp.branch, company: companyId, manager: managerEmployeeId });
  return ok ? emp : null;
}

module.exports = {
  managedBranchIds,
  managerScopedEmployeeIds,
  resolveManagerScopedEmployee,
};
