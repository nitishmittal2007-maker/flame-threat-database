const MAX_INT = 2147483647; // PostgreSQL INT limit

const isId = (v) => /^\d+$/.test(String(v)) && Number(v) > 0 && Number(v) <= MAX_INT;

// Use with router.param('id', checkId) so bad ids get a clean 400, not a database error
function checkId(_req, res, next, value) {
  if (!isId(value)) return res.status(400).json({ error: 'Invalid id' });
  next();
}

module.exports = { isId, checkId };
