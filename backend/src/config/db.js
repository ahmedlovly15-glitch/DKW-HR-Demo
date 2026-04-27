const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
let memoryServer = null;

async function connectDb() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is required');

  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 3000 });
    return mongoose.connection;
  } catch (err) {
    const allowFallback =
      String(process.env.ALLOW_INMEMORY_DB || '').toLowerCase() === 'true' ||
      String(process.env.NODE_ENV || '').toLowerCase() !== 'production';

    if (!allowFallback) throw err;

    // Lazy import to avoid prod dependency cost unless needed
    // eslint-disable-next-line global-require
    const { MongoMemoryServer } = require('mongodb-memory-server');

    const dbPath = path.resolve(process.cwd(), '.data', 'mongo');
    fs.mkdirSync(dbPath, { recursive: true });

    // Persist in-memory DB to disk to avoid losing users on restart
    memoryServer = await MongoMemoryServer.create({
      instance: { dbPath, storageEngine: 'wiredTiger' },
    });
    const memUri = memoryServer.getUri();
    await mongoose.connect(memUri);
    // eslint-disable-next-line no-console
    console.warn(`MongoDB not reachable; using embedded MongoDB for dev at ${dbPath}`);
    return mongoose.connection;
  }
}

module.exports = { connectDb };

