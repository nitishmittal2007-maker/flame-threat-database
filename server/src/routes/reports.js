const router = require('express').Router();
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkId } = require('../middleware/validate');
const { wrap } = require('../utils');

router.use(requireAuth);
router.param('id', checkId);

// GET /api/villains/:id/reports
router.get('/villains/:id/reports', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT r.*, u.name AS created_by_name FROM reports r
     LEFT JOIN users u ON u.id = r.created_by WHERE villain_id = $1 ORDER BY reported_at DESC`,
    [req.params.id]
  );
  res.json(rows);
}));

// POST /api/villains/:id/reports  { type, description, location, reported_at }
router.post('/villains/:id/reports', wrap(async (req, res) => {
  const { type, description, location, reported_at } = req.body;
  if (!['Sighting', 'Eyewitness'].includes(type)) return res.status(400).json({ error: 'Type must be Sighting or Eyewitness' });
  if (!description) return res.status(400).json({ error: 'Description is required' });

  const exists = await pool.query('SELECT 1 FROM villains WHERE id = $1', [req.params.id]);
  if (!exists.rowCount) return res.status(404).json({ error: 'Villain not found' });

  const { rows } = await pool.query(
    `INSERT INTO reports (villain_id, type, description, location, reported_at, created_by)
     VALUES ($1,$2,$3,$4,COALESCE($5, now()),$6) RETURNING *`,
    [req.params.id, type, description, location || null, reported_at || null, req.user.id]
  );
  res.status(201).json(rows[0]);
}));

// DELETE /api/reports/:id  (administrator only)
router.delete('/reports/:id', requireRole('administrator'), wrap(async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM reports WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Report not found' });
  res.status(204).end();
}));

module.exports = router;
