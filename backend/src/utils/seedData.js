const bcrypt = require('bcryptjs');

const User = require('../models/User');
const Company = require('../models/Company');
const Employee = require('../models/Employee');
const Department = require('../models/Department');
const RolePermissions = require('../models/RolePermissions');
const { defaultRolePermissions } = require('./permissions');

/** Default PIN password for seeded company accounts (Admin 1000 … Employee 1003). */
const SEED_PIN_PASSWORD = '0000';

async function seedData() {
  await Company.deleteMany({});
  await User.deleteMany({});
  await Employee.deleteMany({});
  await Department.deleteMany({});

  const superPass = await bcrypt.hash('Super123!', 10);
  const pinPass = await bcrypt.hash(SEED_PIN_PASSWORD, 10);

  const superAdmin = await User.create({
    company: null,
    name: 'Platform Owner',
    email: 'super@saas.local',
    passwordHash: superPass,
    role: 'SuperAdmin',
  });

  const company = await Company.create({ name: 'Demo Company', slug: 'demo' });
  await RolePermissions.create({ company: company._id, roles: defaultRolePermissions() });

  const engineering = await Department.create({
    company: company._id,
    name: 'Engineering',
    description: 'Software & IT',
  });
  const hrDept = await Department.create({
    company: company._id,
    name: 'HR',
    description: 'Human Resources',
  });

  // Admin — كود بصمة 1000
  const adminEmployee = await Employee.create({
    company: company._id,
    employeeCode: '1000',
    name: 'Company Admin',
    email: 'admin@demo.local',
    phone: '01000001000',
    biometricUserId: '1000',
    position: 'Administrator',
    department: engineering._id,
    salary: 0,
    hireDate: new Date('2024-01-01'),
    status: 'Active',
  });

  const admin = await User.create({
    company: company._id,
    name: adminEmployee.name,
    email: adminEmployee.email,
    passwordHash: pinPass,
    role: 'Admin',
    employee: adminEmployee._id,
    mustChangePassword: false,
  });
  adminEmployee.user = admin._id;
  await adminEmployee.save();

  // HR — كود 1001
  const hrEmployee = await Employee.create({
    company: company._id,
    employeeCode: '1001',
    name: 'HR Manager',
    email: 'hr@demo.local',
    phone: '01000001001',
    biometricUserId: '1001',
    position: 'Human Resources',
    department: hrDept._id,
    salary: 20000,
    hireDate: new Date('2024-01-01'),
    status: 'Active',
  });

  const hr = await User.create({
    company: company._id,
    name: hrEmployee.name,
    email: hrEmployee.email,
    passwordHash: pinPass,
    role: 'HR',
    employee: hrEmployee._id,
    mustChangePassword: false,
  });
  hrEmployee.user = hr._id;
  await hrEmployee.save();

  // Manager — كود 1002
  const managerEmployee = await Employee.create({
    company: company._id,
    employeeCode: '1002',
    name: 'Team Manager',
    email: 'manager@demo.local',
    phone: '01000001002',
    biometricUserId: '1002',
    position: 'Engineering Manager',
    department: engineering._id,
    salary: 25000,
    hireDate: new Date('2024-01-15'),
    status: 'Active',
  });

  const managerUser = await User.create({
    company: company._id,
    name: managerEmployee.name,
    email: managerEmployee.email,
    passwordHash: pinPass,
    role: 'Manager',
    employee: managerEmployee._id,
    mustChangePassword: false,
  });
  managerEmployee.user = managerUser._id;
  await managerEmployee.save();

  // Employee — كود 1003
  const employee = await Employee.create({
    company: company._id,
    employeeCode: '1003',
    name: 'Ahmed Employee',
    email: 'employee@demo.local',
    phone: '01000001003',
    biometricUserId: '1003',
    position: 'Software Engineer',
    department: engineering._id,
    manager: managerEmployee._id,
    salary: 15000,
    hireDate: new Date('2024-02-01'),
    status: 'Active',
  });

  const empUser = await User.create({
    company: company._id,
    name: employee.name,
    email: employee.email,
    passwordHash: pinPass,
    role: 'Employee',
    employee: employee._id,
    mustChangePassword: false,
  });

  employee.user = empUser._id;
  await employee.save();

  return {
    superAdmin: { email: superAdmin.email, password: 'Super123!' },
    company: { name: company.name, slug: company.slug },
    pinPassword: SEED_PIN_PASSWORD,
    admin: { pin: '1000', password: SEED_PIN_PASSWORD },
    hr: { pin: '1001', password: SEED_PIN_PASSWORD },
    manager: { pin: '1002', password: SEED_PIN_PASSWORD },
    employee: { pin: '1003', password: SEED_PIN_PASSWORD },
  };
}

module.exports = { seedData, SEED_PIN_PASSWORD };
