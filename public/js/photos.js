// Shared photo helpers: resize images in the browser and manage a preview list.
(function () {
  const MAX_DIMENSION = 1600;
  const JPEG_QUALITY = 0.82;

  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read ' + file.name)); };
      img.src = url;
    });
  }

  // Returns a JPEG Blob no larger than MAX_DIMENSION on its longest side.
  async function resizeImage(file) {
    const img = await loadImage(file);
    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.round(img.naturalWidth * scale);
    const h = Math.round(img.naturalHeight * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not resize ' + file.name)), 'image/jpeg', JPEG_QUALITY);
    });
  }

  // Wires a file input to a preview grid. Call picker.blobs() to get the resized photos.
  function PhotoPicker(input, previewEl, maxPhotos) {
    const items = []; // { blob, url }

    function render() {
      previewEl.innerHTML = '';
      items.forEach((item, i) => {
        const fig = document.createElement('figure');
        const img = document.createElement('img');
        img.src = item.url;
        img.alt = 'Photo ' + (i + 1);
        const del = document.createElement('button');
        del.type = 'button';
        del.textContent = '×';
        del.setAttribute('aria-label', 'Remove photo ' + (i + 1));
        del.onclick = () => { URL.revokeObjectURL(item.url); items.splice(i, 1); render(); };
        fig.append(img, del);
        previewEl.append(fig);
      });
    }

    input.addEventListener('change', async () => {
      const files = Array.from(input.files || []);
      input.value = '';
      for (const file of files) {
        if (items.length >= maxPhotos) { alertLimit(); break; }
        if (!file.type.startsWith('image/')) continue;
        try {
          const blob = await resizeImage(file);
          items.push({ blob, url: URL.createObjectURL(blob) });
          render();
        } catch (e) {
          console.warn(e);
        }
      }
    });

    function alertLimit() {
      const note = document.createElement('p');
      note.className = 'hint';
      note.textContent = 'You can add up to ' + maxPhotos + ' photos.';
      previewEl.after(note);
      setTimeout(() => note.remove(), 4000);
    }

    return {
      blobs: () => items.map((i) => i.blob),
      clear: () => { items.forEach((i) => URL.revokeObjectURL(i.url)); items.length = 0; render(); },
    };
  }

  window.CHPhotos = { resizeImage, PhotoPicker };
})();
