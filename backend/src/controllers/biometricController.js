const { validationResult } = require('express-validator');

const BiometricDevice = require('../models/BiometricDevice');
const Employee = require('../models/Employee');
const { ZKTecoService } = require('../services/zkteco.service');
const {
  syncDevice,
  startBiometricCron,
  stopBiometricCron,
  getCronStatus,
  intervalToCron,
  getRuntime,
  clearRuntime,
} = require('../services/biometricSync');
const AttendanceLog = require('../models/AttendanceLog');
const { internalOnly } = require('../middleware/internalOnly');
const { applyPunch } = require('../services/attendanceProcessor');
const { auditLog } = require('../services/audit.service');
const { findEmployeeByDevicePin } = require('../utils/biometricEmployeeLookup');

function dayKeyLocal(d) {
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return '';
  const y = x.getFullYear();
  const m = String(x.getMonth() + 1).padStart(2, '0');
  const dd = String(x.getDate()).padStart(2, '0');
  return `${y}-${m}-${dd}`;
}

function deriveInOutPerDay(logs) {
  // If the device doesn't provide punch direction, derive it per local-day:
  // first punch => in, last punch => out (only overrides unknown).
  const items = Array.isArray(logs) ? [...logs] : [];
  items.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  const byKeyDay = new Map();
  for (const l of items) {
    const empId = l?.employee?._id || l?.employee || null;
    const who = empId ? `emp:${String(empId)}` : `pin:${String(l?.deviceUserId || '')}`;
    const day = dayKeyLocal(l.timestamp);
    const k = `${who}|${day}`;
    const arr = byKeyDay.get(k) || [];
    arr.push(l);
    byKeyDay.set(k, arr);
  }

  for (const arr of byKeyDay.values()) {
    if (!arr.length) continue;
    const first = arr[0];
    const last = arr[arr.length - 1];
    if (first && (!first.type || first.type === 'unknown')) first.type = 'in';
    if (last && (!last.type || last.type === 'unknown')) last.type = 'out';
  }

  return items;
}

function assertValid(req, res) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400);
    throw new Error(errors.array()[0].msg || 'Validation error');
  }
}

