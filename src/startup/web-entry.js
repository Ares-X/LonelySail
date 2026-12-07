// Online build only. The offline build embeds the runtime and its textures directly.
(() => {
  const url = document.currentScript.dataset.game;
  const cover = document.querySelector('#cover-art img');
  const direct = bootRoot.hasAttribute('data-direct-voyage') || document.hidden;
  bootRoot.setAttribute('data-entry-scheduled', '');

  function afterCover(callback, limit) {
    if (direct || !cover || cover.complete) return callback();
    const timer = setTimeout(start, limit);
    function start() {
      clearTimeout(timer);
      cover.removeEventListener('load', start);
      cover.removeEventListener('error', start);
      callback();
    }
    cover.addEventListener('load', start);
    cover.addEventListener('error', start);
  }

  afterCover(() => {
    for (const image of document.querySelectorAll('[data-coast-src]')) {
      image.src = image.dataset.coastSrc;
    }
  }, 750);

  afterCover(() => {
    function run() {
      const script = document.createElement('script');
      script.src = url;
      script.fetchPriority = 'high';
      script.onerror = () => showError('航行程序下载失败。请检查网络后刷新页面。');
      script.onload = () => {
        if (bootRoot.dataset.boot === 'loading' && !bootRoot.hasAttribute('data-controls-ready'))
          showError('航行程序未完整载入，请刷新页面。');
      };
      startVoyageRuntime(() => document.head.appendChild(script));
    }
    if (direct || document.hidden) return run();

    const preload = document.createElement('link');
    preload.rel = 'preload';
    preload.as = 'script';
    preload.href = url;
    preload.fetchPriority = 'high';
    document.head.appendChild(preload);
    // Warm caches can deliver the whole game in one task. Present the cover
    // before synchronous WebGL setup; hidden tabs also need a way to proceed.
    let started = false, paintObserver;
    function runOnce() {
      if (started) return;
      started = true;
      clearTimeout(fallback);
      paintObserver?.disconnect();
      run();
    }
    const fallback = setTimeout(runOnce, 150);
    if (performance.getEntriesByName('first-contentful-paint').length) return runOnce();
    if (window.PerformanceObserver?.supportedEntryTypes?.includes('paint')) {
      paintObserver = new PerformanceObserver(list => {
        if (list.getEntriesByName('first-contentful-paint').length) runOnce();
      });
      paintObserver.observe({type:'paint', buffered:true});
    } else {
      requestAnimationFrame(() => requestAnimationFrame(runOnce));
    }
  }, 250);
})();
