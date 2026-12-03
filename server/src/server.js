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
  immutable: true,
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
// Rate limit Google Sign-In and one-time account linking
app.use('/api/auth/google', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many Google authentication attempts. Please try again in 15 minutes.' },
}));
app.use('/api/auth/google/link', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many account-linking attempts. Please try again in 15 minutes.' },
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
app.use('/api/map', require('./routes/map'));
app.use('/api', require('./routes/reports')); // /villains/:id/reports and /reports/:id

app.use((_req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, _req, res, _next) => {
  if (err.status === 400 || err.status === 413) return res.status(err.status).json({ error: err.message });
  console.error(err);
  // 42703 = PostgreSQL "undefined column": the image_url migration has not been applied
  if (err.code === '42703') return res.status(500).json({ error: 'Database is missing the image_url column. Restart the server (or run: npm run db:init).' });
  res.status(500).json({ error: 'Something went wrong on the server' });
});

// Make sure schema migrations exist (safe to run on every start),
// so image upload and Google Sign-In work even if "npm run db:init" was never re-run.
async function ensureSchema() {
  try {
    await pool.query('ALTER TABLE villains ADD COLUMN IF NOT EXISTS image_url TEXT');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub TEXT UNIQUE');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT');
    await pool.query('ALTER TABLE users ADD COLUMN IF NOT EXISTS google_linked_at TIMESTAMPTZ');

    for (const tbl of ['villains', 'incidents', 'reports']) {
      await pool.query(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS latitude DOUBLE PRECISION`);
      await pool.query(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS longitude DOUBLE PRECISION`);
      await pool.query(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS location_accuracy VARCHAR(20)`);
      await pool.query(`ALTER TABLE ${tbl} ADD COLUMN IF NOT EXISTS location_source VARCHAR(30)`);
    }

    await pool.query(`
      DO $$
      DECLARE tbl TEXT;
      BEGIN
        FOREACH tbl IN ARRAY ARRAY['villains', 'incidents', 'reports'] LOOP
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_coords_pair_chk') THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK ((latitude IS NULL) = (longitude IS NULL))', tbl, tbl || '_coords_pair_chk');
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_lat_range_chk') THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90))', tbl, tbl || '_lat_range_chk');
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_lng_range_chk') THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180))', tbl, tbl || '_lng_range_chk');
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_loc_accuracy_chk') THEN
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (location_accuracy IS NULL OR location_accuracy IN (''exact'', ''approximate'', ''area''))', tbl, tbl || '_loc_accuracy_chk');
          END IF;
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = tbl || '_loc_source_v2_chk') THEN
            EXECUTE format('ALTER TABLE %I DROP CONSTRAINT IF EXISTS %I', tbl, tbl || '_loc_source_chk');
            EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (location_source IS NULL OR location_source IN (''manual'', ''map_picker'', ''auto_geocode''))', tbl, tbl || '_loc_source_v2_chk');
          END IF;
        END LOOP;
      END $$;
    `);

    await pool.query('CREATE INDEX IF NOT EXISTS idx_villains_coords ON villains(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_incidents_coords ON incidents(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL');
    await pool.query('CREATE INDEX IF NOT EXISTS idx_reports_coords ON reports(latitude, longitude) WHERE latitude IS NOT NULL AND longitude IS NOT NULL');
  } catch (err) {
    console.error('Could not verify the database schema:', err.message);
  }
}

const PORT = process.env.PORT || 5000;
ensureSchema().finally(() => {
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
});
