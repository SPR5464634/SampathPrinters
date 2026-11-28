/* Background images come from assets/slideshow through the read-only scanner. */
(() => {
  'use strict';
  document.querySelectorAll('[data-hero-background]').forEach((hero) => {
    const container = hero.querySelector('[data-hero-photos]');
    if (!container) return;
    const pause = hero.querySelector('[data-orbit-pause]');
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const requestedDelay = Number(hero.dataset.backgroundDelay);
    const delay = Number.isFinite(requestedDelay) && requestedDelay >= 2000 ? requestedDelay : 5000;
    let pictures = Array.from(container.querySelectorAll('img'));
    let current = 0;
    let timer;
    let visible = true;
    let pending = false;
    let signature = null;

    function schedule() {
      window.clearTimeout(timer);
      if (pictures.length < 2 || !visible || document.hidden || reducedMotion.matches || pause?.getAttribute('aria-pressed') === 'true') return;
      timer = window.setTimeout(advance, delay);
    }

    function advance() {
      for (let offset = 1; offset < pictures.length; offset += 1) {
        const next = (current + offset) % pictures.length;
        if (!pictures[next].complete || pictures[next].naturalWidth === 0) continue;
        pictures[current].classList.remove('is-active');
        pictures[next].classList.add('is-active');
        current = next;
        break;
      }
      schedule();
    }

    function readEntries(data) {
      if (!data || !Array.isArray(data.images)) return null;
      const entries = [];
      const seen = new Set();
      for (const entry of data.images) {
        if (!entry || typeof entry.src !== 'string' || !entry.src.startsWith('assets/slideshow/')) continue;
        try {
          const name = decodeURIComponent(entry.src.slice('assets/slideshow/'.length).split('?')[0]);
          if (!name || name.startsWith('.') || /[\\/]/.test(name) || !/\.(jpe?g|jfif|png|gif|webp|avif)$/i.test(name) || seen.has(name)) continue;
          seen.add(name);
          entries.push({ src: entry.src, filename: name });
        } catch { /* Ignore malformed entries without disturbing the current picture. */ }
      }
      return entries;
    }

    function applyData(data) {
      const entries = readEntries(data);
      if (entries === null) return;
      hero.dataset.slideshowMode = data.mode === 'live' ? 'live' : 'snapshot';
      const nextSignature = entries.map((entry) => entry.src).join('\n');
      // Polling must not restart the 5-second timer when nothing has changed.
      if (signature === nextSignature) return;
      const currentFile = pictures[current]?.dataset.slideFile;
      const existing = new Map(pictures.map((picture) => [picture.getAttribute('src'), picture]));
      const nextPictures = entries.map((entry) => {
        const picture = existing.get(entry.src) || document.createElement('img');
        picture.alt = '';
        picture.draggable = false;
        picture.decoding = 'async';
        picture.dataset.slideFile = entry.filename;
        if (picture.getAttribute('src') !== entry.src) picture.setAttribute('src', entry.src);
        return picture;
      });
      const retainedIndex = nextPictures.findIndex((picture) => picture.dataset.slideFile === currentFile);
      current = retainedIndex >= 0 ? retainedIndex : Math.min(current, Math.max(0, nextPictures.length - 1));
      pictures = nextPictures;
      pictures.forEach((picture, index) => picture.classList.toggle('is-active', index === current));
      container.replaceChildren(...pictures);
      signature = nextSignature;
      schedule();
    }

    async function refresh() {
      if (pending || document.hidden || !visible || window.location.protocol === 'file:') return;
      pending = true;
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 7000);
      try {
        const response = await fetch(new URL('slideshow-data.php', document.baseURI), {
          cache: 'no-store', signal: controller.signal, credentials: 'same-origin'
        });
        if (!response.ok) return;
        const data = await response.json();
        if (data.mode === 'live' && Array.isArray(data.images)) applyData(data);
      } catch {
        // Keep the last valid list if the network or scanner is unavailable.
      } finally {
        window.clearTimeout(timeout);
        pending = false;
      }
    }

    applyData(window.SAMPATH_SLIDESHOW_INDEX);
    if (pause) new MutationObserver(schedule).observe(pause, { attributes: true, attributeFilter: ['aria-pressed'] });
    document.addEventListener('visibilitychange', () => { schedule(); refresh(); });
    reducedMotion.addEventListener('change', schedule);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        schedule();
        if (visible) refresh();
      }, { threshold: .05 }).observe(hero);
    }
    schedule();
    refresh();
    if (window.location.protocol !== 'file:') window.setInterval(refresh, 4000);
  });
})();
