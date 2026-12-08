// Public endpoints used by the quote request form.
import {
  json, error, nowIso, newId, newReference, randomToken, clean, cleanNumber, cleanDate, isEmail, safeEqual,
  MAX_PHOTO_BYTES, MAX_REQUEST_PHOTOS, ALLOWED_IMAGE_TYPES,
} from './util.js';
import { notifyNewRequest } from './notify.js';

const UPLOAD_WINDOW_MS = 60 * 60 * 1000; // Photos must be uploaded within an hour of the request.

export function getConfig(env) {
  return json({ turnstileSiteKey: env.TURNSTILE_SITE_KEY || null });
}

async function verifyTurnstile(env, token, ip) {
  if (!env.TURNSTILE_SECRET) return true; // Spam check not configured yet.
  if (!token) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  return data.success === true;
}

// POST /api/requests  (JSON body)
export async function createRequest(request, env) {
  let input;
  try {
    input = await request.json();
  } catch {
    return error('The form data could not be read.');
  }

  const ok = await verifyTurnstile(env, input['cf-turnstile-response'], request.headers.get('cf-connecting-ip'));
  if (!ok) return error('The "I am human" check failed. Please try again.', 403);

  const r = {
    council: clean(input.council, 150),
    contact_name: clean(input.contact_name, 120),
    contact_role: clean(input.contact_role, 80),
    email: clean(input.email, 200),
    phone: clean(input.phone, 40),
    category: clean(input.category, 80),
    urgency: clean(input.urgency, 80),
    title: clean(input.title, 140),
    description: clean(input.description, 5000),
    meeting_date: cleanDate(input.meeting_date),
    po_number: clean(input.po_number, 60),
    location_text: clean(input.location_text, 300),
    lat: cleanNumber(input.lat, 49, 61),
    lng: cleanNumber(input.lng, -9, 3),
    access_notes: clean(input.access_notes, 2000),
  };

  const missing = ['council', 'contact_name', 'email', 'category', 'urgency', 'title', 'description', 'location_text']
    .filter((k) => !r[k]);
  if (missing.length) return error('Please fill in all the required fields.');
  if (!isEmail(r.email)) return error('Please enter a valid email address.');
  if (input.consent !== 'on' && input.consent !== true) return error('Please tick the box to agree to us storing your details.');
  if (r.lat == null || r.lng == null) { r.lat = null; r.lng = null; }

  const id = newId();
  const reference = newReference();
  const now = nowIso();
  const uploadToken = randomToken();
  const uploadExpires = new Date(Date.now() + UPLOAD_WINDOW_MS).toISOString();

  await env.DB.prepare(
    `INSERT INTO requests (id, reference, created_at, updated_at, status, council, contact_name, contact_role, email, phone,
      category, urgency, title, description, meeting_date, po_number, location_text, lat, lng, access_notes,
      upload_token, upload_expires_at)
     VALUES (?, ?, ?, ?, 'New', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
    id, reference, now, now, r.council, r.contact_name, r.contact_role, r.email, r.phone,
    r.category, r.urgency, r.title, r.description, r.meeting_date, r.po_number, r.location_text, r.lat, r.lng, r.access_notes,
    uploadToken, uploadExpires
  ).run();

  return json({ id, reference, uploadToken }, 201);
}

async function loadForUpload(env, id, token) {
  const row = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first();
  if (!row || !row.upload_token || !safeEqual(row.upload_token, token || '')) return null;
  if (new Date(row.upload_expires_at).getTime() < Date.now()) return null;
  return row;
}

// POST /api/requests/:id/photos  (raw image body, x-upload-token header)
export async function uploadRequestPhoto(request, env, id) {
  const row = await loadForUpload(env, id, request.headers.get('x-upload-token'));
  if (!row) return error('This upload link has expired.', 403);

  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  if (!ALLOWED_IMAGE_TYPES.includes(type)) return error('Only JPEG, PNG or WebP images can be uploaded.');
  const size = Number(request.headers.get('content-length') || 0);
  if (!size || size > MAX_PHOTO_BYTES) return error('That photo is too large.', 413);

  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE request_id = ? AND kind = 'request'").bind(id).first();
  if (n >= MAX_REQUEST_PHOTOS) return error(`You can add up to ${MAX_REQUEST_PHOTOS} photos.`);

  const photoId = newId();
  const key = `requests/${id}/request/${photoId}`;
  await env.PHOTOS.put(key, request.body, { httpMetadata: { contentType: type } });
  await env.DB.prepare('INSERT INTO photos (id, request_id, kind, r2_key, created_at) VALUES (?, ?, ?, ?, ?)')
    .bind(photoId, id, 'request', key, nowIso()).run();
  return json({ ok: true }, 201);
}

// POST /api/requests/:id/complete  (x-upload-token header) — closes the upload window and sends the email.
export async function completeRequest(request, env, id) {
  const row = await loadForUpload(env, id, request.headers.get('x-upload-token'));
  if (!row) return error('This request has already been completed.', 403);

  await env.DB.prepare('UPDATE requests SET upload_token = NULL, upload_expires_at = NULL WHERE id = ?').bind(id).run();

  if (!row.notified) {
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE request_id = ? AND kind = 'request'").bind(id).first();
    const siteUrl = env.SITE_URL || new URL(request.url).origin;
    const sent = await notifyNewRequest(env, row, n, siteUrl);
    if (sent) await env.DB.prepare('UPDATE requests SET notified = 1 WHERE id = ?').bind(id).run();
  }
  return json({ ok: true, reference: row.reference });
}
