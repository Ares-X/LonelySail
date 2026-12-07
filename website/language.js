(() => {
  const picker = document.querySelector('details.language');
  if (!picker) return;

  const summary = picker.querySelector('summary');
  const options = new Map([...picker.querySelectorAll('a[data-language]')].map(link => [link.dataset.language, link]));
  const preferenceKey = 'lonelysail.website.language';

  // A bookmarked chapter or a link from within the handbook keeps its language.
  const landing = location.pathname === '/' || location.pathname === '/discover/';
  const referrer = document.referrer && new URL(document.referrer);
  const withinHandbook = referrer && referrer.origin === location.origin && referrer.pathname.startsWith(location.pathname);
  if (landing && !location.search && !location.hash && !withinHandbook) {
    let preferred;
    try { preferred = localStorage.getItem(preferenceKey); } catch { /* storage is optional */ }
    if (!options.has(preferred)) {
      for (const tag of navigator.languages || [navigator.language]) {
        const language = tag.toLowerCase().split('-')[0];
        preferred = language === 'zh' ? 'zh-CN' : language;
        if (options.has(preferred)) break;
      }
    }
    if (options.has(preferred) && preferred !== document.documentElement.lang) {
      document.documentElement.dataset.languageRedirect = 'true';
      location.replace(options.get(preferred).href);
      return;
    }
  }

  function retainLocation() {
    for (const link of options.values()) {
      link.search = location.search;
      link.hash = location.hash;
    }
  }

  // Keep native link actions (open in new tab, copy address, keyboard activation).
  retainLocation();
  addEventListener('hashchange', retainLocation);
  addEventListener('popstate', retainLocation);
  addEventListener('pageshow', retainLocation);
  picker.addEventListener('toggle', retainLocation);
  picker.addEventListener('pointerdown', retainLocation);
  picker.addEventListener('contextmenu', retainLocation);
  function choose(event) {
    const link = event.target.closest('a[data-language]');
    if (!link) return;
    retainLocation();
    try { localStorage.setItem(preferenceKey, link.dataset.language); } catch { /* native links still work */ }
  }
  picker.addEventListener('click', choose);
  picker.addEventListener('auxclick', event => { if (event.button === 1) choose(event); });

  picker.addEventListener('keydown', event => {
    if (event.key === 'Escape' && picker.open) {
      event.preventDefault();
      picker.open = false;
      summary.focus();
    }
  });
  document.addEventListener('click', event => { if (picker.open && !picker.contains(event.target)) picker.open = false; });
  picker.addEventListener('focusout', event => {
    if (event.relatedTarget && !picker.contains(event.relatedTarget)) picker.open = false;
  });
})();
