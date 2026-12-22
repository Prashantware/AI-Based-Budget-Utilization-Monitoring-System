require('dotenv').config();
const path = require('path');
const fs = require('fs');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const connectDB = require('./config/db');
const { runFullScan } = require('./services/monitoring');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET is not set. Copy backend/.env.example to backend/.env');
  process.exit(1);
}

const app = express();
app.set('trust proxy', 1); // needed behind Render / other proxies
app.use(helmet({ contentSecurityPolicy: false }));
const origins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
app.use(cors({ origin: origins.length ? origins : true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/api/health', (req, res) => res.json({ status: 'ok', time: new Date() }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/departments', require('./routes/departments'));
app.use('/api/budgets', require('./routes/budgets'));
app.use('/api/expenditures', require('./routes/expenditures'));
app.use('/api/alerts', require('./routes/alerts'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/audit', require('./routes/audit'));
app.use('/api', (req, res) => res.status(404).json({ message: 'API route not found' }));

// Serve the built Angular app (production / single-link deployment)
const dist = path.join(__dirname, '..', 'frontend', 'dist', 'budget-monitor', 'browser');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') return res.status(400).json({ message: Object.values(err.errors).map((e) => e.message).join('; ') });
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ message: 'File too large (max 5 MB)' });
  if (err.code === 11000) return res.status(400).json({ message: 'Duplicate value: record already exists' });
  if (!err.status) console.error(err);
  res.status(err.status || 500).json({ message: err.status ? err.message : 'Internal server error' });
});

const PORT = process.env.PORT || 5000;
connectDB()
  .then(() => {
    app.listen(PORT, () => console.log(`API running on http://localhost:${PORT}`));
    const every = (parseInt(process.env.SCAN_INTERVAL_MIN) || 360) * 60 * 1000;
    const scan = () => runFullScan().then((r) => console.log('Scheduled scan:', r.budgetsScanned, 'budgets,', r.alertsCreated, 'new alerts')).catch((e) => console.error('Scan failed', e.message));
    setTimeout(scan, 10000);
    setInterval(scan, every);
  })
  .catch((e) => { console.error('Startup failed:', e.message); process.exit(1); });
