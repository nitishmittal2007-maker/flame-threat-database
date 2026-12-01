const router = require('express').Router();
const jwt = require('jsonwebtoken');
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { wrap, hashPassword, verifyPassword } = require('../utils');

// POST /api/auth/login  { email, password } -> { token, user }
router.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
  const user = rows[0];
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const payload = { id: user.id, name: user.name, role: user.role };
  const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ token, user: { ...payload, email: user.email } });
}));

// GET /api/auth/me
router.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user.id]);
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
