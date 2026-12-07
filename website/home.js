(() => {
  const labels = document.currentScript.dataset;
  const cover = document.querySelector('.sail-cover');
  const poster = cover.querySelector('.hero-image');
  const canvas = cover.querySelector('.sail-passage');
  const replay = cover.querySelector('.sail-replay');
  const controls = cover.querySelector('.sail-controls');
  const motion = cover.querySelector('.sail-motion');
  const sceneButtons = [...cover.querySelectorAll('[data-view]')];
  const dialog = document.querySelector('#film');
  const trigger = document.querySelector('#watch-film');
  const film = dialog.querySelector('video');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let visible = false;
  let starting = false;
  let useReplay = false;
  let renderer;
  let scene = sceneButtons.find(button => button.dataset.view === cover.dataset.scene);
  let request = 0;

  function shouldRun() {
    return visible && !paused && !document.hidden && !dialog.open;
  }

  function syncMotion() {
    const running = shouldRun();
    cover.dataset.motion = running ? 'running' : 'still';
    motion.toggleAttribute('data-paused', paused);
    motion.title = paused ? labels.play : labels.pause;
    motion.setAttribute('aria-label', motion.title);
    if (useReplay) {
      if (!running) { replay.pause(); return; }
      if (replay.getAttribute('src') !== scene.dataset.passage) {
        delete cover.dataset.surface;
        replay.src = scene.dataset.passage;
      }
      replay.play().catch(error => {
        if (error.name === 'NotAllowedError' && shouldRun()) { paused = true; syncMotion(); }
      });
    } else if (renderer) {
      renderer.setRunning(running);
    } else if (running && !starting) {
      startRenderer();
    }
  }

  function switchToReplay() {
    if (useReplay) return;
    useReplay = true;
    if (renderer) { renderer.dispose(); renderer = null; }
    delete cover.dataset.surface;
    syncMotion();
  }

  async function startRenderer() {
    starting = true;
    try {
      const script = document.createElement('script');
      script.src = cover.dataset.renderer;
      await new Promise((resolve, reject) => {
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
      });
      if (useReplay) return;
      const initialScene = scene.dataset.view;
      const engine = await window.LonelySailBackdrop.create(canvas, initialScene);
      if (!engine) throw Error('Scene unavailable');
      if (useReplay) { engine.dispose(); return; }
      renderer = engine;
      if (scene.dataset.view !== initialScene) await renderer.setScene(scene.dataset.view);
      if (useReplay) return;
      cover.dataset.surface = 'live';
      syncMotion();
    } catch {
      switchToReplay();
    }
  }

  canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); switchToReplay(); });
  replay.addEventListener('playing', () => { if (useReplay) cover.dataset.surface = 'replay'; });
  replay.addEventListener('error', () => {
    if (useReplay) {
      delete cover.dataset.surface;
      paused = true;
      replay.removeAttribute('src');
      syncMotion();
    }
  });
  motion.addEventListener('click', () => { paused = !paused; syncMotion(); });
  document.addEventListener('visibilitychange', syncMotion);
  reduce.addEventListener('change', () => { paused = reduce.matches; syncMotion(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; syncMotion(); }).observe(cover);
  } else { visible = true; }
  controls.hidden = false;
  syncMotion();

  for (const button of sceneButtons) {
    button.addEventListener('click', async () => {
      const ticket = ++request;
      if (button === scene) return;
      const image = new Image();
      image.src = button.dataset.src;
      try { await image.decode(); } catch { return; }
      if (ticket !== request) return;
      scene = button;
      poster.src = image.src;
      poster.alt = button.dataset.alt;
      cover.dataset.scene = button.dataset.view;
      for (const item of sceneButtons) item.setAttribute('aria-pressed', String(item === button));
      if (useReplay) { delete cover.dataset.surface; replay.pause(); }
      if (renderer) {
        try { await renderer.setScene(button.dataset.view); }
        catch { if (ticket === request) switchToReplay(); }
      }
      syncMotion();
    });
  }

  if (typeof dialog.showModal === 'function') {
    trigger.setAttribute('aria-haspopup', 'dialog');
    trigger.addEventListener('click', event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      dialog.showModal();
      syncMotion();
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
