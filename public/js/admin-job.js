// Admin job page: view a request, update status, fill in the job sheet and add photos.
(function () {
  const id = CHAdmin.param('id');
  const main = document.getElementById('main');
  const esc = CHAdmin.esc;

  function flash(el) {
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 1800);
  }

  function renderDetails(r) {
    const rows = [
      ['Received', CHAdmin.formatDate(r.created_at, true)],
      ['Council', r.council],
      ['Contact', r.contact_name + (r.contact_role ? ' (' + r.contact_role + ')' : '')],
      ['Email', '<a href="mailto:' + esc(r.email) + '?subject=' + encodeURIComponent(r.reference + ': ' + r.title) + '">' + esc(r.email) + '</a>', true],
      ['Phone', r.phone ? '<a href="tel:' + esc(r.phone) + '">' + esc(r.phone) + '</a>' : '', true],
      ['Type of work', r.category],
      ['Urgency', r.urgency],
      ['Description', r.description],
      ['Location', r.location_text],
      ['Access notes', r.access_notes],
      ['Next meeting', r.meeting_date ? CHAdmin.formatDate(r.meeting_date) : ''],
      ['Reference / PO', r.po_number],
    ];
    if (r.lat != null) {
      rows.push(['Directions', '<a target="_blank" href="https://www.google.com/maps/dir/?api=1&destination=' + r.lat + ',' + r.lng + '">Open in Google Maps</a>', true]);
    }
    return rows
      .filter((row) => row[1])
      .map(([k, v, html]) => '<dt>' + esc(k) + '</dt><dd>' + (html ? v : esc(v)) + '</dd>')
      .join('');
  }

  function photoFigure(p) {
    const fig = document.createElement('figure');
    fig.innerHTML =
      '<a href="/api/admin/photos/' + p.id + '" target="_blank"><img loading="lazy" src="/api/admin/photos/' + p.id + '" alt=""></a>' +
      '<figcaption><input type="text" placeholder="Caption" value="' + esc(p.caption || '') + '">' +
      '<button type="button" title="Delete photo" aria-label="Delete photo">&times;</button></figcaption>';
    const input = fig.querySelector('input');
    input.addEventListener('change', () => {
      CHAdmin.api('/api/admin/photos/' + p.id, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ caption: input.value }),
      }).catch((e) => alert(e.message));
    });
    fig.querySelector('button').addEventListener('click', async () => {
      if (!confirm('Delete this photo?')) return;
      await CHAdmin.api('/api/admin/photos/' + p.id, { method: 'DELETE' });
      fig.remove();
    });
    return fig;
  }

  async function load() {
    if (!id) { main.innerHTML = '<p>No job selected. <a href="/admin/">Back to jobs</a></p>'; return; }
    const { request: r, photos, statuses } = await CHAdmin.api('/api/admin/requests/' + id);
    document.title = r.reference + ' | Council Handyman admin';

    main.innerHTML = '';
    main.append(document.getElementById('job-template').content.cloneNode(true));
    main.querySelector('[data-f="reference"]').textContent = r.reference + ' · ' + r.council;
    main.querySelector('[data-f="title"]').textContent = r.title;
    main.querySelector('[data-link="jobsheet"]').href = '/admin/jobsheet?id=' + id;
    document.getElementById('request-details').innerHTML = renderDetails(r);

    // Map
    if (r.lat != null && window.L) CHMap.createPinMap('job-map', { lat: r.lat, lng: r.lng });
    else document.getElementById('job-map').remove();

    // Status
    const statusEl = document.getElementById('status');
    statuses.forEach((s) => statusEl.add(new Option(s, s, false, s === r.status)));
    statusEl.addEventListener('change', async () => {
      await CHAdmin.api('/api/admin/requests/' + id, {
        method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ status: statusEl.value }),
      });
      flash(document.getElementById('status-saved'));
    });

    // Job sheet form
    const form = document.getElementById('job-form');
    ['work_date', 'time_spent', 'work_done', 'materials', 'notes_for_customer', 'internal_notes'].forEach((k) => {
      form.elements[k].value = r[k] || '';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      try {
        await CHAdmin.api('/api/admin/requests/' + id, {
          method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data),
        });
        flash(document.getElementById('form-saved'));
      } catch (err) { alert(err.message); }
    });

    // Photos
    const grids = {};
    main.querySelectorAll('.photo-grid').forEach((g) => { grids[g.dataset.kind] = g; });
    photos.forEach((p) => grids[p.kind] && grids[p.kind].append(photoFigure(p)));
    const emptyNote = main.querySelector('[data-empty="request"]');
    if (photos.some((p) => p.kind === 'request')) emptyNote.remove();

    main.querySelectorAll('[data-upload]').forEach((input) => {
      input.addEventListener('change', async () => {
        const kind = input.dataset.upload;
        const files = Array.from(input.files || []);
        input.value = '';
        const label = input.parentElement;
        for (let i = 0; i < files.length; i++) {
          label.firstChild.textContent = 'Uploading ' + (i + 1) + ' of ' + files.length + '...';
          try {
            const blob = await CHPhotos.resizeImage(files[i]);
            const res = await CHAdmin.api('/api/admin/requests/' + id + '/photos?kind=' + kind, {
              method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: blob,
            });
            grids[kind].append(photoFigure({ id: res.id, caption: '' }));
          } catch (err) { alert(err.message); }
        }
        label.firstChild.textContent = 'Add ' + kind + ' photos';
      });
    });

    // Delete
    document.getElementById('delete-btn').addEventListener('click', async () => {
      if (!confirm('Delete ' + r.reference + ' and all its photos? This cannot be undone.')) return;
      await CHAdmin.api('/api/admin/requests/' + id, { method: 'DELETE' });
      location.href = '/admin/';
    });
  }

  load().catch((e) => { main.innerHTML = '<p>' + esc(e.message) + '</p>'; });
})();
