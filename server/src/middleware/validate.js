const MAX_INT = 2147483647; // PostgreSQL INT limit

const isId = (v) => /^\d+$/.test(String(v)) && Number(v) > 0 && Number(v) <= MAX_INT;

// Use with router.param('id', checkId) so bad ids get a clean 400, not a database error
function checkId(_req, res, next, value) {
  if (!isId(value)) return res.status(400).json({ error: 'Invalid id' });
  next();
}

const LOCATION_ACCURACIES = ['exact', 'approximate', 'area'];
const LOCATION_SOURCES = ['manual', 'map_picker', 'auto_geocode'];

/**
 * Parses and validates optional geographical coordinates and metadata from request bodies.
 * Handles both JSON (null/number) and multipart/form-data (string/empty string).
 * Returns { error } or { latitude, longitude, location_accuracy, location_source, clearCoords }.
 */
function parseLocationFields(body = {}) {
  const rawLat = body.latitude;
  const rawLng = body.longitude;
  const clearCoords = body.clear_coordinates === true || body.clear_coordinates === 'true';

  if (clearCoords) {
    return { latitude: null, longitude: null, location_accuracy: null, location_source: null, clearCoords: true };
  }

  const hasLat = rawLat !== undefined && rawLat !== null && rawLat !== '';
  const hasLng = rawLng !== undefined && rawLng !== null && rawLng !== '';

  if (hasLat !== hasLng) {
    return { error: 'Both latitude and longitude must be provided together' };
  }

  let latitude = null;
  let longitude = null;
  if (hasLat && hasLng) {
    latitude = Number(rawLat);
    longitude = Number(rawLng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return { error: 'Latitude must be a number between -90 and 90' };
    }
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return { error: 'Longitude must be a number between -180 and 180' };
    }
  }

  let location_accuracy = body.location_accuracy || null;
  if (location_accuracy === '') location_accuracy = null;
  if (location_accuracy && !LOCATION_ACCURACIES.includes(location_accuracy)) {
    return { error: `location_accuracy must be one of ${LOCATION_ACCURACIES.join(', ')}` };
  }

  let location_source = body.location_source || null;
  if (location_source === '') location_source = null;
  if (location_source && !LOCATION_SOURCES.includes(location_source)) {
    return { error: `location_source must be one of ${LOCATION_SOURCES.join(', ')}` };
  }

  if (latitude !== null && !location_accuracy) location_accuracy = 'approximate';
  if (latitude !== null && !location_source) location_source = 'map_picker';
  if (latitude === null) {
    location_accuracy = null;
    location_source = null;
  }

  return { latitude, longitude, location_accuracy, location_source, clearCoords: false };
}

module.exports = { isId, checkId, parseLocationFields, LOCATION_ACCURACIES, LOCATION_SOURCES };
