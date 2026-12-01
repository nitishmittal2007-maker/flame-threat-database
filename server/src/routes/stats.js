const router = require('express').Router();
const pool = require('../db');
const { requireAuth } = require('../middleware/auth');
const { wrap } = require('../utils');

// GET /api/stats -> numbers for the dashboard summary cards
router.get('/', requireAuth, wrap(async (_req, res) => {
  const [totals, levels] = await Promise.all([
    pool.query(`SELECT (SELECT COUNT(*) FROM villains)::int AS villains,
                       (SELECT COUNT(*) FROM incidents)::int AS incidents,
                       (SELECT COUNT(*) FROM reports)::int AS reports`),
    pool.query('SELECT threat_level, COUNT(*)::int AS count FROM villains GROUP BY threat_level'),
  ]);
  const byLevel = { Low: 0, Medium: 0, High: 0, Critical: 0 };
  levels.rows.forEach((r) => { byLevel[r.threat_level] = r.count; });
  res.json({ ...totals.rows[0], by_threat_level: byLevel });
}));

module.exports = router;
