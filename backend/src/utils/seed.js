require('dotenv').config();

const { connectDb } = require('../config/db');
const { seedData } = require('./seedData');

async function seed() {
  await connectDb();
  const summary = await seedData();

  // eslint-disable-next-line no-console
  console.log('Seed complete');
  // eslint-disable-next-line no-console
  console.log('SuperAdmin (email login API only):', summary.superAdmin.email, summary.superAdmin.password);
  // eslint-disable-next-line no-console
  console.log('Company:', summary.company.name, 'slug:', summary.company.slug, '| PIN login uses DEFAULT_COMPANY_SLUG or demo');
  // eslint-disable-next-line no-console
  console.log('Admin   PIN', summary.admin.pin, 'password', summary.admin.password);
  // eslint-disable-next-line no-console
  console.log('HR      PIN', summary.hr.pin, 'password', summary.hr.password);
  // eslint-disable-next-line no-console
  console.log('Manager PIN', summary.manager.pin, 'password', summary.manager.password);
  // eslint-disable-next-line no-console
  console.log('Employee PIN', summary.employee.pin, 'password', summary.employee.password);

  process.exit(0);
}

seed().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

