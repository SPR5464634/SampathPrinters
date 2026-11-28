(() => {
  'use strict';
  const WHATSAPP = 'https://api.whatsapp.com/send/?phone=94778240004';
  const $ = (id) => document.getElementById(id);
  const base = new URL('./', document.baseURI || window.location.href);
  const encode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  const foldersGrid = $('portfolio-folders');
  const imagesGrid = $('portfolio-images');
  const dialog = $('portfolio-lightbox');
  const search = $('portfolio-search');
  const refresh = $('portfolio-refresh');
  let data = null;
  let currentCategory = readCategory();
  let visibleImages = [];
  let previewIndex = 0;
  let loading = false;
  let sawLiveData = false;
  let lastFingerprint = '';
  let returnFocus = null;
  let pollingStarted = false;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function readCategory() {
    const url = new URL(window.location.href);
    if (url.searchParams.has('category')) return url.searchParams.get('category') || null;
    const relative = url.pathname.startsWith(base.pathname) ? url.pathname.slice(base.pathname.length) : '';
    if (!relative.startsWith('portfolio/')) return null;
    const tail = relative.slice('portfolio/'.length).replace(/\/$/, '');
    if (!tail || tail === 'index.php') return null;
    try { return decodeURIComponent(tail); } catch { return tail; }
  }
  function normalized(value) { return value.toLocaleLowerCase().replace(/[ _-]+/g, '-'); }
  function selectedCategory() {
    if (!data || currentCategory === null) return null;
    const exact = data.categories.find((category) => category.id === currentCategory);
    if (exact) return exact;
    const aliases = data.categories.filter((category) => normalized(category.id) === normalized(currentCategory));
    return aliases.length === 1 ? aliases[0] : null;
  }
  function categoryHref(id) {
    if (data && data.routes === 'path') return new URL(`portfolio/${id === null ? '' : encode(id)}`, base).href;
    if (data && data.routes === 'php') return new URL(`portfolio/index.php${id === null ? '' : `?category=${encode(id)}`}`, base).href;
    return new URL(`portfolio.html${id === null ? '' : `?category=${encode(id)}`}`, base).href;
  }
  function navigate(id) {
    currentCategory = id;
    search.value = '';
    window.history.pushState({}, '', categoryHref(id));
    render();
  }
  function navigationLink(id, className, text) {
    const link = element('a', className, text);
    link.href = categoryHref(id);
    link.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || (event.button !== undefined && event.button !== 0)) return;
      event.preventDefault();
      navigate(id);
    });
    return link;
  }
  function orderLink(className = 'sp-order', text = 'Order on WhatsApp ↗') {
    const link = element('a', className, text);
    link.href = WHATSAPP;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
  }
  function validImage(image, categoryId) {
    if (!image || typeof image.src !== 'string' || typeof image.title !== 'string') return false;
    try {
      const url = new URL(image.src, base);
      const folder = new URL(`assets/portfolio/${encode(categoryId)}/`, base);
      return url.origin === folder.origin && url.protocol === folder.protocol && url.pathname.startsWith(folder.pathname)
        && /\.(?:jpe?g|jfif|png|gif|webp|avif)$/i.test(url.pathname);
    } catch { return false; }
  }
  function validateIndex(raw) {
    if (!raw || raw.version !== 2 || !Array.isArray(raw.categories)) throw new Error('Invalid portfolio index');
    const seen = new Set();
    const categories = raw.categories.filter((category) => {
      if (!category || typeof category.id !== 'string' || !category.id || /^[.]/.test(category.id)
        || /[/\\\u0000]/.test(category.id) || typeof category.title !== 'string' || !Array.isArray(category.images) || seen.has(category.id)) return false;
      seen.add(category.id);
      return true;
    }).map((category) => ({ ...category, images: category.images.filter((image) => validImage(image, category.id)) }));
    return { version: 2, mode: raw.mode === 'live' ? 'live' : 'snapshot', routes: ['path', 'php'].includes(raw.routes) ? raw.routes : 'query', categories };
  }
  function showMessage(title, body) {
    $('portfolio-message-title').textContent = title;
    $('portfolio-message-body').textContent = body;
    $('portfolio-message').hidden = false;
  }
  function renderSidebar() {
    const links = $('portfolio-category-links');
    links.replaceChildren();
    const current = selectedCategory();
    const all = navigationLink(null, '', 'All portfolios');
    all.append(element('small', '', String(data.categories.length)));
    if (currentCategory === null) all.setAttribute('aria-current', 'page');
    links.append(all);
    data.categories.forEach((category) => {
      const link = navigationLink(category.id, '', category.title);
      link.append(element('small', '', String(category.images.length)));
      if (current && category.id === current.id) link.setAttribute('aria-current', 'page');
      links.append(link);
    });
  }
  function renderFolders(query) {
    foldersGrid.replaceChildren();
    const categories = data.categories.filter((category) => category.title.toLocaleLowerCase().includes(query));
    $('portfolio-count').textContent = `${categories.length} portfolio ${categories.length === 1 ? 'category' : 'categories'}`;
    categories.forEach((category, index) => {
      const card = navigationLink(category.id, 'sp-folder-card');
      card.setAttribute('aria-label', `${category.title}, ${category.images.length} designs. Open portfolio.`);
      const visual = element('div', 'sp-folder-visual');
      const cover = category.images.find((image) => /^cover\./i.test(image.filename || '')) || category.images[0];
      if (cover) {
        const image = element('img');
        image.src = new URL(cover.src, base).href;
        image.alt = '';
        image.loading = index < 6 ? 'eager' : 'lazy';
        image.decoding = 'async';
        image.addEventListener('error', () => { visual.replaceChildren(); visual.classList.add('sp-folder-placeholder'); });
        visual.append(image);
      } else {
        visual.classList.add('sp-folder-placeholder');
        visual.append(element('span', '', category.title.slice(0, 2).toLocaleUpperCase()));
      }
      const top = element('span', 'sp-folder-top', `PORTFOLIO / ${String(index + 1).padStart(2, '0')}`);
      const meta = element('div', 'sp-folder-meta');
      const count = category.images.length;
      meta.append(element('h2', '', category.title), element('p', '', count ? `${count} ${count === 1 ? 'design' : 'designs'} · Explore collection` : 'New work coming soon'), element('span', 'sp-folder-arrow', '↗'));
      card.append(visual, top, meta);
      foldersGrid.append(card);
    });
    if (!categories.length) showMessage(query ? 'No matching portfolios.' : 'New work is coming soon.', query ? 'Try a different category name or clear your search.' : 'Our design collections will appear here soon. Message us to discuss your project.');
  }
  function renderImages(category, query) {
    imagesGrid.replaceChildren();
    imagesGrid.setAttribute('data-category', category.id);
    visibleImages = category.images.filter((image) => `${image.title} ${image.filename || ''}`.toLocaleLowerCase().includes(query));
    $('portfolio-count').textContent = `${visibleImages.length} ${visibleImages.length === 1 ? 'design' : 'designs'} in ${category.title}`;
    visibleImages.forEach((image, index) => {
      const card = element('article', 'sp-design-card');
      const preview = element('button', 'sp-design-preview');
      preview.type = 'button';
      preview.setAttribute('aria-label', `Preview ${image.title}`);
      const photo = element('img');
      photo.src = new URL(image.src, base).href;
      photo.alt = image.title;
      photo.loading = index < 3 ? 'eager' : 'lazy';
      photo.decoding = 'async';
      preview.append(photo, element('span', '', '⤢'));
      const info = element('div', 'sp-design-info');
      const format = (image.filename || '').split('.').pop().toLocaleUpperCase();
      info.append(element('span', 'sp-design-tag', `${category.title}${format ? ` / ${format}` : ''}`), element('h2', '', image.title));
      const actions = element('div', 'sp-design-actions');
      const previewAction = element('button', 'sp-preview-button', 'Preview');
      previewAction.type = 'button';
      previewAction.setAttribute('aria-label', `Preview ${image.title}`);
      actions.append(orderLink(), previewAction);
      info.append(actions);
      preview.addEventListener('click', () => openPreview(index, preview));
      previewAction.addEventListener('click', () => openPreview(index, previewAction));
      photo.addEventListener('error', () => {
        preview.replaceChildren(element('div', 'sp-image-error', 'This image is being updated. Please try again shortly.'));
        preview.disabled = true;
        previewAction.disabled = true;
      });
      card.append(preview, info);
      imagesGrid.append(card);
    });
    if (!visibleImages.length) showMessage(query ? 'No matching designs.' : 'New work is coming soon.', query ? 'Try a different keyword or clear your search.' : `We’re preparing designs for ${category.title}. Message us to ask about this service.`);
  }
  function renderMain() {
    $('portfolio-message').hidden = true;
    $('portfolio-notice').hidden = true;
    const category = selectedCategory();
    const query = search.value.trim().toLocaleLowerCase();
    const overview = currentCategory === null;
    foldersGrid.hidden = !overview;
    imagesGrid.hidden = overview;
    $('portfolio-breadcrumb-category').hidden = overview;
    $('portfolio-back').href = categoryHref(null);
    if (overview) {
      const heading = $('portfolio-title');
      heading.replaceChildren(document.createTextNode('The work.'), element('br'), element('span', '', 'In detail.'));
      $('portfolio-description').textContent = 'Our designs, from first introductions to everyday details. Explore a collection below.';
      document.title = 'Portfolio | Sampath Printers';
      renderFolders(query);
    } else if (category) {
      $('portfolio-title').textContent = category.title;
      $('portfolio-description').textContent = 'Explore the designs, open a closer preview, and order through WhatsApp.';
      $('portfolio-breadcrumb-category').textContent = category.title;
      document.title = `${category.title} | Sampath Printers`;
      renderImages(category, query);
    } else {
      imagesGrid.replaceChildren();
      $('portfolio-title').textContent = 'Portfolio unavailable';
      $('portfolio-breadcrumb-category').textContent = 'Category unavailable';
      $('portfolio-description').textContent = 'This collection may have been moved or renamed.';
      $('portfolio-count').textContent = 'Choose another category';
      showMessage('Choose another portfolio.', 'Use the categories on the left to explore our current designs.');
    }
  }
  function render() { if (data) { renderSidebar(); renderMain(); } }

  async function fetchLiveIndex() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 6000);
    try {
      const response = await fetch(new URL('portfolio-data.php', base).href, { cache: 'no-store', credentials: 'same-origin', signal: controller.signal });
      if (!response.ok || !(response.headers.get('content-type') || '').includes('application/json')) throw new Error('Portfolio scanner unavailable');
      return validateIndex(await response.json());
    } finally { window.clearTimeout(timeout); }
  }
  async function readIndex() {
    if (window.location.protocol !== 'file:') {
      try { return await fetchLiveIndex(); }
      catch (error) { if (sawLiveData) throw error; }
    }
    return validateIndex(window.SAMPATH_PORTFOLIO_INDEX);
  }
  async function loadPortfolio(quiet = false) {
    if (loading || (quiet && dialog.open)) return;
    loading = true;
    if (!quiet) refresh.disabled = true;
    try {
      const next = await readIndex();
      if (next.mode === 'live') sawLiveData = true;
      const fingerprint = JSON.stringify(next);
      if (fingerprint !== lastFingerprint) {
        data = next;
        lastFingerprint = fingerprint;
        render();
      }
      $('portfolio-connection').textContent = next.mode === 'live' ? 'Updated automatically' : 'Selected work';
      $('portfolio-connection').setAttribute('data-live', String(next.mode === 'live'));
      if (next.mode === 'live' && !pollingStarted) {
        pollingStarted = true;
        window.setInterval(() => { if (!document.hidden) loadPortfolio(true); }, 4000);
      }
    } catch {
      if (data) {
        $('portfolio-connection').textContent = 'Reconnecting…';
        $('portfolio-connection').setAttribute('data-live', 'false');
      } else {
        $('portfolio-connection').textContent = 'Portfolio unavailable';
        $('portfolio-count').textContent = 'Unable to load designs';
        showMessage('The portfolio is temporarily unavailable.', window.location.protocol === 'file:' ? 'Extract the complete download, then open portfolio.html. Keep the index, scripts and assets together.' : 'Please try refreshing, or message us to see recent work.');
      }
    } finally {
      loading = false;
      refresh.disabled = false;
      foldersGrid.setAttribute('aria-busy', 'false');
      imagesGrid.setAttribute('aria-busy', 'false');
    }
  }
  function showPreview(index) {
    previewIndex = (index + visibleImages.length) % visibleImages.length;
    const image = visibleImages[previewIndex];
    $('portfolio-lightbox-image').src = new URL(image.src, base).href;
    $('portfolio-lightbox-image').alt = image.title;
    $('portfolio-lightbox-caption').textContent = image.title;
    $('portfolio-lightbox-category').textContent = selectedCategory().title;
    $('portfolio-lightbox-position').textContent = `${previewIndex + 1} / ${visibleImages.length}`;
    $('portfolio-lightbox-prev').disabled = visibleImages.length < 2;
    $('portfolio-lightbox-next').disabled = visibleImages.length < 2;
  }
  function openPreview(index, source) {
    if (typeof dialog.showModal !== 'function') {
      window.open(new URL(visibleImages[index].src, base).href, '_blank', 'noopener');
      return;
    }
    returnFocus = source;
    showPreview(index);
    dialog.showModal();
    document.documentElement.classList.add('portfolio-modal-open');
    $('portfolio-lightbox-close').focus();
  }
  $('portfolio-lightbox-close').addEventListener('click', () => dialog.close());
  $('portfolio-lightbox-prev').addEventListener('click', () => showPreview(previewIndex - 1));
  $('portfolio-lightbox-next').addEventListener('click', () => showPreview(previewIndex + 1));
  dialog.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); showPreview(previewIndex + (event.key === 'ArrowRight' ? 1 : -1)); }
  });
  dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    document.documentElement.classList.remove('portfolio-modal-open');
    if (returnFocus && returnFocus.isConnected) returnFocus.focus();
  });
  search.addEventListener('input', () => { if (data) renderMain(); });
  $('portfolio-clear').addEventListener('click', () => navigate(null));
  $('portfolio-back').addEventListener('click', (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault(); navigate(null);
  });
  refresh.addEventListener('click', () => loadPortfolio());
  window.addEventListener('popstate', () => { currentCategory = readCategory(); search.value = ''; render(); });
  window.addEventListener('pageshow', (event) => { if (event.persisted) loadPortfolio(true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && sawLiveData) loadPortfolio(true); });
  loadPortfolio();
})();
