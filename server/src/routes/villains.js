const router = require('express').Router();
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkId, parseLocationFields } = require('../middleware/validate');
const { villainImage, acceptedImageUrl, removeImageFile, discardUpload } = require('../middleware/upload');
const { wrap, toArray, LEVELS, STATUSES } = require('../utils');
const { geocodeLocation } = require('../geocoder');

router.use(requireAuth);
router.param('id', checkId);

const LEVEL_ORDER = `CASE threat_level WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END`;

// GET /api/villains?q=&level=&status=&location=
// q searches name, aliases, abilities and last known location
router.get('/', wrap(async (req, res) => {
  const { q, level, status, location } = req.query;
  const where = [];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    const p = `$${params.length}`;
    where.push(`(name ILIKE ${p} OR array_to_string(aliases, ' ') ILIKE ${p}
                 OR array_to_string(abilities, ' ') ILIKE ${p} OR last_known_location ILIKE ${p})`);
  }
  if (level) { params.push(level); where.push(`threat_level = $${params.length}`); }
  if (status) { params.push(status); where.push(`status = $${params.length}`); }
  if (location) { params.push(`%${location}%`); where.push(`last_known_location ILIKE $${params.length}`); }

  const sql = `SELECT * FROM villains ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
               ORDER BY ${LEVEL_ORDER}, updated_at DESC`;
  const { rows } = await pool.query(sql, params);
  res.json(rows);
}));

// GET /api/villains/:id  -> full profile with history
router.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const villain = (await pool.query('SELECT * FROM villains WHERE id = $1', [id])).rows[0];
  if (!villain) return res.status(404).json({ error: 'Villain not found' });

  const [threatHistory, reports, incidents] = await Promise.all([
    pool.query(`SELECT h.*, u.name AS changed_by_name FROM threat_history h
                LEFT JOIN users u ON u.id = h.changed_by WHERE villain_id = $1 ORDER BY changed_at DESC`, [id]),
    pool.query(`SELECT r.*, u.name AS created_by_name FROM reports r
                LEFT JOIN users u ON u.id = r.created_by WHERE villain_id = $1 ORDER BY reported_at DESC`, [id]),
    pool.query(`SELECT i.* FROM incidents i JOIN villain_incidents vi ON vi.incident_id = i.id
                WHERE vi.villain_id = $1 ORDER BY i.occurred_at DESC`, [id]),
  ]);

  res.json({
    ...villain,
    threat_history: threatHistory.rows,
    reports: reports.rows,
    incidents: incidents.rows,
  });
}));

