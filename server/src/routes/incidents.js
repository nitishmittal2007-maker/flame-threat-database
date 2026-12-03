const router = require('express').Router();
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkId, isId, parseLocationFields } = require('../middleware/validate');
const { wrap } = require('../utils');
const { geocodeLocation } = require('../geocoder');

router.use(requireAuth);
router.param('id', checkId);
router.param('villainId', checkId);

// GET /api/incidents?q=   (includes how many villains are linked)
router.get('/', wrap(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.q) {
    params.push(`%${req.query.q}%`);
    where = 'WHERE i.title ILIKE $1 OR i.description ILIKE $1 OR i.location ILIKE $1';
  }
  const { rows } = await pool.query(
    `SELECT i.*, COUNT(vi.villain_id)::int AS villain_count
     FROM incidents i LEFT JOIN villain_incidents vi ON vi.incident_id = i.id
     ${where} GROUP BY i.id ORDER BY i.occurred_at DESC`,
    params
  );
  res.json(rows);
}));

// GET /api/incidents/:id  -> incident with the villains involved
router.get('/:id', wrap(async (req, res) => {
  const incident = (await pool.query('SELECT * FROM incidents WHERE id = $1', [req.params.id])).rows[0];
  if (!incident) return res.status(404).json({ error: 'Incident not found' });
  const villains = await pool.query(
    `SELECT v.id, v.name, v.threat_level, v.status, v.image_url FROM villains v
     JOIN villain_incidents vi ON vi.villain_id = v.id WHERE vi.incident_id = $1`,
    [req.params.id]
  );
  res.json({ ...incident, villains: villains.rows });
}));

// POST /api/incidents  { title, description, location, occurred_at, villain_ids: [], latitude, longitude, location_accuracy, location_source }
router.post('/', wrap(async (req, res) => {
  const { title, description, location, occurred_at, villain_ids = [] } = req.body;
  if (!title) return res.status(400).json({ error: 'Title is required' });
  if (!Array.isArray(villain_ids) || !villain_ids.every(isId)) {
    return res.status(400).json({ error: 'villain_ids must be an array of valid ids' });
  }
  let loc = parseLocationFields(req.body);
  if (loc.error) return res.status(400).json({ error: loc.error });

  if (loc.latitude === null && location && String(location).trim()) {
    const auto = await geocodeLocation(location);
    if (auto) loc = { ...loc, ...auto };
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO incidents (title, description, location, occurred_at, created_by,
                              latitude, longitude, location_accuracy, location_source)
       VALUES ($1,$2,$3,COALESCE($4, now()),$5,$6,$7,$8,$9) RETURNING *`,
      [title, description || null, location || null, occurred_at || null, req.user.id,
       loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
    );
    for (const vid of villain_ids) {
      await client.query(
        'INSERT INTO villain_incidents (villain_id, incident_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
        [vid, rows[0].id]
      );
    }
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23503') return res.status(400).json({ error: 'One of the villain ids does not exist' });
    throw err;
  } finally {
    client.release();
  }
}));

// PUT /api/incidents/:id
router.put('/:id', wrap(async (req, res) => {
  const { title, description, location, occurred_at } = req.body;
  let loc = parseLocationFields(req.body);
  if (loc.error) return res.status(400).json({ error: loc.error });

  const current = (await pool.query('SELECT location, latitude FROM incidents WHERE id = $1', [req.params.id])).rows[0];
  if (!current) return res.status(404).json({ error: 'Incident not found' });

  if (!loc.clearCoords && loc.latitude === null && location !== undefined) {
    const nextLoc = String(location || '').trim();
    const prevLoc = String(current.location || '').trim();
    if (nextLoc && (nextLoc !== prevLoc || current.latitude === null)) {
      const auto = await geocodeLocation(nextLoc);
      if (auto) loc = { ...loc, ...auto };
    }
  }

  const { rows } = await pool.query(
    `UPDATE incidents SET
       title = COALESCE($1, title),
       description = COALESCE($2, description),
       location = COALESCE($3, location),
       occurred_at = COALESCE($4, occurred_at),
       latitude = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($7, latitude) END,
       longitude = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($8, longitude) END,
       location_accuracy = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($9, location_accuracy) END,
       location_source = CASE WHEN $6::boolean THEN NULL ELSE COALESCE($10, location_source) END
     WHERE id = $5 RETURNING *`,
    [title || null, description !== undefined ? (description || null) : null, location || null, occurred_at || null,
     req.params.id, loc.clearCoords, loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Incident not found' });
  res.json(rows[0]);
}));

// POST /api/incidents/:id/villains  { villain_id }  -> link a villain
router.post('/:id/villains', wrap(async (req, res) => {
  const { villain_id } = req.body;
  if (!isId(villain_id)) return res.status(400).json({ error: 'A valid villain_id is required' });
  try {
    await pool.query(
      'INSERT INTO villain_incidents (villain_id, incident_id) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [villain_id, req.params.id]
    );
    res.status(201).json({ linked: true });
  } catch (err) {
    if (err.code === '23503') return res.status(404).json({ error: 'Villain or incident not found' });
    throw err;
  }
}));

// DELETE /api/incidents/:id/villains/:villainId  -> unlink
router.delete('/:id/villains/:villainId', wrap(async (req, res) => {
  await pool.query('DELETE FROM villain_incidents WHERE incident_id = $1 AND villain_id = $2',
    [req.params.id, req.params.villainId]);
  res.status(204).end();
}));

// DELETE /api/incidents/:id  (administrator only)
router.delete('/:id', requireRole('administrator'), wrap(async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM incidents WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Incident not found' });
  res.status(204).end();
}));

module.exports = router;
