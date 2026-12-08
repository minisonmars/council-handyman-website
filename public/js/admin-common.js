// Helpers for the admin pages.
(function () {
  async function api(path, options) {
    const res = await fetch(path, Object.assign({ credentials: 'same-origin' }, options || {}));
    const body = await res.json().catch(() => ({}));
    if (res.status === 401) throw new Error('You are signed out. Reload the page to sign in again.');
    if (!res.ok) throw new Error(body.error || 'Request failed (' + res.status + ')');
    return body;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatDate(iso, withTime) {
    if (!iso) return '';
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
    const opts = { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' };
    if (withTime) { opts.hour = '2-digit'; opts.minute = '2-digit'; }
    return d.toLocaleString('en-GB', opts);
  }

  function param(name) {
    return new URLSearchParams(location.search).get(name);
  }

  window.CHAdmin = { api, esc, formatDate, param };
})();
