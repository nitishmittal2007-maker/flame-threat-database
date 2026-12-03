require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { UPLOAD_ROOT } = require('./middleware/upload');
const pool = require('./db');

const app = express();
app.use(helmet()); // safe HTTP headers
app.use(cors({ origin: process.env.CLIENT_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));

// Uploaded villain images. Helmet's default would block <img> loads from the React app
// (different origin), so this route alone allows cross-origin embedding.
app.use('/uploads', express.static(UPLOAD_ROOT, {
  maxAge: '7d',
  setHeaders: (res) => res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'),
}));

// Block password guessing: 10 failed logins per 15 minutes per IP
app.use('/api/auth/login', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please try again in 15 minutes.' },
}));
// General limit for the whole API
app.use('/api', rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down.' },
}));

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/villains', require('./routes/villains'));
app.use('/api/incidents', require('./routes/incidents'));
app.use('/api/stats', require('./routes/stats'));
app.use('/api', require('./routes/reports')); // /villains/:id/reports and /reports/:id

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, _next) => {
  if (err.status === 400 || err.status === 413) return res.status(err.status).json({ error: err.message });
  console.error(err);
  // 42703 = PostgreSQL "undefined column": the image_url migration has not been applied
  if (err.code === '42703') return res.status(500).json({ error: 'Database is missing the image_url column. Restart the server (or run: npm run db:init).' });
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Make sure the villains.image_url column exists (safe to run on every start),
// so image upload works even if "npm run db:init" was never re-run.
async function ensureSchema() {
  try {
    await pool.query('ALTER TABLE villains ADD COLUMN IF NOT EXISTS image_url TEXT');
  } catch (err) {
    console.error('Could not verify the database schema:', err.message);
  }
}

const PORT = process.env.PORT || 5000;
ensureSchema().finally(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});
