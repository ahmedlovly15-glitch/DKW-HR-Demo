require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const BiometricDevice = require('../src/models/BiometricDevice');
const { syncDevice } = require('../src/services/biometricSync');

async function main() {
  const deviceId = process.argv[2];
  const full = String(process.argv[3] || '').toLowerCase() === 'full';
  if (!deviceId) {
    // eslint-disable-next-line no-console
    console.log('Usage: node backend/scripts/pull_one_device_now.js <deviceId> [full]');
    process.exit(2);
  }

  await mongoose.connect(process.env.MONGO_URI);
  const device = await BiometricDevice.findById(deviceId);
  if (!device) {
    // eslint-disable-next-line no-console
    console.log('Device not found');
    await mongoose.disconnect();
    process.exit(2);
  }
  if (full) {
    device.lastSyncAt = null;
    await device.save();
  }

  const res = await syncDevice(device);
  // eslint-disable-next-line no-console
  console.log('syncResult', res);
  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

