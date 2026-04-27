require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AttendanceLog = require('../src/models/AttendanceLog');

async function main() {
  const deviceId = process.argv[2];
  if (!deviceId) {
    // eslint-disable-next-line no-console
    console.log('Usage: node backend/scripts/peek_one_raw_log.js <deviceId>');
    process.exit(2);
  }

  await mongoose.connect(process.env.MONGO_URI);
  const row = await AttendanceLog.findOne({ device: deviceId, 'raw.demo': { $ne: true } })
    .sort({ timestamp: -1 })
    .lean();
  if (!row) {
    // eslint-disable-next-line no-console
    console.log('No logs found for this device.');
    await mongoose.disconnect();
    return;
  }

  // eslint-disable-next-line no-console
  console.log('timestamp', row.timestamp);
  // eslint-disable-next-line no-console
  console.log('deviceUserId', row.deviceUserId);
  // eslint-disable-next-line no-console
  console.log('type', row.type);
  // eslint-disable-next-line no-console
  console.log('raw_keys', row.raw ? Object.keys(row.raw) : null);
  // eslint-disable-next-line no-console
  console.log('raw', JSON.stringify(row.raw, null, 2));
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

