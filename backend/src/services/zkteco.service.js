function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function sdkName() {
  const v = String(process.env.BIOMETRIC_SDK || 'zklib').toLowerCase().trim();
  return v === 'zktecojs' || v === 'zkteco-js' || v === 'zkteco' ? 'zktecojs' : 'zklib';
}

class ZKTecoService {
  constructor({ ip, port = 4370, timeoutMs = 10000, commKey = 0 } = {}) {
    this.ip = ip;
    this.port = Number(port || 4370);
    this.timeoutMs = Number(timeoutMs) || 10000;
    this.commKey = Number.isFinite(Number(commKey)) ? Number(commKey) : 0;
    this.connected = false;

    const sdk = sdkName();
    if (sdk === 'zktecojs') {
      // eslint-disable-next-line global-require
      const ZktecoJs = require('zkteco-js');
      // zkteco-js expects (ip, port, timeout, inport). CommKey isn't supported here; keep inport stable.
      this.impl = 'zktecojs';
      this.zk = new ZktecoJs(this.ip, this.port, this.timeoutMs, 4000);
    } else {
      // eslint-disable-next-line global-require
      const ZKLib = require('node-zklib');
      // node-zklib does NOT support Comm Key authentication; commKey kept for config parity.
      this.impl = 'zklib';
      this.zk = new ZKLib(this.ip, this.port, this.timeoutMs, 0);
    }
  }

  async connectWithRetry({ retries = 2 } = {}) {
    let lastErr = null;
    for (let i = 0; i <= retries; i += 1) {
      try {
        if (this.connected) return;

        if (this.impl === 'zktecojs') {
          await this.zk.createSocket(
            (err) => {
              // eslint-disable-next-line no-console
              console.error('[ZKTeco] socket error', err?.message || err);
            },
            () => {
              // eslint-disable-next-line no-console
              console.warn('[ZKTeco] socket closed');
              this.connected = false;
            }
          );
        } else {
          await this.zk.createSocket();
        }

        this.connected = true;
        return;
      } catch (e) {
        lastErr = e;
        this.connected = false;
        await sleep(500 * (i + 1));
      }
    }
    throw lastErr || new Error('Failed to connect');
  }

  async disconnectSafe() {
    try {
      await this.zk.disconnect();
    } catch {
      // ignore
    } finally {
      this.connected = false;
    }
  }

  async testConnection() {
    await this.connectWithRetry({ retries: 1 });
    if (this.impl === 'zktecojs') {
      return await this.zk.getInfo();
    }
    const res = await this.zk.getInfo().catch(() => null);
    return res?.data || res || { ok: true };
  }

  async fetchAttendanceLogs() {
    await this.connectWithRetry({ retries: 2 });
    const res = await this.zk.getAttendances();
    if (this.impl === 'zktecojs') {
      return Array.isArray(res) ? res : res?.data || [];
    }
    // node-zklib variants: { data: [...] } OR { data: { data: [...] } } OR [...]
    if (Array.isArray(res)) return res;
    if (Array.isArray(res?.data)) return res.data;
    if (Array.isArray(res?.data?.data)) return res.data.data;
    return [];
  }
}

module.exports = { ZKTecoService };

