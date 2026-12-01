const crypto = require('crypto');

// Wrap async route handlers so errors reach the error middleware
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Password hashing with Node's built-in scrypt (no extra dependency)
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(hash, 'hex');
  return candidate.length === original.length && crypto.timingSafeEqual(candidate, original);
}

// Accept an array or a comma-separated string, return a clean array
function toArray(value) {
  if (Array.isArray(value)) return value.map((v) => String(v).trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((v) => v.trim()).filter(Boolean);
  return [];
}

const LEVELS = ['Low', 'Medium', 'High', 'Critical'];
const STATUSES = ['Active', 'Captured', 'Missing', 'Unknown'];

module.exports = { wrap, hashPassword, verifyPassword, toArray, LEVELS, STATUSES };