// POST /api/villains
// JSON body, or multipart/form-data with an optional "image" file (JPG, PNG or WEBP, max 5 MB)
router.post('/', villainImage, wrap(async (req, res) => {
  const { name, aliases, abilities, affiliations, last_known_location, status = 'Unknown',
          threat_level = 'Low', threat_reason } = req.body;
  const reject = (msg) => { discardUpload(req); return res.status(400).json({ error: msg }); };
  if (!name) return reject('Name is required');
  if (!STATUSES.includes(status)) return reject(`Status must be one of ${STATUSES.join(', ')}`);
  if (!LEVELS.includes(threat_level)) return reject(`Threat level must be one of ${LEVELS.join(', ')}`);
  if (!threat_reason) return reject('A reason for the threat level is required');
  let loc = parseLocationFields(req.body);
  if (loc.error) return reject(loc.error);

  if (loc.latitude === null && last_known_location && String(last_known_location).trim()) {
    const auto = await geocodeLocation(last_known_location);
    if (auto) loc = { ...loc, ...auto };
  }

  const imageUrl = acceptedImageUrl(req.file); // null when no image was sent
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO villains (name, aliases, abilities, affiliations, last_known_location, status,
                             threat_level, threat_reason, created_by, image_url,
                             latitude, longitude, location_accuracy, location_source)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`,
      [name, toArray(aliases), toArray(abilities), toArray(affiliations), last_known_location || null,
       status, threat_level, threat_reason, req.user.id, imageUrl,
       loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
    );
    await client.query(
      'INSERT INTO threat_history (villain_id, level, reason, changed_by) VALUES ($1,$2,$3,$4)',
      [rows[0].id, threat_level, threat_reason, req.user.id]
    );
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    removeImageFile(imageUrl);
    throw err;
  } finally {
    client.release();
  }
}));

// PUT /api/villains/:id  (profile fields; threat level has its own endpoint)
// Optional "image" file replaces the current image; remove_image=true clears it.
router.put('/:id', villainImage, wrap(async (req, res) => {
  const { name, aliases, abilities, affiliations, last_known_location, status, remove_image } = req.body;
  if (status && !STATUSES.includes(status)) {
    discardUpload(req);
    return res.status(400).json({ error: `Status must be one of ${STATUSES.join(', ')}` });
  }
  let loc = parseLocationFields(req.body);
  if (loc.error) {
    discardUpload(req);
    return res.status(400).json({ error: loc.error });
  }
  const current = (await pool.query('SELECT image_url, last_known_location, latitude FROM villains WHERE id = $1', [req.params.id])).rows[0];
  if (!current) {
    discardUpload(req);
    return res.status(404).json({ error: 'Villain not found' });
  }

  if (!loc.clearCoords && loc.latitude === null && last_known_location !== undefined) {
    const nextLoc = String(last_known_location || '').trim();
    const prevLoc = String(current.last_known_location || '').trim();
    if (nextLoc && (nextLoc !== prevLoc || current.latitude === null)) {
      const auto = await geocodeLocation(nextLoc);
      if (auto) loc = { ...loc, ...auto };
    }
  }

  const newUrl = acceptedImageUrl(req.file);
  const clearImage = !newUrl && (remove_image === true || remove_image === 'true');
  let rows;
  try {
    ({ rows } = await pool.query(
      `UPDATE villains SET
         name = COALESCE($1, name),
         aliases = COALESCE($2, aliases),
         abilities = COALESCE($3, abilities),
         affiliations = COALESCE($4, affiliations),
         last_known_location = COALESCE($5, last_known_location),
         status = COALESCE($6, status),
         image_url = CASE WHEN $8::boolean THEN NULL ELSE COALESCE($9, image_url) END,
         latitude = CASE WHEN $10::boolean THEN NULL ELSE COALESCE($11, latitude) END,
         longitude = CASE WHEN $10::boolean THEN NULL ELSE COALESCE($12, longitude) END,
         location_accuracy = CASE WHEN $10::boolean THEN NULL ELSE COALESCE($13, location_accuracy) END,
         location_source = CASE WHEN $10::boolean THEN NULL ELSE COALESCE($14, location_source) END,
         updated_at = now()
       WHERE id = $7 RETURNING *`,
      [name || null,
       aliases !== undefined ? toArray(aliases) : null,
       abilities !== undefined ? toArray(abilities) : null,
       affiliations !== undefined ? toArray(affiliations) : null,
       last_known_location || null, status || null, req.params.id, clearImage, newUrl,
       loc.clearCoords, loc.latitude, loc.longitude, loc.location_accuracy, loc.location_source]
    ));
  } catch (err) {
    removeImageFile(newUrl);
    throw err;
  }
  if (newUrl || clearImage) removeImageFile(current.image_url); // old file no longer used
  res.json(rows[0]);
}));

// PUT /api/villains/:id/threat  { level, reason }
router.put('/:id/threat', wrap(async (req, res) => {
  const { level, reason } = req.body;
  if (!LEVELS.includes(level)) return res.status(400).json({ error: `Level must be one of ${LEVELS.join(', ')}` });
  if (!reason || !reason.trim()) return res.status(400).json({ error: 'A reason is required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'UPDATE villains SET threat_level = $1, threat_reason = $2, updated_at = now() WHERE id = $3 RETURNING *',
      [level, reason.trim(), req.params.id]
    );
    if (!rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Villain not found' });
    }
    await client.query(
      'INSERT INTO threat_history (villain_id, level, reason, changed_by) VALUES ($1,$2,$3,$4)',
      [req.params.id, level, reason.trim(), req.user.id]
    );
    await client.query('COMMIT');
    res.json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// DELETE /api/villains/:id  (administrator only)
router.delete('/:id', requireRole('administrator'), wrap(async (req, res) => {
  const { rows } = await pool.query('DELETE FROM villains WHERE id = $1 RETURNING image_url', [req.params.id]);
  if (!rows[0]) return res.status(404).json({ error: 'Villain not found' });
  removeImageFile(rows[0].image_url);
  res.status(204).end();
}));

module.exports = router;
