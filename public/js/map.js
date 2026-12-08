// Shared map helper using Leaflet and OpenStreetMap.
(function () {
  const SOUTH_CAMBS = [52.18, 0.08];

  // options: { lat, lng, editable, onChange(lat, lng) }
  function createPinMap(elementId, options) {
    options = options || {};
    const hasPin = options.lat != null && options.lng != null && options.lat !== '' && options.lng !== '';
    const map = L.map(elementId).setView(hasPin ? [options.lat, options.lng] : SOUTH_CAMBS, hasPin ? 17 : 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    let marker = null;

    function setPin(lat, lng, pan) {
      if (!marker) {
        marker = L.marker([lat, lng], { draggable: !!options.editable }).addTo(map);
        marker.on('dragend', () => {
          const p = marker.getLatLng();
          if (options.onChange) options.onChange(p.lat, p.lng);
        });
      } else {
        marker.setLatLng([lat, lng]);
      }
      if (pan) map.setView([lat, lng], Math.max(map.getZoom(), 17));
      if (options.onChange) options.onChange(lat, lng);
    }

    if (hasPin) setPin(Number(options.lat), Number(options.lng), false);

    if (options.editable) {
      map.on('click', (e) => setPin(e.latlng.lat, e.latlng.lng, false));
    }

    // UK postcode lookup via postcodes.io (free, no key needed).
    async function goToPostcode(postcode) {
      const pc = (postcode || '').trim();
      if (!pc) return false;
      const res = await fetch('https://api.postcodes.io/postcodes/' + encodeURIComponent(pc));
      if (!res.ok) return false;
      const data = await res.json();
      if (!data.result) return false;
      map.setView([data.result.latitude, data.result.longitude], 16);
      return true;
    }

    function goToMyLocation() {
      return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve(false);
        navigator.geolocation.getCurrentPosition(
          (pos) => { setPin(pos.coords.latitude, pos.coords.longitude, true); resolve(true); },
          () => resolve(false),
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    }

    return { map, setPin, goToPostcode, goToMyLocation };
  }

  window.CHMap = { createPinMap };
})();
