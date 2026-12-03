const { OAuth2Client } = require('google-auth-library');

const VALID_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com']);

let cachedClient = null;
let cachedClientId = null;

function getGoogleClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) return { client: null, clientId: null };
  if (!cachedClient || cachedClientId !== clientId) {
    cachedClient = new OAuth2Client(clientId);
    cachedClientId = clientId;
  }
  return { client: cachedClient, clientId };
}

/**
 * Verifies a Google ID token on the backend and returns normalized identity claims.
 * Throws an Error with `status` if configuration is missing or token verification fails.
 */
async function verifyGoogleIdToken(idToken) {
  const { client, clientId } = getGoogleClient();
  if (!client || !clientId) {
    const err = new Error('Google Sign-In is not configured on the server');
    err.status = 503;
    throw err;
  }

  if (typeof idToken !== 'string' || !idToken.trim()) {
    const err = new Error('Google ID token is required');
    err.status = 400;
    throw err;
  }

  let payload;
  try {
    const ticket = await client.verifyIdToken({
      idToken: idToken.trim(),
      audience: clientId,
    });
    payload = ticket.getPayload();
  } catch {
    const err = new Error('Invalid or expired Google token');
    err.status = 401;
    throw err;
  }

  if (
    !payload ||
    !VALID_ISSUERS.has(payload.iss) ||
    payload.aud !== clientId ||
    typeof payload.exp !== 'number' ||
    payload.exp * 1000 <= Date.now() ||
    payload.email_verified !== true ||
    typeof payload.sub !== 'string' ||
    !payload.sub.trim() ||
    typeof payload.email !== 'string' ||
    !payload.email.trim()
  ) {
    const err = new Error('Invalid or unverified Google account');
    err.status = 401;
    throw err;
  }

  return {
    sub: payload.sub.trim(),
    email: payload.email.trim().toLowerCase(),
    picture: typeof payload.picture === 'string' && payload.picture.startsWith('https://')
      ? payload.picture
      : null,
  };
}

module.exports = { verifyGoogleIdToken };
