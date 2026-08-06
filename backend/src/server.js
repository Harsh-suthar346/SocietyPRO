require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const helmet  = require('helmet');
const path    = require('path');
const rateLimit = require('express-rate-limit');
const { logger } = require('./utils/logger');

const authRoutes      = require('./routes/auth');
const flatRoutes      = require('./routes/flats');
const billingRoutes   = require('./routes/billing');
const paymentRoutes   = require('./routes/payments');
const receiptRoutes   = require('./routes/receipts');
const documentRoutes  = require('./routes/documents');
const notifyRoutes    = require('./routes/notify');
const dashboardRoutes = require('./routes/dashboard');
const residentRoutes  = require('./routes/residents');
const visitorsRoutes  = require('./routes/visitors');
const amenitiesRoutes = require('./routes/amenities');
const expensesRoutes  = require('./routes/expenses');

const app = express();
app.set('trust proxy', 1); // Trust first proxy (Nginx)

// ── Security ──────────────────────────────────
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));

// ── Rate limiting ─────────────────────────────
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10000 });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10000, message: { error: 'Too many auth attempts' } });
app.use(limiter);

// ── Body parsing ──────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Static uploads ────────────────────────────
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// ── Health check ──────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', version: '1.0.0' }));

// ── Routes ────────────────────────────────────
app.use('/api/auth',      authLimiter, authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/flats',     flatRoutes);
app.use('/api/billing',   billingRoutes);
app.use('/api/payments',  paymentRoutes);
app.use('/api/receipts',  receiptRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/notify',    notifyRoutes);
app.use('/api/residents', residentRoutes);
app.use('/api/visitors',  visitorsRoutes);
app.use('/api/amenities', amenitiesRoutes);
app.use('/api/expenses',  expensesRoutes);

// ── 404 ───────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: 'Route not found' }));

// ── Global error handler ──────────────────────
app.use((err, req, res, next) => {
  logger.error(err.stack);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => logger.info(`SocietyPro API running on port ${PORT}`));

module.exports = app;
