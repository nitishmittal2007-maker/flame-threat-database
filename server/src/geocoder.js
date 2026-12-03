// Lightweight OpenStreetMap Nominatim geocoder.
// Only sends the generic location text (never villain names, titles, or descriptions).

const geocodeCache = new Map();

async function geocodeLocation(locationText) {
  const query = typeof locationText === 'string' ? locationText.trim() : '';
  if (!query) return null;

  const cacheKey = query.toLowerCase();
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'FlameThreatDatabase/1.0 (geospatial-intelligence)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(3500),
    });

    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data) || data.length === 0) {
      geocodeCache.set(cacheKey, null);
      return null;
    }

    const latitude = Number(data[0].lat);
    const longitude = Number(data[0].lon);
    if (
      !Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180
    ) {
      return null;
    }

    const result = {
      latitude: Number(latitude.toFixed(6)),
      longitude: Number(longitude.toFixed(6)),
      location_accuracy: 'approximate',
      location_source: 'auto_geocode',
    };
    geocodeCache.set(cacheKey, result);
    return result;
  } catch {
    // Gracefully fall back if offline or Nominatim times out
    return null;
  }
}

module.exports = { geocodeLocation };
