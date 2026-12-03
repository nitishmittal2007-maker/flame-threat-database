const router = require('express').Router();
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { wrap, LEVELS, STATUSES } = require('../utils');
const { geocodeLocation } = require('../geocoder');

router.use(requireAuth);

const parseList = (val, allowed) => {
  if (!val) return [];
  return String(val)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => !allowed || allowed.includes(s));
};

// GET /api/map/records
// Query params: threat_level, type (villains,incidents,reports), status, report_type, date_from, date_to, q, limit
router.get('/records', wrap(async (req, res) => {
  const levels = parseList(req.query.threat_level, LEVELS);
  const types = parseList(req.query.type, ['villains', 'incidents', 'reports']);
  const statuses = parseList(req.query.status, STATUSES);
  const reportTypes = parseList(req.query.report_type, ['Sighting', 'Eyewitness']);
  const q = req.query.q ? String(req.query.q).trim() : '';
  const dateFrom = req.query.date_from ? new Date(req.query.date_from) : null;
  const dateTo = req.query.date_to ? new Date(req.query.date_to) : null;
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 500, 1), 1000);

  if (dateFrom && Number.isNaN(dateFrom.getTime())) {
    return res.status(400).json({ error: 'Invalid date_from' });
  }
  if (dateTo && Number.isNaN(dateTo.getTime())) {
    return res.status(400).json({ error: 'Invalid date_to' });
  }

  const includeVillains = types.length === 0 || types.includes('villains');
  const includeIncidents = types.length === 0 || types.includes('incidents');
  const includeReports = types.length === 0 || types.includes('reports');

  // 1. Villains query
  const vWhere = ['latitude IS NOT NULL', 'longitude IS NOT NULL'];
  const vParams = [];
  if (levels.length) {
    vParams.push(levels);
    vWhere.push(`threat_level = ANY($${vParams.length})`);
  }
  if (statuses.length) {
    vParams.push(statuses);
    vWhere.push(`status = ANY($${vParams.length})`);
  }
  if (q) {
    vParams.push(`%${q}%`);
    vWhere.push(`(last_known_location ILIKE $${vParams.length} OR name ILIKE $${vParams.length})`);
  }
  if (dateFrom) {
    vParams.push(dateFrom.toISOString());
    vWhere.push(`updated_at >= $${vParams.length}`);
  }
  if (dateTo) {
    vParams.push(dateTo.toISOString());
    vWhere.push(`updated_at <= $${vParams.length}`);
  }
  vParams.push(limit);

  const vSql = `
    SELECT id, name, aliases, threat_level, status, last_known_location, threat_reason,
           image_url, latitude, longitude, location_accuracy, location_source, updated_at
    FROM villains
    WHERE ${vWhere.join(' AND ')}
    ORDER BY CASE threat_level WHEN 'Critical' THEN 1 WHEN 'High' THEN 2 WHEN 'Medium' THEN 3 ELSE 4 END, updated_at DESC
    LIMIT $${vParams.length}
  `;

  // 2. Incidents query (single query with aggregated linked villains)
  const iWhere = ['i.latitude IS NOT NULL', 'i.longitude IS NOT NULL'];
  const iParams = [];
  if (q) {
    iParams.push(`%${q}%`);
    iWhere.push(`(i.location ILIKE $${iParams.length} OR i.title ILIKE $${iParams.length})`);
  }
  if (dateFrom) {
    iParams.push(dateFrom.toISOString());
    iWhere.push(`i.occurred_at >= $${iParams.length}`);
  }
  if (dateTo) {
    iParams.push(dateTo.toISOString());
    iWhere.push(`i.occurred_at <= $${iParams.length}`);
  }
  if (levels.length) {
    iParams.push(levels);
    iWhere.push(`EXISTS (
      SELECT 1 FROM villain_incidents vi2
      JOIN villains v2 ON v2.id = vi2.villain_id
      WHERE vi2.incident_id = i.id AND v2.threat_level = ANY($${iParams.length})
    )`);
  }
  if (statuses.length) {
    iParams.push(statuses);
    iWhere.push(`EXISTS (
      SELECT 1 FROM villain_incidents vi3
      JOIN villains v3 ON v3.id = vi3.villain_id
      WHERE vi3.incident_id = i.id AND v3.status = ANY($${iParams.length})
    )`);
  }
  iParams.push(limit);

  const iSql = `
    SELECT i.id, i.title, i.description, i.location, i.occurred_at,
           i.latitude, i.longitude, i.location_accuracy, i.location_source,
           COUNT(v.id)::int AS villain_count,
           COALESCE(
             json_agg(json_build_object('id', v.id, 'name', v.name, 'threat_level', v.threat_level, 'status', v.status))
             FILTER (WHERE v.id IS NOT NULL),
             '[]'::json
           ) AS linked_villains
    FROM incidents i
    LEFT JOIN villain_incidents vi ON vi.incident_id = i.id
    LEFT JOIN villains v ON v.id = vi.villain_id
    WHERE ${iWhere.join(' AND ')}
    GROUP BY i.id
    ORDER BY i.occurred_at DESC
    LIMIT $${iParams.length}
  `;

  // 3. Reports query
  const rWhere = ['r.latitude IS NOT NULL', 'r.longitude IS NOT NULL'];
  const rParams = [];
  if (reportTypes.length) {
    rParams.push(reportTypes);
    rWhere.push(`r.type = ANY($${rParams.length})`);
  }
  if (levels.length) {
    rParams.push(levels);
    rWhere.push(`v.threat_level = ANY($${rParams.length})`);
  }
  if (statuses.length) {
    rParams.push(statuses);
    rWhere.push(`v.status = ANY($${rParams.length})`);
  }
  if (q) {
    rParams.push(`%${q}%`);
    rWhere.push(`(r.location ILIKE $${rParams.length} OR v.name ILIKE $${rParams.length})`);
  }
  if (dateFrom) {
    rParams.push(dateFrom.toISOString());
    rWhere.push(`r.reported_at >= $${rParams.length}`);
  }
  if (dateTo) {
    rParams.push(dateTo.toISOString());
    rWhere.push(`r.reported_at <= $${rParams.length}`);
  }
  rParams.push(limit);

  const rSql = `
    SELECT r.id, r.villain_id, r.type, r.description, r.location, r.reported_at,
           r.latitude, r.longitude, r.location_accuracy, r.location_source,
           v.name AS villain_name, v.threat_level AS villain_threat_level, v.status AS villain_status
    FROM reports r
    JOIN villains v ON v.id = r.villain_id
    WHERE ${rWhere.join(' AND ')}
    ORDER BY r.reported_at DESC
    LIMIT $${rParams.length}
  `;

  // 4. Unmapped counts and records (so investigators know what still needs coordinates)
  const countsSql = `
    SELECT
      (SELECT COUNT(*)::int FROM villains WHERE latitude IS NULL OR longitude IS NULL) AS unmapped_villains,
      (SELECT COUNT(*)::int FROM incidents WHERE latitude IS NULL OR longitude IS NULL) AS unmapped_incidents,
      (SELECT COUNT(*)::int FROM reports WHERE latitude IS NULL OR longitude IS NULL) AS unmapped_reports
  `;

  const [vRes, iRes, rRes, cRes, uvRes, uiRes, urRes] = await Promise.all([
    includeVillains ? pool.query(vSql, vParams) : Promise.resolve({ rows: [] }),
    includeIncidents ? pool.query(iSql, iParams) : Promise.resolve({ rows: [] }),
    includeReports ? pool.query(rSql, rParams) : Promise.resolve({ rows: [] }),
    pool.query(countsSql),
    pool.query(`SELECT id, name, threat_level, status, last_known_location FROM villains WHERE latitude IS NULL OR longitude IS NULL ORDER BY updated_at DESC LIMIT 100`),
    pool.query(`SELECT id, title, location, occurred_at FROM incidents WHERE latitude IS NULL OR longitude IS NULL ORDER BY occurred_at DESC LIMIT 100`),
    pool.query(`SELECT r.id, r.villain_id, r.type, r.location, r.reported_at, v.name AS villain_name FROM reports r JOIN villains v ON v.id = r.villain_id WHERE r.latitude IS NULL OR r.longitude IS NULL ORDER BY r.reported_at DESC LIMIT 100`),
  ]);

  const uc = cRes.rows[0];
  res.json({
    villains: vRes.rows,
    incidents: iRes.rows,
    reports: rRes.rows,
    unmapped: {
      villains: uvRes.rows,
      incidents: uiRes.rows,
      reports: urRes.rows,
    },
    counts: {
      mapped_villains: vRes.rows.length,
      mapped_incidents: iRes.rows.length,
      mapped_reports: rRes.rows.length,
      critical_villains: vRes.rows.filter((v) => v.threat_level === 'Critical').length,
      unmapped_villains: uc.unmapped_villains,
      unmapped_incidents: uc.unmapped_incidents,
      unmapped_reports: uc.unmapped_reports,
      total_unmapped: uc.unmapped_villains + uc.unmapped_incidents + uc.unmapped_reports,
    },
  });
}));