async function listDevices(req, res, next) {
  try {
    const items = await BiometricDevice.find({ company: req.companyId })
      .populate('branch', 'name')
      .sort({ createdAt: -1 });
    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function createDevice(req, res, next) {
  try {
    assertValid(req, res);
    const item = await BiometricDevice.create({
      company: req.companyId,
      branch: req.body.branch || undefined,
      name: req.body.name,
      ip: req.body.ip,
      port: Number(req.body.port || 4370),
      commKey: req.body.commKey !== undefined ? Number(req.body.commKey) : 0,
      timeoutMs: req.body.timeoutMs !== undefined ? Number(req.body.timeoutMs) : 8000,
      status: 'Active',
    });
    res.status(201).json({ item });
  } catch (e) {
    next(e);
  }
}

async function updateDevice(req, res, next) {
  try {
    assertValid(req, res);
    const item = await BiometricDevice.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Device not found');
    }
    item.branch = req.body.branch ?? item.branch;
    item.name = req.body.name ?? item.name;
    item.ip = req.body.ip ?? item.ip;
    item.port = req.body.port !== undefined ? Number(req.body.port) : item.port;
    if (req.body.commKey !== undefined) item.commKey = Number(req.body.commKey);
    if (req.body.timeoutMs !== undefined) item.timeoutMs = Number(req.body.timeoutMs);
    item.status = req.body.status ?? item.status;
    await item.save();
    res.json({ item });
  } catch (e) {
    next(e);
  }
}

async function deleteDevice(req, res, next) {
  try {
    const item = await BiometricDevice.findOne({ _id: req.params.id, company: req.companyId });
    if (!item) {
      res.status(404);
      throw new Error('Device not found');
    }
    await item.deleteOne();
    clearRuntime(req.params.id);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
}

async function testConnection(req, res, next) {
  try {
    const device = await BiometricDevice.findOne({ _id: req.params.id, company: req.companyId });
    if (!device) {
      res.status(404);
      throw new Error('Device not found');
    }
    const svc = new ZKTecoService({
      ip: device.ip,
      port: device.port,
      timeoutMs: device.timeoutMs,
      commKey: device.commKey,
    });
    try {
      const info = await svc.testConnection();
      res.json({ ok: true, info });
    } finally {
      await svc.disconnectSafe();
    }
  } catch (e) {
    // most common: device offline or blocked by LAN/firewall
    if (!res.statusCode || res.statusCode === 200) res.status(400);
    next(new Error(`Device connection failed: ${e?.message || e}`));
  }
}

async function syncNow(req, res, next) {
  try {
    const device = await BiometricDevice.findOne({ _id: req.params.id, company: req.companyId });
    if (!device) {
      res.status(404);
      throw new Error('Device not found');
    }
    const full = String(req.query.full ?? req.body?.full ?? '').toLowerCase() === 'true';
    if (full) {
      device.lastSyncAt = null;
      await device.save();
    }
    const result = await syncDevice(device);
    res.json(result);
  } catch (e) {
    next(e);
  }
}

async function syncAll(req, res, next) {
  try {
    const full = String(req.query.full ?? req.body?.full ?? '').toLowerCase() === 'true';
    const devices = await BiometricDevice.find({ company: req.companyId, status: 'Active' });
    let totalInserted = 0;
    let totalApplied = 0;
    const results = [];
    for (const device of devices) {
      if (full) {
        device.lastSyncAt = null;
        // eslint-disable-next-line no-await-in-loop
        await device.save();
      }
      // eslint-disable-next-line no-await-in-loop
      const r = await syncDevice(device);
      if (r.ok) {
        totalInserted += r.inserted || 0;
        totalApplied += r.applied || 0;
      }
      results.push({
        deviceId: device._id,
        name: device.name,
        ip: device.ip,
        ok: !!r.ok,
        inserted: r.inserted || 0,
        applied: r.applied || 0,
        error: r.error || null,
      });
    }
    res.json({ ok: true, devices: results, totalInserted, totalApplied });
  } catch (e) {
    next(e);
  }
}

// Dev/demo helper: create a few logs so the report shows data immediately
async function demoLogs(req, res, next) {
  try {
    if (String(process.env.NODE_ENV || '').toLowerCase() === 'production') {
      res.status(404);
      throw new Error('Not found');
    }

    const device = await BiometricDevice.findOne({ _id: req.params.id, company: req.companyId });
    if (!device) {
      res.status(404);
      throw new Error('Device not found');
    }

    const emps = await Employee.find({ company: req.companyId, biometricUserId: { $in: ['1', '2', '3'] } }).select(
      '_id biometricUserId'
    );

    const now = new Date();
    let inserted = 0;
    for (const emp of emps) {
      const inTs = new Date(now.getTime() - 60 * 60 * 1000);
      const outTs = new Date(now.getTime() - 10 * 60 * 1000);

      for (const [type, timestamp] of [
        ['in', inTs],
        ['out', outTs],
      ]) {
        try {
          // eslint-disable-next-line no-await-in-loop
          await AttendanceLog.create({
            company: req.companyId,
            device: device._id,
            employee: emp._id,
            deviceUserId: emp.biometricUserId,
            timestamp,
            type,
            raw: { demo: true },
          });
          inserted += 1;
        } catch (e) {
          if (!String(e?.code).includes('11000')) throw e;
        }
      }
    }

    res.json({ ok: true, inserted });
  } catch (e) {
    next(e);
  }
}

// Push mode endpoint (some devices support HTTP push via custom gateway)
async function receiveLog(req, res, next) {
  try {
    // enforce internal IP only
    internalOnly(req, res, (err) => {
      if (err) next(err);
    });
    if (res.headersSent) return;
    const secret = process.env.BIOMETRIC_PUSH_SECRET;
    if (secret && req.headers['x-biometric-secret'] !== secret) {
      res.status(401);
      throw new Error('Unauthorized');
    }

    const { deviceId, logs = [] } = req.body || {};
    const device = await BiometricDevice.findOne({ _id: deviceId, company: req.companyId });
    if (!device) {
      res.status(404);
      throw new Error('Device not found');
    }

    let inserted = 0;
    let applied = 0;

    for (const l of logs) {
      const deviceUserId = l.deviceUserId != null ? String(l.deviceUserId) : null;
      const timestamp = l.timestamp ? new Date(l.timestamp) : null;
      const type = l.type || 'unknown';
      if (!deviceUserId || !timestamp || Number.isNaN(timestamp.getTime())) continue;

      // eslint-disable-next-line no-await-in-loop
      const emp = await findEmployeeByDevicePin(req.companyId, deviceUserId);
      try {
        // eslint-disable-next-line no-await-in-loop
        await AttendanceLog.create({
          company: req.companyId,
          device: device._id,
          employee: emp?._id,
          deviceUserId,
          timestamp,
          type,
          raw: l.raw || l,
        });
        inserted += 1;
      } catch (e) {
        if (!String(e?.code).includes('11000')) throw e;
      }

      if (emp?._id && (type === 'in' || type === 'out')) {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({ companyId: req.companyId, employeeId: emp._id, timestamp, type });
        applied += 1;
      }
    }

    res.json({ ok: true, inserted, applied });
  } catch (e) {
    next(e);
  }
}

async function listLogs(req, res, next) {
  try {
    const { from, to, employeeId, biometricUserId, deviceId, limit = 200 } = req.query;
    const filter = { company: req.companyId };

    // Employee can only see own logs
    if (req.user.role === 'Employee') {
      if (!req.user.employee) {
        res.status(404);
        throw new Error('Employee profile not linked');
      }
      filter.employee = req.user.employee;
    } else {
      if (employeeId) filter.employee = employeeId;
    }

    if (biometricUserId) filter.deviceUserId = String(biometricUserId);
    if (deviceId) filter.device = deviceId;

    // exclude demo logs by default
    filter['raw.demo'] = { $ne: true };

    if (from || to) {
      filter.timestamp = {};
      if (from) {
        const d = new Date(from);
        if (!Number.isNaN(d.getTime())) filter.timestamp.$gte = d;
      }
      if (to) {
        // treat "to" as end-of-day to include that date
        const d = new Date(to);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          filter.timestamp.$lte = d;
        }
      }
    }

    const items = await AttendanceLog.find(filter)
      .populate('employee', 'name email biometricUserId')
      .populate('device', 'name ip port')
      .sort({ timestamp: 1 })
      .limit(Math.min(Number(limit) || 200, 1000));

    res.json({ items: deriveInOutPerDay(items) });
  } catch (e) {
    next(e);
  }
}

async function listUnmappedLogs(req, res, next) {
  try {
    const { from, to, deviceId, limit = 200 } = req.query;
    const filter = { company: req.companyId, employee: { $exists: false } };
    if (deviceId) filter.device = deviceId;
    if (from || to) {
      filter.timestamp = {};
      if (from) filter.timestamp.$gte = new Date(from);
      if (to) filter.timestamp.$lte = new Date(to);
    }

    const items = await AttendanceLog.find(filter)
      .populate('device', 'name ip port')
      .sort({ timestamp: -1 })
      .limit(Math.min(Number(limit) || 200, 1000));

    res.json({ items });
  } catch (e) {
    next(e);
  }
}

async function mapPinToEmployee(req, res, next) {
  try {
    assertValid(req, res);
    const { deviceUserId, employeeId } = req.body || {};
    if (!deviceUserId || !employeeId) {
      res.status(400);
      throw new Error('deviceUserId and employeeId are required');
    }

    const emp = await Employee.findOne({ _id: employeeId, company: req.companyId });
    if (!emp) {
      res.status(404);
      throw new Error('Employee not found');
    }

    const before = { biometricUserId: emp.biometricUserId };
    emp.biometricUserId = String(deviceUserId);
    await emp.save();

    // backfill attendance logs for this pin
    await AttendanceLog.updateMany(
      { company: req.companyId, deviceUserId: String(deviceUserId), employee: { $exists: false } },
      { $set: { employee: emp._id } }
    );

    await auditLog({
      req,
      action: 'biometric.mapPin',
      entity: 'Employee',
      entityId: emp._id,
      before,
      after: { biometricUserId: emp.biometricUserId },
      meta: { deviceUserId: String(deviceUserId) },
    });

    res.json({ ok: true, employeeId: emp._id, deviceUserId: String(deviceUserId) });
  } catch (e) {
    next(e);
  }
}

async function devicesStatus(req, res, next) {
  try {
    const devices = await BiometricDevice.find({ company: req.companyId })
      .populate('branch', 'name')
      .sort({ createdAt: -1 });
    const rows = devices.map((d) => {
      const rt = getRuntime(d._id);
      return {
        deviceId: d._id,
        name: d.name,
        ip: d.ip,
        port: d.port || 4370,
        commKey: d.commKey || 0,
        timeoutMs: d.timeoutMs || 8000,
        status: d.status,
        branch: d.branch || null,
        lastSyncAt: d.lastSyncAt || null,
        savedLastError: d.lastError || null,
        online: rt.online ?? null,
        lastAttemptAt: rt.lastAttemptAt || null,
        lastSuccessAt: rt.lastSuccessAt || null,
        lastError: rt.lastError || null,
        lastInserted: rt.lastInserted || 0,
        lastApplied: rt.lastApplied || 0,
        lastPulled: rt.lastPulled || 0,
      };
    });
    res.json({ items: rows });
  } catch (e) {
    next(e);
  }
}

async function relinkLogs(req, res, next) {
  try {
    const limit = Math.min(2000, Math.max(1, Number(req.body?.limit || 500)));
    const filter = {
      company: req.companyId,
      $or: [{ employee: { $exists: false } }, { employee: null }],
    };

    const logs = await AttendanceLog.find(filter).sort({ timestamp: -1 }).limit(limit);
    let scanned = 0;
    let linked = 0;
    let skipped = 0;
    let applied = 0;

    for (const l of logs) {
      scanned += 1;
      const pin = String(l.deviceUserId || '').trim();
      if (!pin) {
        skipped += 1;
        continue;
      }
      // eslint-disable-next-line no-await-in-loop
      const emp = await findEmployeeByDevicePin(req.companyId, pin);
      if (!emp?._id) {
        skipped += 1;
        continue;
      }
      l.employee = emp._id;
      // eslint-disable-next-line no-await-in-loop
      await l.save();
      linked += 1;
      if (l.type === 'in' || l.type === 'out') {
        // eslint-disable-next-line no-await-in-loop
        await applyPunch({
          companyId: req.companyId,
          employeeId: emp._id,
          timestamp: l.timestamp,
          type: l.type,
        });
        applied += 1;
      }
    }

    await auditLog({
      req,
      action: 'biometric.relink',
      entity: 'AttendanceLog',
      entityId: 'batch',
      meta: { scanned, linked, skipped, applied, limit },
    });

    res.json({ ok: true, scanned, linked, skipped, applied });
  } catch (e) {
    next(e);
  }
}

async function branchReport(req, res, next) {
  try {
    const { branchId } = req.params;
    const { from, to } = req.query || {};
    const limitPerEmployee = Math.min(500, Math.max(10, Number(req.query?.limitPerEmployee || 200)));

    const ts = {};
    if (from) {
      const d = new Date(String(from));
      if (!Number.isNaN(d.getTime())) ts.$gte = d;
    }
    if (to) {
      const d = new Date(String(to));
      if (!Number.isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999);
        ts.$lte = d;
      }
    }

    // Prefer scoping by devices assigned to the branch (most accurate for "where did they punch?").
    // If no devices are assigned to the branch, fall back to Employee.branch to avoid returning empty.
    const devices = await BiometricDevice.find({
      company: req.companyId,
      branch: branchId,
      status: { $ne: 'Disabled' },
    }).select('_id name ip port');

    let rows = [];
    let mode = 'devices';
    let available = { min: null, max: null };

    if (devices.length) {
      const deviceIds = devices.map((d) => d._id);
      const logFilter = {
        company: req.companyId,
        device: { $in: deviceIds },
        'raw.demo': { $ne: true },
      };
      if (Object.keys(ts).length) logFilter.timestamp = ts;

      // Compute available date range for this branch devices (ignores date filter)
      const availableAgg = await AttendanceLog.aggregate([
        { $match: { company: req.companyId, device: { $in: deviceIds }, 'raw.demo': { $ne: true } } },
        { $group: { _id: null, min: { $min: '$timestamp' }, max: { $max: '$timestamp' } } },
      ]);
      if (availableAgg?.[0]) available = { min: availableAgg[0].min || null, max: availableAgg[0].max || null };

      const logs = await AttendanceLog.find(logFilter)
        .populate('device', 'name ip port')
        .populate('employee', 'name email biometricUserId employeeCode branch')
        .sort({ timestamp: 1 })
        .limit(20000);

      const byEmp = new Map();
      for (const l of logs) {
        const key = l.employee ? String(l.employee._id) : '__unmapped__';
        const arr = byEmp.get(key) || [];
        if (arr.length < limitPerEmployee) arr.push(l);
        byEmp.set(key, arr);
      }

      const employeeIds = [...byEmp.keys()].filter((k) => k !== '__unmapped__');
      const employees = await Employee.find({ company: req.companyId, _id: { $in: employeeIds } })
        .select('_id name email biometricUserId employeeCode branch')
        .sort({ name: 1 });

      rows = employees.map((e) => ({
        employee: e,
        logs: deriveInOutPerDay(byEmp.get(String(e._id)) || []),
      }));

      if (byEmp.has('__unmapped__')) {
        rows.push({
          employee: { _id: '__unmapped__', name: 'Unknown', employeeCode: null, biometricUserId: null, email: null },
          logs: deriveInOutPerDay(byEmp.get('__unmapped__') || []),
        });
      }
    } else {
      mode = 'employees';
      const employees = await Employee.find({
        company: req.companyId,
        branch: branchId,
        isActive: { $ne: false },
      })
        .select('_id name email biometricUserId employeeCode branch')
        .sort({ name: 1 });

      const ids = employees.map((e) => e._id);
      const logFilter = { company: req.companyId, employee: { $in: ids }, 'raw.demo': { $ne: true } };
      if (Object.keys(ts).length) logFilter.timestamp = ts;

      const availableAgg = await AttendanceLog.aggregate([
        { $match: { company: req.companyId, employee: { $in: ids }, 'raw.demo': { $ne: true } } },
        { $group: { _id: null, min: { $min: '$timestamp' }, max: { $max: '$timestamp' } } },
      ]);
      if (availableAgg?.[0]) available = { min: availableAgg[0].min || null, max: availableAgg[0].max || null };

      const logs = await AttendanceLog.find(logFilter)
        .populate('device', 'name ip port')
        .sort({ timestamp: 1 })
        .limit(Math.min(20000, ids.length * limitPerEmployee));

      const byEmp = new Map();
      for (const l of logs) {
        const key = String(l.employee);
        const arr = byEmp.get(key) || [];
        if (arr.length < limitPerEmployee) arr.push(l);
        byEmp.set(key, arr);
      }

      rows = employees.map((e) => ({
        employee: e,
        logs: deriveInOutPerDay(byEmp.get(String(e._id)) || []),
      }));
    }

    res.json({
      ok: true,
      branchId,
      mode,
      devicesFound: devices.length,
      devices: devices.map((d) => ({ _id: d._id, name: d.name, ip: d.ip, port: d.port })),
      employees: rows.length,
      available,
      from: from || null,
      to: to || null,
      limitPerEmployee,
      rows,
    });
  } catch (e) {
    next(e);
  }
}

async function getSchedulerConfig(_req, res, next) {
  try {
    res.json(getCronStatus());
  } catch (e) {
    next(e);
  }
}

async function setSchedulerConfig(req, res, next) {
  try {
    const { enabled, intervalMinutes, schedule } = req.body || {};
    if (enabled === false) {
      stopBiometricCron();
    } else {
      let cronExpr = schedule;
      if (!cronExpr && intervalMinutes != null) cronExpr = intervalToCron(intervalMinutes);
      startBiometricCron({ enabled: true, schedule: cronExpr || undefined });
    }
    res.json(getCronStatus());
  } catch (e) {
    next(e);
  }
}

module.exports = {
  listDevices,
  createDevice,
  updateDevice,
  deleteDevice,
  testConnection,
  syncNow,
  syncAll,
  demoLogs,
  receiveLog,
  listLogs,
  listUnmappedLogs,
  mapPinToEmployee,
  devicesStatus,
  relinkLogs,
  branchReport,
  getSchedulerConfig,
  setSchedulerConfig,
};

