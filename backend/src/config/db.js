const mongoose = require('mongoose');
const path = require('path');
const fs = require('fs');
let memoryServer = null;
let lastMongoError = '';

function safeMongoMessage(err) {
  return String(err?.message || err || '').replace(/mongodb(?:\+srv)?:\/\/\S+/gi, 'mongodb://[redacted]');
}

function mongoStatus() {
  return {
    connected: mongoose.connection.readyState === 1,
    error: lastMongoError || undefined,
  };
}

async function connectDb() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is required');

  mongoose.set('strictQuery', true);

  const production = String(process.env.NODE_ENV || '').toLowerCase() === 'production';
  // Atlas free clusters pause. A cold Render instance often needs more than 3s
  // on the first handshake, and exiting here fails the Render deploy.
  const timeout = production ? 15000 : 3000;

  for (let attempt = 1; ; attempt += 1) {
    try {
      if (mongoose.connection.readyState !== 0) {
        await Promise.race([
          mongoose.disconnect().catch(() => {}),
          new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
      }
      await mongoose.connect(uri, { serverSelectionTimeoutMS: timeout, family: 4 });
      lastMongoError = '';
      return mongoose.connection;
    } catch (err) {
      lastMongoError = safeMongoMessage(err);
      if (!production) {
        return connectEmbedded(err);
      }
      // eslint-disable-next-line no-console
      console.error(`MongoDB connection attempt ${attempt} failed: ${lastMongoError}`);
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

async function connectEmbedded(err) {
  const allowFallback =
    String(process.env.ALLOW_INMEMORY_DB || '').toLowerCase() === 'true' ||
    String(process.env.NODE_ENV || '').toLowerCase() !== 'production';

  if (!allowFallback) throw err;

  // eslint-disable-next-line global-require
  const { MongoMemoryServer } = require('mongodb-memory-server');

  const dbPath = path.resolve(process.cwd(), '.data', 'mongo');
  fs.mkdirSync(dbPath, { recursive: true });

  memoryServer = await MongoMemoryServer.create({
    instance: { dbPath, storageEngine: 'wiredTiger' },
  });
  const memUri = memoryServer.getUri();
  await mongoose.connect(memUri);
  // eslint-disable-next-line no-console
  console.warn(`MongoDB not reachable; using embedded MongoDB for dev at ${dbPath}`);
  return mongoose.connection;
}

module.exports = { connectDb, mongoStatus };
