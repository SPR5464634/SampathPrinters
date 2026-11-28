/* Orbital interaction adapted from the Tooplate 2167 Orbital concept.
   Local images, responsive CSS 3D panels, pointer drag and accessible controls. */
(() => {
  'use strict';
  const hero = document.querySelector('.orbital-hero');
  const stage = document.querySelector('[data-orbit-stage]');
  const ring = document.querySelector('[data-orbit-ring]');
  const rig = document.querySelector('[data-orbit-rig]');
  const pause = document.querySelector('[data-orbit-pause]');
  if (!hero || !stage || !ring || !rig || !pause) return;
  const cards = Array.from(ring.querySelectorAll('[data-orbit-card]'));
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = !reduced;
  let rotation = -18;
  let velocity = 0;
  let pointer = null;
  let dragging = false;
  let suppressClick = false;
  let hovered = false;
  let focused = false;
  let visible = true;
  let frameId = 0;
  let lastTime = 0;
  let tiltX = 0, tiltY = 0, targetX = 0, targetY = 0;
  cards.forEach((card, index) => {
    card.style.setProperty('--card-angle', `${index * 360 / cards.length}deg`);
    card.style.setProperty('--card-tilt', (Math.sin(index / cards.length * Math.PI * 2) * 4).toFixed(2));
    card.addEventListener('pointerenter', () => { hovered = true; });
    card.addEventListener('pointerleave', () => { hovered = false; requestFrame(); });
    card.querySelectorAll('img').forEach((image) => { image.draggable = false; });
  });
  stage.setAttribute('tabindex', '0');
  stage.setAttribute('role', 'group');
  stage.setAttribute('aria-label', 'Interactive 3D design showcase. Drag horizontally or use the arrow buttons.');
  function paint() {
    ring.style.transform = `rotateY(${rotation.toFixed(3)}deg)`;
    rig.style.transform = `rotateX(${tiltX.toFixed(2)}deg) rotateY(${tiltY.toFixed(2)}deg)`;
  }
  function requestFrame() {
    if (!frameId && visible && !document.hidden) frameId = requestAnimationFrame(frame);
  }
  function frame(time) {
    frameId = 0;
    if (!visible || document.hidden) { lastTime = 0; return; }
    const step = Math.min(lastTime ? time - lastTime : 16.67, 34) / 16.67;
    lastTime = time;
    if (!dragging) {
      rotation += velocity * step;
      velocity *= Math.pow(.93, step);
      if (Math.abs(velocity) < .002) velocity = 0;
      if (playing && !hovered && !focused) rotation += .065 * step;
    }
    tiltX += (targetX - tiltX) * .055;
    tiltY += (targetY - tiltY) * .055;
    paint();
    const moving = Math.abs(velocity) > .002 || Math.abs(targetX - tiltX) > .015 || Math.abs(targetY - tiltY) > .015;
    if ((playing && !hovered && !focused) || moving || dragging) requestFrame();
  }
  function updatePause() {
    pause.setAttribute('aria-pressed', String(!playing));
    pause.textContent = playing ? 'Pause motion' : 'Play motion';
  }
  pause.addEventListener('click', () => { playing = !playing; velocity = 0; updatePause(); requestFrame(); });
  function rotateBy(direction) { rotation += direction * 360 / Math.max(cards.length, 1); velocity = 0; paint(); requestFrame(); }
  document.querySelector('[data-orbit-prev]').addEventListener('click', () => rotateBy(1));
  document.querySelector('[data-orbit-next]').addEventListener('click', () => rotateBy(-1));
  stage.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); rotateBy(event.key === 'ArrowLeft' ? 1 : -1); }
  });
  stage.addEventListener('pointermove', (event) => {
    if (reduced || pointer) return;
    const box = hero.getBoundingClientRect();
    targetY = ((event.clientX - box.left) / box.width - .5) * 9;
    targetX = -((event.clientY - box.top) / box.height - .5) * 7;
    requestFrame();
  });
  stage.addEventListener('pointerleave', () => { if (!pointer) { targetX = 0; targetY = 0; hovered = false; requestFrame(); } });
  stage.addEventListener('focusin', () => { focused = true; });
  stage.addEventListener('focusout', () => { focused = false; requestFrame(); });
  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.isPrimary === false) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, lastX: event.clientX };
    dragging = false;
    suppressClick = false;
    velocity = 0;
  });
  window.addEventListener('pointermove', (event) => {
    if (!pointer || event.pointerId !== pointer.id) return;
    const horizontal = event.clientX - pointer.x;
    const vertical = event.clientY - pointer.y;
    if (!dragging && Math.abs(vertical) > Math.abs(horizontal) && Math.abs(vertical) > 8) { pointer = null; return; }
    if (!dragging && Math.abs(horizontal) > 6) {
      dragging = true;
      stage.classList.add('dragging');
      if (stage.setPointerCapture) stage.setPointerCapture(pointer.id);
    }
    if (dragging) {
      if (event.cancelable) event.preventDefault();
      const change = (event.clientX - pointer.lastX) * .22;
      rotation += change;
      velocity = reduced ? 0 : change;
      paint();
      requestFrame();
    }
    pointer.lastX = event.clientX;
  }, { passive: false });
  function release(event) {
    if (!pointer || (event.pointerId !== undefined && event.pointerId !== pointer.id)) return;
    suppressClick = dragging;
    if (stage.hasPointerCapture && stage.hasPointerCapture(pointer.id)) stage.releasePointerCapture(pointer.id);
    pointer = null;
    dragging = false;
    stage.classList.remove('dragging');
    window.setTimeout(() => { suppressClick = false; }, 0);
    requestFrame();
  }
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  stage.addEventListener('click', (event) => { if (suppressClick) { event.preventDefault(); event.stopPropagation(); } }, true);
  document.addEventListener('visibilitychange', () => { lastTime = 0; if (!document.hidden) requestFrame(); });
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      lastTime = 0;
      if (visible) requestFrame();
    }, { threshold: .05 });
    observer.observe(hero);
  }
  updatePause();
  paint();
  requestFrame();
})();
