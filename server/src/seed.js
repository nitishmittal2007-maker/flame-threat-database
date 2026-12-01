require('dotenv').config();
const pool = require('./db');
const { hashPassword } = require('./utils');

(async () => {
  try {
    const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
    if (!ADMIN_EMAIL || !ADMIN_PASSWORD) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD in .env');

    await pool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'administrator')
       ON CONFLICT (email) DO NOTHING`,
      [ADMIN_NAME || 'Admin', ADMIN_EMAIL.toLowerCase(), hashPassword(ADMIN_PASSWORD)]
    );
    console.log(`Administrator ready: ${ADMIN_EMAIL}`);
  } catch (err) {
    console.error('Seed failed:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
