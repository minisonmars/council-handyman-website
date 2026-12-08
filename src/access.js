// Verifies that a request came through Cloudflare Access (Zero Trust), which guards
// the private admin area. Access adds a signed JWT to every request it lets through;
// we check its signature, audience, issuer and expiry here so the admin area stays
// closed even if the Access policy is ever removed by mistake.

let cachedKeys = null;
let cachedAt = 0;
const KEY_CACHE_MS = 60 * 60 * 1000;

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function decodeJson(part) {
  return JSON.parse(new TextDecoder().decode(b64urlToBytes(part)));
}

async function getKeys(teamDomain) {
  if (cachedKeys && Date.now() - cachedAt < KEY_CACHE_MS) return cachedKeys;
  const res = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error('Could not fetch Access signing keys');
  const { keys } = await res.json();
  cachedKeys = keys;
  cachedAt = Date.now();
  return keys;
}

// Returns the signed-in user's email, or null if the request isn't authorised.
export async function verifyAccess(request, env) {
  if (env.DEV_ALLOW_ADMIN === 'true') return 'dev@localhost';

  const teamDomain = env.ACCESS_TEAM_DOMAIN;
  const aud = env.ACCESS_AUD;
  if (!teamDomain || !aud) return null; // Fail closed until Access is configured.

  const token = request.headers.get('cf-access-jwt-assertion');
  if (!token) return null;

  const parts = token.split('.');
  if (parts.length !== 3) return null;

  let header, payload;
  try {
    header = decodeJson(parts[0]);
    payload = decodeJson(parts[1]);
  } catch {
    return null;
  }
  if (header.alg !== 'RS256') return null;

  const keys = await getKeys(teamDomain);
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;

  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    b64urlToBytes(parts[2]),
    new TextEncoder().encode(parts[0] + '.' + parts[1])
  );
  if (!valid) return null;

  const now = Math.floor(Date.now() / 1000);
  const audOk = Array.isArray(payload.aud) ? payload.aud.includes(aud) : payload.aud === aud;
  if (!audOk) return null;
  if (payload.iss !== `https://${teamDomain}`) return null;
  if (typeof payload.exp !== 'number' || payload.exp < now) return null;
  if (typeof payload.nbf === 'number' && payload.nbf > now + 60) return null;

  const email = payload.email || null;
  if (env.ADMIN_EMAILS && email) {
    const allowed = env.ADMIN_EMAILS.split(',').map((s) => s.trim().toLowerCase());
    if (!allowed.includes(email.toLowerCase())) return null;
  }
  return email || 'access-user';
}
