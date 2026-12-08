// Quote request form: map pin, photos, optional Turnstile, submit to /api/requests.
(function () {
  const form = document.getElementById('quote-form');
  const msg = document.getElementById('form-message');
  const submitBtn = document.getElementById('submit-btn');
  const latInput = document.getElementById('lat');
  const lngInput = document.getElementById('lng');
  const pinStatus = document.getElementById('pin-status');

  const pinMap = CHMap.createPinMap('map', {
    editable: true,
    onChange(lat, lng) {
      latInput.value = lat.toFixed(6);
      lngInput.value = lng.toFixed(6);
      pinStatus.textContent = 'Pin placed at ' + lat.toFixed(5) + ', ' + lng.toFixed(5) + '.';
    },
  });

  document.getElementById('postcode-go').addEventListener('click', async () => {
    const ok = await pinMap.goToPostcode(document.getElementById('postcode').value);
    if (!ok) pinStatus.textContent = "We couldn't find that postcode. Try zooming the map instead.";
    else pinStatus.textContent = 'Now click or tap the exact spot to drop a pin.';
  });
  document.getElementById('postcode').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); document.getElementById('postcode-go').click(); }
  });
  document.getElementById('locate-me').addEventListener('click', async () => {
    const ok = await pinMap.goToMyLocation();
    if (!ok) pinStatus.textContent = "We couldn't get your location. Please place the pin by hand.";
  });

  const photos = CHPhotos.PhotoPicker(document.getElementById('photos'), document.getElementById('photo-previews'), 8);

  // Load Turnstile (spam protection) only if a site key is configured.
  let turnstileEnabled = false;
  fetch('/api/config').then((r) => r.ok ? r.json() : {}).then((cfg) => {
    if (!cfg.turnstileSiteKey) return;
    turnstileEnabled = true;
    const slot = document.getElementById('turnstile-slot');
    slot.innerHTML = '<div class="cf-turnstile" data-sitekey="' + cfg.turnstileSiteKey + '" style="margin-bottom:16px"></div>';
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js';
    s.async = true;
    document.head.append(s);
  }).catch(() => {});

  function showMessage(text, ok) {
    msg.textContent = text;
    msg.className = 'form-message ' + (ok ? 'ok' : 'err');
    msg.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!form.checkValidity()) {
      form.reportValidity();
      return;
    }
    const data = Object.fromEntries(new FormData(form).entries());
    if (turnstileEnabled && !data['cf-turnstile-response']) {
      showMessage('Please complete the "I am human" check before sending.', false);
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Sending...';
    try {
      // 1. Save the request details.
      const res = await fetch('/api/requests', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(data),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error || 'Something went wrong. Please try again.');

      // 2. Upload photos one at a time.
      const blobs = photos.blobs();
      let failed = 0;
      for (let i = 0; i < blobs.length; i++) {
        submitBtn.textContent = 'Uploading photo ' + (i + 1) + ' of ' + blobs.length + '...';
        const up = await fetch('/api/requests/' + body.id + '/photos', {
          method: 'POST',
          headers: { 'content-type': 'image/jpeg', 'x-upload-token': body.uploadToken },
          body: blobs[i],
        }).catch(() => null);
        if (!up || !up.ok) failed++;
      }

      // 3. Tell us it's complete, which sends the notification.
      await fetch('/api/requests/' + body.id + '/complete', {
        method: 'POST',
        headers: { 'x-upload-token': body.uploadToken },
      }).catch(() => null);

      form.reset();
      photos.clear();
      latInput.value = '';
      lngInput.value = '';
      let text = 'Thank you. Your request has been received (reference ' + body.reference + '). We will be in touch within two working days.';
      if (failed) text += ' ' + failed + ' photo(s) could not be uploaded, so please email them to us quoting your reference.';
      showMessage(text, true);
    } catch (err) {
      showMessage(err.message, false);
      if (window.turnstile) window.turnstile.reset();
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = 'Send quote request';
    }
  });
})();
