require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AttendanceLog = require('../src/models/AttendanceLog');
const BiometricDevice = require('../src/models/BiometricDevice');

async function main() {
  const deviceId = process.argv[2];
  if (!deviceId) {
    // eslint-disable-next-line no-console
    console.log('Usage: node backend/scripts/debug_one_device_logs.js <deviceId>');
    process.exit(2);
  }

  await mongoose.connect(process.env.MONGO_URI);

  const d = await BiometricDevice.findById(deviceId).select('_id name ip port branch company lastSyncAt lastError');
  if (!d) {
    // eslint-disable-next-line no-console
    console.log('Device not found');
    await mongoose.disconnect();
    process.exit(2);
  }

  const companyId = d.company;
  const filter = { company: companyId, device: d._id, 'raw.demo': { $ne: true } };
  const agg = await AttendanceLog.aggregate([
    { $match: filter },
    { $group: { _id: null, c: { $sum: 1 }, min: { $min: '$timestamp' }, max: { $max: '$timestamp' } } },
  ]);

  const last5 = await AttendanceLog.find(filter).sort({ timestamp: -1 }).limit(5).lean();

  // eslint-disable-next-line no-console
  console.log('device', {
    id: String(d._id),
    name: d.name,
    ip: d.ip,
    port: d.port,
    branch: d.branch ? String(d.branch) : null,
    company: d.company ? String(d.company) : null,
    lastSyncAt: d.lastSyncAt,
    lastError: d.lastError,
  });
  // eslint-disable-next-line no-console
  console.log('stats', agg[0] || { c: 0, min: null, max: null });
  // eslint-disable-next-line no-console
  console.log(
    'last5',
    last5.map((x) => ({
      ts: x.timestamp,
      type: x.type,
      pin: x.deviceUserId,
      employee: x.employee ? String(x.employee) : null,
    }))
  );

  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

