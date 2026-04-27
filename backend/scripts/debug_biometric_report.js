require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const AttendanceLog = require('../src/models/AttendanceLog');
const BiometricDevice = require('../src/models/BiometricDevice');

async function main() {
  await mongoose.connect(process.env.MONGO_URI);
  const devs = await BiometricDevice.find({}).select('_id name branch company status');
  // eslint-disable-next-line no-console
  console.log(
    'devices',
    devs.map((d) => ({
      id: String(d._id),
      name: d.name,
      branch: d.branch ? String(d.branch) : null,
      company: d.company ? String(d.company) : null,
      status: d.status,
    }))
  );

  const counts = await AttendanceLog.aggregate([
    {
      $group: {
        _id: { device: '$device', company: '$company' },
        c: { $sum: 1 },
        minTs: { $min: '$timestamp' },
        maxTs: { $max: '$timestamp' },
      },
    },
    { $sort: { c: -1 } },
  ]);

  // eslint-disable-next-line no-console
  console.log(
    'logCounts',
    counts.map((x) => ({
      device: String(x._id.device),
      company: String(x._id.company),
      c: x.c,
      min: x.minTs,
      max: x.maxTs,
    }))
  );

  await mongoose.disconnect();
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error(e);
  process.exit(1);
});

