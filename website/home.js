(() => {
  if (document.documentElement.dataset.languageRedirect === 'true') return;
  const labels = document.currentScript.dataset;
  const cover = document.querySelector('.sail-cover');
  const art = cover.querySelector('.sail-cover-art');
  const poster = art.querySelector('.hero-image');
  const observer = art.querySelector('.sail-passage');
  const replay = art.querySelector('.sail-replay');
  const controls = cover.querySelector('.sail-controls');
  const caption = controls.querySelector('.sail-scene-name');
  const motion = controls.querySelector('.sail-motion');
  const scenes = [...cover.querySelector('.sail-scenes').content.querySelectorAll('[data-view]')];
  const dialog = document.querySelector('#film');
  const trigger = document.querySelector('#watch-film');
  const film = dialog.querySelector('video');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const sceneDuration = 12000;
  const viewingKey = 'lonelysail.website.opening';

  // Remember only presentation choices. Private windows can still draw a fresh passage.
  function remembered(store) {
    const fallback = history.state?.[viewingKey]?.[store];
    if (fallback) return fallback;
    try { return JSON.parse(window[store].getItem(viewingKey)) || {}; }
    catch { return {}; }
  }
  function remember(store, value) {
    try {
      window[store].setItem(viewingKey, JSON.stringify(value));
      if (!history.state?.[viewingKey]?.[store]) return;
    } catch { /* A tab can remember its opening when Web Storage is unavailable. */ }
    try {
      const choices = {...history.state?.[viewingKey], [store]:value};
      history.replaceState({...history.state, [viewingKey]:choices}, '');
    } catch { /* With all storage disabled each visit still gets a random scene. */ }
  }
  function pick(items) { return items[Math.floor(Math.random() * items.length)]; }

  const lastOpening = remembered('localStorage');
  const lastViewed = remembered('sessionStorage');
  const ids = scenes.map(item => item.dataset.view);
  function drawScene(remaining, previous, justViewed) {
    let choices = remaining.filter(id => id !== previous && id !== justViewed);
    if (!choices.length) {
      remaining.push(...ids.filter(id => !remaining.includes(id)));
      choices = remaining.filter(id => id !== previous && id !== justViewed);
    }
    const id = pick(choices);
    remaining.splice(remaining.indexOf(id), 1);
    return scenes.find(item => item.dataset.view === id);
  }

  function conditionsFor(passage, previous, justViewed) {
    const from = Number(passage.dataset.from), to = Number(passage.dataset.to);
    const quarters = [];
    for (let q = from * 4; q < to * 4; q++) {
      const h = Math.floor(q / 4) % 24;
      if (h !== previous.hour && h !== justViewed.hour) quarters.push(q);
    }
    const hour = ((pick(quarters) + Math.random()) / 4) % 24;
    const band = pick([0,1,2,3].filter(n => n !== previous.band && n !== justViewed.band));
    return {hour, weather:(band + Math.random()) / 4, phase:Math.random() * 90, band};
  }

  const previousBag = Array.isArray(lastOpening.remaining) ? lastOpening.remaining : [];
  const openingBag = ids.filter(id => previousBag.includes(id));
  let scene = drawScene(openingBag, lastOpening.id, lastViewed.id);
  let conditions = conditionsFor(scene, lastOpening, lastViewed);
  let remaining = ids.filter(id => id !== scene.dataset.view);
  let paused = reduce.matches, visible = false, starting = false, useReplay = false;
  let ready = false, awaitingFrame = false, timer, watchdog, pending = false, request = 0, failedClip = '';
  const observerOrigin = location.origin;
  function send(type, data) {
    if (ready) observer.contentWindow.postMessage({type, ...data}, observerOrigin);
  }
  function present() {
    awaitingFrame = true;
    send('lonelysail:scene', {id:scene.dataset.view, ...conditions});
    send('lonelysail:motion', {running:shouldRun()});
  }
  function watchObserver() {
    clearTimeout(watchdog);
    if (shouldRun() && starting && (!ready || awaitingFrame)) watchdog = setTimeout(switchToReplay, 30000);
  }

  function describeScene() {
    const id = scene.dataset.view;
    cover.dataset.scene = id;
    poster.src = scene.dataset.src;
    poster.alt = scene.dataset.alt;
    caption.textContent = scene.textContent;
    const view = {id, hour:Math.floor(conditions.hour), band:conditions.band};
    remember('sessionStorage', view);
    return view;
  }
  remember('localStorage', {...describeScene(), remaining:openingBag});

  function shouldRun() {
    return visible && !paused && !document.hidden && !dialog.open;
  }
  function scheduleRotation() {
    clearTimeout(timer);
    if (!pending && shouldRun() && !reduce.matches && cover.dataset.surface) {
      timer = setTimeout(advance, sceneDuration);
    }
  }
  async function advance() {
    if (!shouldRun() || reduce.matches) return;
    pending = true;
    const ticket = ++request;
    const nextBag = remaining.slice();
    const next = drawScene(nextBag,scene.dataset.view);
    const valid = () => ticket === request && shouldRun() && !reduce.matches;
    try {
      const image = new Image();
      image.src = next.dataset.src;
      await image.decode();
      if (!valid()) return;
      // Dissolve the outgoing game frame over the next captured view before moving the camera.
      const surface = cover.dataset.surface === 'live' ? observer : replay;
      poster.src = image.src;
      cover.dataset.dissolving = '';
      await Promise.allSettled((surface.getAnimations?.() || []).map(animation => animation.finished));
      if (!valid()) return;
      conditions = conditionsFor(next, {hour:Math.floor(conditions.hour), band:conditions.band}, {});
      scene = next;
      remaining = nextBag;
      delete cover.dataset.dissolving;
      describeScene();
      delete cover.dataset.surface;
      if (useReplay) { failedClip = ''; replay.pause(); }
      else present();
    } catch { /* Continue the current voyage when the next cover is unavailable. */ }
    finally {
      if (ticket === request) { pending = false; syncMotion(); }
    }
  }
  function syncMotion() {
    const running = shouldRun();
    if (!running || reduce.matches) {
      if (pending) {
        ++request;
        pending = false;
        delete cover.dataset.dissolving;
        poster.src = scene.dataset.src;
      }
    }
    cover.dataset.motion = running ? 'running' : 'still';
    motion.toggleAttribute('data-paused', paused);
    motion.title = paused ? labels.play : labels.pause;
    motion.setAttribute('aria-label', motion.title);
    if (useReplay) {
      if (!running) replay.pause();
      else if (failedClip !== scene.dataset.passage) {
        if (replay.getAttribute('src') !== scene.dataset.passage) {
          delete cover.dataset.surface;
          replay.src = scene.dataset.passage;
        }
        if (replay.paused) replay.play().catch(error => {
          if (error.name === 'NotAllowedError' && shouldRun()) { paused = true; syncMotion(); }
        });
      }
    } else if (ready) send('lonelysail:motion', {running});
    else if (running && !starting) {
      starting = true;
      observer.src = cover.dataset.renderer;
    }
    watchObserver();
    scheduleRotation();
  }

  function switchToReplay() {
    if (useReplay) return;
    useReplay = true;
    ready = false;
    starting = false;
    observer.remove();
    delete cover.dataset.surface;
    syncMotion();
  }
  window.addEventListener('message', event => {
    if (useReplay || event.origin !== observerOrigin || event.source !== observer.contentWindow) return;
    switch (event.data?.type) {
      case 'lonelysail:ready':
        ready = true;
        present();
        watchObserver();
        break;
      case 'lonelysail:presented':
        if (ready && event.data.id === scene.dataset.view) {
          awaitingFrame = false;
          cover.dataset.surface = 'live';
          syncMotion();
        }
        break;
      case 'lonelysail:error':
        switchToReplay();
        break;
    }
  });
  observer.addEventListener('error', switchToReplay);
  observer.addEventListener('load', () => {
    if (!starting || useReplay) return;
    const doc = observer.contentDocument;
    if (!doc || (doc.URL !== 'about:blank' && !doc.documentElement.hasAttribute('data-observer'))) switchToReplay();
  });
  replay.addEventListener('playing', () => {
    if (useReplay && cover.dataset.surface !== 'replay') {
      cover.dataset.surface = 'replay';
      scheduleRotation();
    }
  });
  replay.addEventListener('error', () => {
    if (!useReplay) return;
    failedClip = replay.getAttribute('src');
    cover.dataset.surface = 'poster';
    scheduleRotation();
  });
  motion.addEventListener('click', () => { paused = !paused; syncMotion(); });
  document.addEventListener('visibilitychange', syncMotion);
  reduce.addEventListener('change', () => { paused = reduce.matches; syncMotion(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncMotion(); }).observe(cover);
  } else { visible = true; }
  controls.hidden = false;
  syncMotion();

  if (typeof dialog.showModal === 'function') {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal(); syncMotion();
      if (!film.hasAttribute('src')) film.src = trigger.href;
      film.play().catch(() => {});
    });
    dialog.addEventListener('close', () => { film.pause(); syncMotion(); });
    film.addEventListener('error', () => {
      const link = document.createElement('a');
      link.href = trigger.href;
      link.textContent = labels.direct;
      document.querySelector('#film-note').replaceChildren(labels.error + ' ', link);
    });
  }
})();
