require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { connectDb, mongoStatus } = require('./config/db');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const Company = require('./models/Company');
const { seedData } = require('./utils/seedData');

const authRoutes = require('./routes/authRoutes');
const employeeRoutes = require('./routes/employeeRoutes');
const employeeProfileRoutes = require('./routes/employeeProfileRoutes');
const departmentRoutes = require('./routes/departmentRoutes');
const attendanceRoutes = require('./routes/attendanceRoutes');
const leaveRoutes = require('./routes/leaveRoutes');
const payrollRoutes = require('./routes/payrollRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const biometricRoutes = require('./routes/biometricRoutes');
const devRoutes = require('./routes/devRoutes');
const permissionsRoutes = require('./routes/permissionsRoutes');
const settingsRoutes = require('./routes/settingsRoutes');
const branchRoutes = require('./routes/branchRoutes');
const advanceRoutes = require('./routes/advanceRoutes');
const reportsRoutes = require('./routes/reportsRoutes');
const companyRoleRoutes = require('./routes/companyRoleRoutes');
const auditRoutes = require('./routes/auditRoutes');
const scratchRoutes = require('./routes/scratchRoutes');
const { ensureScratchDeck } = require('./services/scratchDeck');

const swaggerUi = require('swagger-ui-express');
const swaggerSpec = require('./docs/swagger');

const app = express();

// Render (and other hosts) terminate TLS and forward the client IP.
app.set('trust proxy', 1);

connectDb()
  .then(() => {
    // eslint-disable-next-line no-console
    console.log('MongoDB connected');

    const autoSeed = String(process.env.AUTO_SEED_ON_START || '').toLowerCase() === 'true';
    if (autoSeed) {
      Company.countDocuments()
        .then((count) => {
          if (!count) return seedData();
          return null;
        })
        .then((summary) => {
          if (summary) {
            // eslint-disable-next-line no-console
            console.log('Auto-seeded demo data');
          }
        })
        .catch(() => {});
    }

    ensureScratchDeck().catch((err) => {
      // eslint-disable-next-line no-console
      console.error('Scratch deck setup failed', err?.message || err);
    });
  })
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('MongoDB connection error', err);
    process.exit(1);
  });

app.use(helmet());
const defaultOrigins = ['http://127.0.0.1:5173', 'http://127.0.0.1:5174', 'http://localhost:5173', 'http://localhost:5174'];
const allowedOrigins = String(process.env.CORS_ORIGIN || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const origins = (allowedOrigins.length ? allowedOrigins : defaultOrigins).slice();
const productionWebOrigin = 'https://dkw-hr-demo-web.onrender.com';
if (!origins.includes(productionWebOrigin)) origins.push(productionWebOrigin);

app.use(
  cors({
    origin(origin, cb) {
      // allow non-browser tools (no Origin header)
      if (!origin) return cb(null, true);
      if (origins.includes(origin)) return cb(null, true);
      // allow Vite dev ports (517x) on localhost/127.0.0.1
      if (/^http:\/\/(127\.0\.0\.1|localhost):517\d$/.test(origin)) return cb(null, true);
      return cb(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

const uploadDir = process.env.UPLOAD_DIR || 'src/uploads';
app.use('/uploads', express.static(path.resolve(process.cwd(), uploadDir)));

app.get('/api/health', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    ok: true,
    name: 'hrms-production',
    apiRevision: 2,
    employeeProfile: true,
    features: { employeeProfile: true, scratch: true },
    mongo: mongoStatus(),
    time: new Date().toISOString(),
  });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

app.use('/api/auth', authRoutes);
app.use('/api/employees/profile', employeeProfileRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/attendance', attendanceRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/payroll', payrollRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/biometric', biometricRoutes);
app.use('/api/dev', devRoutes);
app.use('/api/permissions', permissionsRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/branches', branchRoutes);
app.use('/api/advances', advanceRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/company-roles', companyRoleRoutes);
app.use('/api/audit-logs', auditRoutes);
app.use('/api/scratch', scratchRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;

