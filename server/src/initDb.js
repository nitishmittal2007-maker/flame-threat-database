require('dotenv').config();
const fs = require('fs');
const path = require('path');
const pool = require('./db');

(async () => {
  try {
    await pool.query(fs.readFileSync(path.join(__dirname, '..', 'schema.sql'), 'utf8'));
    console.log('Database tables created');
  } catch (err) {
    console.error('Failed to create tables:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
