const http = require('http');
const app = require('./app');
const { Server } = require('socket.io');

// Keep the API alive when third-party SDKs (e.g. zkteco-js / zklib)
// throw async errors from their internal sockets. We just log and continue;
// the device will be marked offline by the biometric runtime.
process.on('unhandledRejection', (reason) => {
  // eslint-disable-next-line no-console
  console.error('[unhandledRejection]', reason?.message || reason);
});
process.on('uncaughtException', (err) => {
  // eslint-disable-next-line no-console
  console.error('[uncaughtException]', err?.message || err);
});

const PORT = Number(process.env.PORT || 5000);

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: true,
    credentials: true,
  },
});

io.on('connection', (socket) => {
  socket.on('join', ({ companyId, userId } = {}) => {
    if (companyId) socket.join(`company:${companyId}`);
    if (userId) socket.join(`user:${userId}`);
  });
});

app.set('io', io);

// Biometric pull-mode cron
try {
  const { startBiometricCron } = require('./services/biometricSync');
  startBiometricCron();
} catch (e) {
  // eslint-disable-next-line no-console
  console.error('Biometric cron failed to start', e?.message || e);
}

server.listen(PORT, () => {
  // eslint-disable-next-line no-console
  console.log(`HRMS API listening on http://127.0.0.1:${PORT}`);
  // eslint-disable-next-line no-console
  console.log('Profile API: GET|PATCH /api/employees/profile/:id');
});

