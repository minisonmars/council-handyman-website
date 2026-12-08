// Private endpoints for the admin area (protected by Cloudflare Access).
import { json, error, nowIso, newId, clean, cleanDate, STATUSES, MAX_PHOTO_BYTES, ALLOWED_IMAGE_TYPES } from './util.js';

const LIST_COLUMNS = 'id, reference, created_at, status, council, contact_name, category, urgency, title, work_date';

// GET /api/admin/requests?status=
export async function listRequests(url, env) {
  const status = url.searchParams.get('status');
  const stmt = status && STATUSES.includes(status)
    ? env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM requests WHERE status = ? ORDER BY created_at DESC LIMIT 500`).bind(status)
    : env.DB.prepare(`SELECT ${LIST_COLUMNS} FROM requests ORDER BY created_at DESC LIMIT 500`);
  const { results } = await stmt.all();
  return json({ requests: results, statuses: STATUSES });
}

// GET /api/admin/requests/:id
export async function getRequest(env, id) {
  const row = await env.DB.prepare('SELECT * FROM requests WHERE id = ?').bind(id).first();
  if (!row) return error('Not found', 404);
  delete row.upload_token;
  delete row.upload_expires_at;
  const { results: photos } = await env.DB.prepare(
    'SELECT id, kind, caption, created_at FROM photos WHERE request_id = ? ORDER BY created_at'
  ).bind(id).all();
  return json({ request: row, photos, statuses: STATUSES });
}

// PATCH /api/admin/requests/:id  (JSON body with any of the editable fields)
export async function updateRequest(request, env, id) {
  const input = await request.json().catch(() => null);
  if (!input) return error('Invalid data');

  const fields = {};
  if ('status' in input) {
    if (!STATUSES.includes(input.status)) return error('Unknown status');
    fields.status = input.status;
  }
  if ('work_date' in input) fields.work_date = cleanDate(input.work_date);
  for (const [k, max] of [['work_done', 5000], ['materials', 2000], ['time_spent', 200], ['notes_for_customer', 3000], ['internal_notes', 5000]]) {
    if (k in input) fields[k] = clean(input[k], max);
  }
  const keys = Object.keys(fields);
  if (!keys.length) return error('Nothing to update');

  const sets = keys.map((k) => `${k} = ?`).join(', ');
  const res = await env.DB.prepare(`UPDATE requests SET ${sets}, updated_at = ? WHERE id = ?`)
    .bind(...keys.map((k) => fields[k]), nowIso(), id).run();
  if (!res.meta.changes) return error('Not found', 404);
  return json({ ok: true });
}

// DELETE /api/admin/requests/:id — removes the request and all its photos.
export async function deleteRequest(env, id) {
  const { results } = await env.DB.prepare('SELECT r2_key FROM photos WHERE request_id = ?').bind(id).all();
  if (results.length) await env.PHOTOS.delete(results.map((p) => p.r2_key));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM photos WHERE request_id = ?').bind(id),
    env.DB.prepare('DELETE FROM requests WHERE id = ?').bind(id),
  ]);
  return json({ ok: true });
}

// POST /api/admin/requests/:id/photos?kind=before|after  (raw image body)
export async function uploadJobPhoto(request, url, env, id) {
  const kind = url.searchParams.get('kind');
  if (!['before', 'after', 'request'].includes(kind)) return error('kind must be before or after');
  const exists = await env.DB.prepare('SELECT 1 FROM requests WHERE id = ?').bind(id).first();
  if (!exists) return error('Not found', 404);

  const type = (request.headers.get('content-type') || '').split(';')[0].trim();
  if (!ALLOWED_IMAGE_TYPES.includes(type)) return error('Only JPEG, PNG or WebP images can be uploaded.');
  const size = Number(request.headers.get('content-length') || 0);
  if (!size || size > MAX_PHOTO_BYTES) return error('That photo is too large.', 413);

  const photoId = newId();
  const key = `requests/${id}/${kind}/${photoId}`;
  await env.PHOTOS.put(key, request.body, { httpMetadata: { contentType: type } });
  await env.DB.prepare('INSERT INTO photos (id, request_id, kind, r2_key, caption, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(photoId, id, kind, key, clean(url.searchParams.get('caption'), 200), nowIso()).run();
  return json({ id: photoId }, 201);
}

// GET /api/admin/photos/:id
export async function getPhoto(env, photoId) {
  const p = await env.DB.prepare('SELECT r2_key FROM photos WHERE id = ?').bind(photoId).first();
  if (!p) return error('Not found', 404);
  const obj = await env.PHOTOS.get(p.r2_key);
  if (!obj) return error('Not found', 404);
  return new Response(obj.body, {
    headers: {
      'content-type': obj.httpMetadata?.contentType || 'image/jpeg',
      'cache-control': 'private, max-age=86400',
    },
  });
}

// PATCH /api/admin/photos/:id  { caption }
export async function updatePhoto(request, env, photoId) {
  const input = await request.json().catch(() => null);
  if (!input) return error('Invalid data');
  await env.DB.prepare('UPDATE photos SET caption = ? WHERE id = ?').bind(clean(input.caption, 200), photoId).run();
  return json({ ok: true });
}

// DELETE /api/admin/photos/:id
export async function deletePhoto(env, photoId) {
  const p = await env.DB.prepare('SELECT r2_key FROM photos WHERE id = ?').bind(photoId).first();
  if (!p) return error('Not found', 404);
  await env.PHOTOS.delete(p.r2_key);
  await env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(photoId).run();
  return json({ ok: true });
}
