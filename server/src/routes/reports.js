const router = require('express').Router();
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkId, parseLocationFields } = require('../middleware/validate');
const { wrap } = require('../utils');
const { geocodeLocation } = require('../geocoder');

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

// POST /api/villains/:id/reports  { type, description, location, reported_at, latitude, longitude, location_accuracy, location_source }
router.post('/villains/:id/reports', wrap(async (req, res) => {
  const { type, description, location, reported_at } = req.body;
  if (!['Sighting', 'Eyewitness'].includes(type)) return res.status(400).json({ error: 'Type must be Sighting or Eyewitness' });
  if (!description) return res.status(400).json({ error: 'Description is required' });

  let loc = parseLocationFields(req.body);
  if (loc.error) return res.status(400).json({ error: loc.error });

  const exists = await pool.query('SELECT 1 FROM villains WHERE id = $1', [req.params.id]);
  if (!exists.rowCount) return res.status(404).json({ error: 'Villain not found' });

  if (loc.latitude === null && location && String(location).trim()) {
    const auto = await geocodeLocation(location);
    if (auto) loc = { ...loc, ...auto };
  }

  const { rows } = await pool.query(
    `INSERT INTO reports (villain_id, type, description, location, reported_at, created_by,
                          latitude, longitude, location_accuracy, location_source)
     VALUES ($1,$2,$3,$4,COALESCE($5, now()),$6,$7,$8,$9,$10) RETURNING *`,
    [req.params.id, type, description, location || null, reported_at || null, req.user.id,
     loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
  );
  res.status(201).json(rows[0]);
}));

// PUT /api/reports/:id  (update location / coordinates or report details)
router.put('/reports/:id', wrap(async (req, res) => {
  const { type, description, location, reported_at } = req.body;
  if (type && !['Sighting', 'Eyewitness'].includes(type)) {
    return res.status(400).json({ error: 'Type must be Sighting or Eyewitness' });
  }
  let loc = parseLocationFields(req.body);
  if (loc.error) return res.status(400).json({ error: loc.error });

  const current = (await pool.query('SELECT location, latitude FROM reports WHERE id = $1', [req.params.id])).rows[0];
  if (!current) return res.status(404).json({ error: 'Report not found' });

  if (!loc.clearCoords && loc.latitude === null && location !== undefined) {
    const nextLoc = String(location || '').trim();
    const prevLoc = String(current.location || '').trim();
    if (nextLoc && (nextLoc !== prevLoc || current.latitude === null)) {
      const auto = await geocodeLocation(nextLoc);
      if (auto) loc = { ...loc, ...auto };
    }
  }

  const { rows } = await pool.query(
    `UPDATE reports SET
       type = COALESCE($1, type),
       description = COALESCE($2, description),
       location = COALESCE($3, location),
       reported_at = COALESCE($4, reported_at),
       latitude = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($7, latitude) END,
       longitude = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($8, longitude) END,
       location_accuracy = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($9, location_accuracy) END,
       location_source = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($10, location_source) END
     WHERE id = $5 RETURNING *`,
    [type || null, description || null, location || null, reported_at || null,
     req.params.id, loc.clearCoords, loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Report not found' });
  res.json(rows[0]);
}));

// DELETE /api/reports/:id  (administrator only)
router.delete('/reports/:id', requireRole('administrator'), wrap(async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM reports WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Report not found' });
  res.status(204).end();
}));

module.exports = router;
