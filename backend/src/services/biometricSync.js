const cron = require('node-cron');

const BiometricDevice = require('../models/BiometricDevice');
const AttendanceLog = require('../models/AttendanceLog');
const { ZKTecoService } = require('./zkteco.service');
const { applyPunch } = require('./attendanceProcessor');
const { findEmployeeByDevicePin } = require('../utils/biometricEmployeeLookup');

const deviceRuntime = new Map();

function setRuntime(deviceId, patch) {
  const key = String(deviceId);
  const prev = deviceRuntime.get(key) || {};
  deviceRuntime.set(key, { ...prev, ...patch });
}

function getRuntime(deviceId) {
  return deviceRuntime.get(String(deviceId)) || {};
}

function clearRuntime(deviceId) {
  deviceRuntime.delete(String(deviceId));
}

function mapPunchType(raw) {
  // Different SDKs/firmwares expose punch direction differently.
  const state =
    raw?.inOutMode ??
    raw?.inOut ??
    raw?.verifyMode ??
    raw?.state ??
    raw?.type ??
    raw?.punch ??
    raw?.status ??
    raw?.eventType;

  const s = Number(state);
  if (Number.isFinite(s)) {
    // common ZK: 0=in, 1=out
    if (s === 0) return 'in';
    if (s === 1) return 'out';
  }

  const str = String(state || '').toLowerCase();
  if (str.includes('check_in') || str.includes('in')) return 'in';
  if (str.includes('check_out') || str.includes('out')) return 'out';
  return 'unknown';
}

function extract(raw) {
  const deviceUserId =
    raw?.deviceUserId ??
    raw?.externalUserId ??
    raw?.uid ??
    raw?.userId ??
    raw?.id ??
    raw?.pin ??
    raw?.UserID ??
    raw?.PIN ??
    raw?.enrollNumber ??
    raw?.enrollId;

  const tsRaw = raw?.timestamp || raw?.time || raw?.date || raw?.recordTime;

  let timestamp = null;
  if (tsRaw != null && tsRaw !== '') {
    // zkteco-js sometimes returns unix seconds (10 digits) not ms.
    const n = typeof tsRaw === 'number' ? tsRaw : Number(String(tsRaw).trim());
    if (Number.isFinite(n) && n > 0) {
      timestamp = new Date(n < 1e12 ? n * 1000 : n);
    } else {
      timestamp = new Date(tsRaw);
    }
  }

  return { deviceUserId: deviceUserId != null ? String(deviceUserId) : null, timestamp };
}

async function syncDevice(device) {
  setRuntime(device._id, { lastAttemptAt: new Date(), lastError: null });
  const svc = new ZKTecoService({
    ip: device.ip,
    port: device.port,
    timeoutMs: device.timeoutMs,
    commKey: device.commKey,
  });
  try {
    // Legacy-like validation: Comm Key auth isn't supported in node-zklib.
    const ck = device.commKey !== undefined && device.commKey !== null ? Number(device.commKey) : 0;
    const portNum = Number(device.port || 4370);
    const allowedKeys = new Set([0, 4730, portNum]);
    if (Number.isFinite(ck) && !allowedKeys.has(ck)) {
      throw new Error('COMM_KEY_NOT_SUPPORTED: allowed values are 0 or 4730');
    }

    const logs = await svc.fetchAttendanceLogs();
    let inserted = 0;
    let applied = 0;
    let latestTs = device.lastSyncAt || null;
    const cutoff = device.lastSyncAt ? new Date(device.lastSyncAt.getTime() - 2 * 60 * 1000) : null; // 2min overlap

    for (const raw of logs) {
      const { deviceUserId, timestamp } = extract(raw);
      if (!deviceUserId || !timestamp || Number.isNaN(timestamp.getTime())) continue;
      if (cutoff && timestamp < cutoff) continue;
      if (latestTs && timestamp > latestTs) latestTs = timestamp;

      // map to employee by biometricUserId or employeeCode (same PIN on device)
      // eslint-disable-next-line no-await-in-loop
      const emp = await findEmployeeByDevicePin(device.company, deviceUserId);

      const type = mapPunchType(raw);

      try {
        // eslint-disable-next-line no-await-in-loop
        await AttendanceLog.create({
          company: device.company,
          device: device._id,
          employee: emp?._id,
          deviceUserId,
          timestamp,
          type,
          raw,
        });
        inserted += 1;
      } catch (e) {
        // duplicate key -> ignore
        if (!String(e?.code).includes('11000')) throw e;
      }

      if (emp?._id && (type === 'in' || type === 'out')) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({ companyId: device.company, employeeId: emp._id, timestamp, type });
        applied += 1;
      }
    }

    device.lastSyncAt = latestTs || device.lastSyncAt || new Date();
    device.lastError = '';
    await device.save();

    setRuntime(device._id, {
      online: true,
      lastSuccessAt: new Date(),
      lastInserted: inserted,
      lastApplied: applied,
      lastPulled: logs.length,
      lastError: null,
    });

    return { ok: true, inserted, applied, pulled: logs.length };
  } catch (e) {
    const msg = e?.message || String(e);
    device.lastError = msg;
    await device.save();
    setRuntime(device._id, { online: false, lastError: msg, lastInserted: 0, lastApplied: 0, lastPulled: 0 });
    return { ok: false, error: msg };
  } finally {
    await svc.disconnectSafe();
  }
}

let cronTask = null;
let cronSchedule = null;
let cronEnabled = false;

function intervalToCron(minutes) {
  const m = Math.max(1, Math.min(720, Math.floor(Number(minutes) || 0)));
  return `*/${m} * * * *`;
}

function cronToInterval(expr) {
  if (!expr) return null;
  const m = String(expr).match(/^\*\/(\d+)\s+\*\s+\*\s+\*\s+\*$/);
  return m ? Number(m[1]) : null;
}

async function runAllActive() {
  const devices = await BiometricDevice.find({ status: 'Active' });
  for (const d of devices) {
    // eslint-disable-next-line no-await-in-loop
    await syncDevice(d);
  }
}

function stopBiometricCron() {
  if (cronTask) {
    try {
      cronTask.stop();
    } catch {
      // ignore
    }
    cronTask = null;
  }
  cronEnabled = false;
}

function startBiometricCron(opts = {}) {
  const envEnabled = String(process.env.ENABLE_BIOMETRIC_CRON || 'true').toLowerCase() === 'true';
  const enabled = opts.enabled != null ? Boolean(opts.enabled) : envEnabled;
  const schedule = opts.schedule || process.env.BIOMETRIC_CRON || '*/2 * * * *';

  stopBiometricCron();
  cronSchedule = schedule;
  if (!enabled) {
    cronEnabled = false;
    return null;
  }
  if (!cron.validate(schedule)) throw new Error('Invalid BIOMETRIC_CRON');

  cronTask = cron.schedule(schedule, () => {
    runAllActive().catch((err) => {
      // eslint-disable-next-line no-console
      console.error('[biometricCron] run failed:', err?.message || err);
    });
  });
  cronEnabled = true;
  return cronTask;
}

function getCronStatus() {
  return {
    enabled: cronEnabled,
    schedule: cronSchedule,
    intervalMinutes: cronToInterval(cronSchedule),
  };
}

module.exports = {
  startBiometricCron,
  stopBiometricCron,
  syncDevice,
  getRuntime,
  clearRuntime,
  deviceRuntime,
  getCronStatus,
  intervalToCron,
  cronToInterval,
  runAllActive,
};

