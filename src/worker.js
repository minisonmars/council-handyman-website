// Council Handyman website: serves the static pages in /public and the API.
import { error } from './util.js';
import { verifyAccess } from './access.js';
import { getConfig, createRequest, uploadRequestPhoto, completeRequest } from './public-api.js';
import {
  listRequests, getRequest, updateRequest, deleteRequest, uploadJobPhoto, getPhoto, updatePhoto, deletePhoto,
} from './admin-api.js';

const ID = '([0-9a-f-]{36})';

function match(pattern, path) {
  const m = new RegExp('^' + pattern + '$').exec(path);
  return m ? m.slice(1) : null;
}

async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;
  let m;

  // Public
  if (path === '/api/config' && method === 'GET') return getConfig(env);
  if (path === '/api/requests' && method === 'POST') return createRequest(request, env);
  if ((m = match(`/api/requests/${ID}/photos`, path)) && method === 'POST') return uploadRequestPhoto(request, env, m[0]);
  if ((m = match(`/api/requests/${ID}/complete`, path)) && method === 'POST') return completeRequest(request, env, m[0]);

  // Private
  if (path.startsWith('/api/admin/')) {
    const user = await verifyAccess(request, env);
    if (!user) return error('Not authorised', 401);

    if (path === '/api/admin/requests' && method === 'GET') return listRequests(url, env);
    if ((m = match(`/api/admin/requests/${ID}`, path))) {
      if (method === 'GET') return getRequest(env, m[0]);
      if (method === 'PATCH') return updateRequest(request, env, m[0]);
      if (method === 'DELETE') return deleteRequest(env, m[0]);
    }
    if ((m = match(`/api/admin/requests/${ID}/photos`, path)) && method === 'POST') return uploadJobPhoto(request, url, env, m[0]);
    if ((m = match(`/api/admin/photos/${ID}`, path))) {
      if (method === 'GET') return getPhoto(env, m[0]);
      if (method === 'PATCH') return updatePhoto(request, env, m[0]);
      if (method === 'DELETE') return deletePhoto(env, m[0]);
    }
  }

  return error('Not found', 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith('/api/')) return await handleApi(request, env, url);

      // The admin pages themselves are private too.
      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        const user = await verifyAccess(request, env);
        if (!user) return new Response('Not authorised', { status: 401 });
      }
      return env.ASSETS.fetch(request);
    } catch (e) {
      console.error(e);
      return error('Something went wrong on our side. Please try again.', 500);
    }
  },
};
