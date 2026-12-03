const router = require('express').Router();
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, hashPassword, verifyPassword } = require('../utils');
const { verifyGoogleIdToken } = require('../googleAuth');

const GOOGLE_REJECT_MSG = 'Google Sign-In is restricted to authorized administrators';

function issueSession(user) {
  const payload = { id: user.id, name: user.name, role: user.role };
  const token = jwt.sign(payload, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '8h',
  });
  return {
    token,
    user: {
      ...payload,
      email: user.email,
      ...(user.avatar_url ? { avatar_url: user.avatar_url } : {}),
    },
  };
}

// POST /api/auth/login  { email, password } -> { token, user }
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  res.json(issueSession(user));
}));

// POST /api/auth/google  { credential } -> { token, user } | { requiresLinking: true, email }
router.post('/google', wrap(async (req, res) => {
  const { credential } = req.body || {};
  let googleUser;
  try {
    googleUser = await verifyGoogleIdToken(credential);
  } catch (err) {
    return res.status(err.status || 401).json({ error: err.message });
  }

  // 1. Check if this Google subject is already linked
  const bySub = await pool.query(
    'SELECT id, name, email, role, google_sub, avatar_url FROM users WHERE google_sub = $1',
    [googleUser.sub]
  );
  if (bySub.rows[0]) {
    const user = bySub.rows[0];
    if (user.role !== 'administrator') {
      return res.status(403).json({ error: GOOGLE_REJECT_MSG });
    }
    return res.json(issueSession(user));
  }

  // 2. Not linked by sub yet: check if an existing administrator matches the verified email
  const byEmail = await pool.query(
    'SELECT id, name, email, role, google_sub FROM users WHERE LOWER(email) = $1',
    [googleUser.email]
  );
  const candidate = byEmail.rows[0];
  if (!candidate || candidate.role !== 'administrator') {
    return res.status(403).json({ error: GOOGLE_REJECT_MSG });
  }

  // Account already linked to a different Google subject
  if (candidate.google_sub) {
    return res.status(403).json({ error: GOOGLE_REJECT_MSG });
  }

  // Existing administrator needs one-time password confirmation to link Google
  return res.json({
    requiresLinking: true,
    email: candidate.email,
  });
}));

// POST /api/auth/google/link  { credential, password } -> { token, user }
router.post('/google/link', wrap(async (req, res) => {
  const { credential, password } = req.body || {};
  if (typeof password !== 'string' || !password) {
    return res.status(400).json({ error: 'Application password is required to link your Google account' });
  }

  let googleUser;
  try {
    googleUser = await verifyGoogleIdToken(credential);
  } catch (err) {
    return res.status(err.status || 401).json({ error: err.message });
  }

  const { rows } = await pool.query(
    'SELECT id, name, email, password_hash, role, google_sub FROM users WHERE LOWER(email) = $1',
    [googleUser.email]
  );
  const user = rows[0];

  if (!user || user.role !== 'administrator') {
    return res.status(403).json({ error: GOOGLE_REJECT_MSG });
  }

  if (!verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid password' });
  }

  if (user.email.toLowerCase() !== googleUser.email) {
    return res.status(403).json({ error: GOOGLE_REJECT_MSG });
  }

  if (user.google_sub && user.google_sub !== googleUser.sub) {
    return res.status(409).json({ error: 'This administrator account is already linked to another Google identity' });
  }

  try {
    const updated = await pool.query(
      `UPDATE users
       SET google_sub = $1,
           avatar_url = $2,
           google_linked_at = now()
       WHERE id = $3
         AND role = 'administrator'
         AND google_sub IS NULL
         AND LOWER(email) = $4
       RETURNING id, name, email, role, avatar_url`,
      [googleUser.sub, googleUser.picture, user.id, googleUser.email]
    );

    if (!updated.rows[0]) {
      return res.status(409).json({ error: 'Account could not be linked. Please try signing in again.' });
    }

    return res.json(issueSession(updated.rows[0]));
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'This Google account is already linked to another user' });
    }
    throw err;
  }
}));

// GET /api/auth/me
router.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT id, name, email, role, avatar_url FROM users WHERE id = $1', [req.user.id]);
  if (!rows[0]) return res.status(404).json({ error: 'User not found' });
  res.json(rows[0]);
}));

// POST /api/auth/register  (administrator only) { name, email, password, role }
router.post('/register', requireAuth, requireRole('administrator'), wrap(async (req, res) => {
  const { name, email, password, role = 'analyst' } = req.body;
  if (!name || !email || !password || password.length < 8) {
    return res.status(400).json({ error: 'Name, email and a password of 8+ characters are required' });
  }
  if (!['analyst', 'administrator'].includes(role)) return res.status(400).json({ error: 'Invalid role' });

  try {
    const { rows } = await pool.query(
      'INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id, name, email, role',
      [name, email.toLowerCase(), hashPassword(password), role]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already registered' });
    throw err;
  }
}));

// GET /api/auth/users  (administrator only)
router.get('/users', requireAuth, requireRole('administrator'), wrap(async (_req, res) => {
  const { rows } = await pool.query('SELECT id, name, email, role, created_at FROM users ORDER BY id');
  res.json(rows);
}));

module.exports = router;
