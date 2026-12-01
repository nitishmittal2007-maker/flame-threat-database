const router = require('express').Router();
const pool = require('../db');
const { requireAuth, requireRole } = require('../middleware/auth');
const { checkId } = require('../middleware/validate');
const { wrap, toArray, LEVELS, STATUSES } = require('../utils');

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
router.post('/', wrap(async (req, res) => {
  const { name, aliases, abilities, affiliations, last_known_location, status = 'Unknown',
          threat_level = 'Low', threat_reason } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  if (!STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of ${STATUSES.join(', ')}` });
  if (!LEVELS.includes(threat_level)) return res.status(400).json({ error: `Threat level must be one of ${LEVELS.join(', ')}` });
  if (!threat_reason) return res.status(400).json({ error: 'A reason for the threat level is required' });

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      `INSERT INTO villains (name, aliases, abilities, affiliations, last_known_location, status,
                             threat_level, threat_reason, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [name, toArray(aliases), toArray(abilities), toArray(affiliations), last_known_location || null,
       status, threat_level, threat_reason, req.user.id]
    );
    await client.query(
      'INSERT INTO threat_history (villain_id, level, reason, changed_by) VALUES ($1,$2,$3,$4)',
      [rows[0].id, threat_level, threat_reason, req.user.id]
    );
    await client.query('COMMIT');
    res.status(201).json(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}));

// PUT /api/villains/:id  (profile fields; threat level has its own endpoint)
router.put('/:id', wrap(async (req, res) => {
  const { name, aliases, abilities, affiliations, last_known_location, status } = req.body;
  if (status && !STATUSES.includes(status)) return res.status(400).json({ error: `Status must be one of ${STATUSES.join(', ')}` });

  const { rows } = await pool.query(
    `UPDATE villains SET
       name = COALESCE($1, name),
       aliases = COALESCE($2, aliases),
       abilities = COALESCE($3, abilities),
       affiliations = COALESCE($4, affiliations),
       last_known_location = COALESCE($5, last_known_location),
       status = COALESCE($6, status),
       updated_at = now()
     WHERE id = $7 RETURNING *`,
    [name || null,
     aliases !== undefined ? toArray(aliases) : null,
     abilities !== undefined ? toArray(abilities) : null,
     affiliations !== undefined ? toArray(affiliations) : null,
     last_known_location || null, status || null, req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ error: 'Villain not found' });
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
  const { rowCount } = await pool.query('DELETE FROM villains WHERE id = $1', [req.params.id]);
  if (!rowCount) return res.status(404).json({ error: 'Villain not found' });
  res.status(204).end();
}));

module.exports = router;