// POST /api/map/geocode-unmapped
// Automatically resolves coordinates for existing unmapped records that have a text location.
router.post('/geocode-unmapped', wrap(async (_req, res) => {
  const [uv, ui, ur] = await Promise.all([
    pool.query(`SELECT id, last_known_location AS loc FROM villains WHERE (latitude IS NULL OR longitude IS NULL) AND COALESCE(TRIM(last_known_location), '') <> '' LIMIT 25`),
    pool.query(`SELECT id, location AS loc FROM incidents WHERE (latitude IS NULL OR longitude IS NULL) AND COALESCE(TRIM(location), '') <> '' LIMIT 25`),
    pool.query(`SELECT id, location AS loc FROM reports WHERE (latitude IS NULL OR longitude IS NULL) AND COALESCE(TRIM(location), '') <> '' LIMIT 25`),
  ]);

  let updated = 0;
  const targets = [
    ...uv.rows.map((r) => ({ table: 'villains', id: r.id, loc: r.loc })),
    ...ui.rows.map((r) => ({ table: 'incidents', id: r.id, loc: r.loc })),
    ...ur.rows.map((r) => ({ table: 'reports', id: r.id, loc: r.loc })),
  ];

  for (const item of targets) {
    const coords = await geocodeLocation(item.loc);
    if (!coords) continue;
    await pool.query(
      `UPDATE ${item.table}
       SET latitude = $1, longitude = $2, location_accuracy = $3, location_source = $4
       WHERE id = $5 AND latitude IS NULL`,
      [coords.latitude, coords.longitude, coords.location_accuracy, coords.location_source, item.id]
    );
    updated += 1;
  }

  res.json({ attempted: targets.length, updated });
}));

module.exports = router;
