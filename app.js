(() => {
  'use strict';
  const header = document.querySelector('[data-menu-header]');
  const toggle = document.querySelector('[data-menu-toggle]');
  function closeMenu() {
    if (!header || !toggle) return;
    header.removeAttribute('data-menu-open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  if (header && toggle) {
    toggle.addEventListener('click', () => {
      const open = !header.hasAttribute('data-menu-open');
      header.toggleAttribute('data-menu-open', open);
      toggle.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', (event) => { if (!header.contains(event.target)) closeMenu(); });
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
    header.querySelectorAll('nav a').forEach((link) => link.addEventListener('click', closeMenu));
    window.addEventListener('resize', () => { if (window.innerWidth > 620) closeMenu(); });
  }
  const form = document.getElementById('quote');
  if (form) {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const fields = new FormData(form);
      const message = [
        'Hello Sampath Printers! I’d like to discuss a project.',
        '',
        `Name: ${fields.get('name')}`,
        `Phone: ${fields.get('phone')}`,
        `Service: ${fields.get('service')}`,
        `Quantity: ${fields.get('quantity') || 'To discuss'}`,
        `Preferred date: ${fields.get('date') || 'To discuss'}`,
        '',
        `Details: ${fields.get('details')}`
      ].join('\n');
      const url = new URL('https://api.whatsapp.com/send/?phone=94778240004');
      url.searchParams.set('text', message);
      const fallback = document.getElementById('quote-fallback');
      fallback.href = url.href;
      fallback.hidden = false;
      window.open(url.href, '_blank', 'noopener,noreferrer');
      document.getElementById('form-status').textContent = 'Review your enquiry in WhatsApp, then tap Send. You can use the link below if a new window did not open.';
    });
  }
})();
