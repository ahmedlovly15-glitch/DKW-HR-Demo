const mongoose = require('mongoose');

async function dropDb(uri) {
  const conn = await mongoose.createConnection(uri).asPromise();
  const name = conn.name;
  // eslint-disable-next-line no-console
  console.log(`Dropping database: ${name}`);
  await conn.dropDatabase();
  await conn.close();
  // eslint-disable-next-line no-console
  console.log(`Dropped: ${name}`);
}

async function main() {
  const legacyUris = [
    'mongodb://127.0.0.1:27017/hr_pro',
    'mongodb://127.0.0.1:27017/hr_system',
  ];

  for (const uri of legacyUris) {
    // eslint-disable-next-line no-await-in-loop
    await dropDb(uri);
  }
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

