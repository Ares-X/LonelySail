'use strict';

const {createHash} = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const storage = {
  prefix:'lonelysail-web-v1-',
  ledger:'lonelysail-web-pages',
  shaderUse:'/__lonelysail-webgl2-used__',
};
const fingerprint = /^(?:game|glsl(?=\.[a-f0-9]{16}\.json$)|assets\/(?:[\w-]+\/)+[\w-]+)\.([a-f0-9]{16})\.[a-z0-9]+$/;

async function verified(response, digest) {
  if (!response || response.status !== 200 || response.redirected) return false;
  const bytes = await response.clone().arrayBuffer();
  const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
    byte => byte.toString(16).padStart(2,'0')).join('');
  return actual.startsWith(digest);
}

// Runs in the published game page before the startup script. Returns null when the page has no
// controlling worker: a first visit installs the cache only after the game is ready, so the
// loader alone owns a cold start. Otherwise returns update(progress), called by web-entry.js
// before the game program runs: it reads the remote sw.js (the release manifest) and, if it
// names another release, lets the new worker copy unchanged files from this cache and download
// the rest. Resolves true once the new release controls the page (reload into it), false to
// start the cached release: same release, offline, the network is silent, or the update failed.
function cacheClient(release, shaders, storage, verified) {
  if (!window.isSecureContext || window.top !== window || !('serviceWorker' in navigator)) return null;
  const sw = navigator.serviceWorker, root = document.documentElement;
  if (shaders) {
    const [path, digest] = shaders, url = new URL('/'+path, location.origin).href;
    const cacheName = storage.prefix + release, useKey = new URL(storage.shaderUse, location.origin).href;
    // The first WebGL2 launch is still uncontrolled. Save the response it uses, and
    // record WebGL2 use so subsequent updates can prepare new shaders before activation.
    window.lonelySailGLSL = async () => {
      const saved = await caches.match(url, {cacheName, ignoreVary:true}).catch(() => null);
      const response = saved ?? await fetch(url);
      if (!response.ok) return response;
      if (!saved && !await verified(response, digest)) throw Error('Invalid game asset: '+url);
      try {
        const ledger = await caches.open(storage.ledger);
        if (!await ledger.match(useKey)) await ledger.put(useKey, new Response('used'));
        if (!saved) await (await caches.open(cacheName)).put(url, response.clone());
      } catch (error) {
        console.warn('Could not prepare WebGL2 shaders for offline use.', error);
      }
      return response;
    };
  }
  if (!sw.controller) {
    const observer = new MutationObserver(start);
    function start() {
      if (root.dataset.boot !== 'ready') return;
      observer.disconnect();
      sw.register('/sw.js', {scope:'/', updateViaCache:'none'}).catch(() => {});
    }
    observer.observe(root, {attributes:true, attributeFilter:['data-boot']});
    start();
    return null;
  }
  // The worker keeps this release's files while this page is open, even after a newer one takes over.
  sw.controller.postMessage({type:'lonelysail-client', release});
  return progress => new Promise(resolve => {
    // Without a word from the network or the installer for this long, start the cached release.
    // The installation goes on in the background and the next start takes it at once.
    const silence = 5000;
    let timer, settled = false;
    const settle = updated => { if (!settled) { settled = true; clearTimeout(timer); resolve(updated); } };
    const listen = () => { clearTimeout(timer); timer = setTimeout(() => settle(false), silence); };
    listen();
    sw.addEventListener('message', event => {
      if (settled || event.data?.type !== 'lonelysail-update') return;
      progress(event.data.done, event.data.total);
      listen();
    });
    sw.startMessages();
    sw.getRegistration().then(registration => registration.update().then(() => {
      const next = registration.installing || registration.waiting;
      if (!next) return settle(false);
      const follow = () => {
        if (settled) return;
        if (next.state === 'redundant') settle(false);
        else if (next.state === 'installed') {
          // No voyage has begun in this page, so the new release can take over now. Pages already
          // sailing keep running and keep their files (see the worker's ledger).
          clearTimeout(timer);
          sw.addEventListener('controllerchange', () => settle(true), {once:true});
          next.postMessage('take-over');
        }
      };
      next.addEventListener('statechange', follow);
      follow();
    })).catch(() => settle(false));
  });
}

// Serialised into sw.js with a manifest from the exact published build. sw.js is the release
// manifest the page compares: no-cache, and it changes whenever the shell or any file does.
function worker(release, shellHash, entries, shaders, fingerprintSource, storage, verified) {
  const {prefix, ledger:ledgerName} = storage;
  const name = prefix + release;
  const shell = new URL('/', self.location.origin).href;
  const assets = new Map(entries.map(([path, digest]) => [new URL('/'+path, shell).href, digest]));
  const fingerprint = new RegExp(fingerprintSource);
  const required = [shell, ...assets.keys()];
  const shaderUseKey = new URL(storage.shaderUse, shell).href;
  // Older release caches this installation found; each is deleted once no open page runs it.
  const cleanupKey = new URL('/__lonelysail-cache-cleanup__', shell).href;
  // Which release each open page runs, shared by every release's worker.
  const ledgerKey = new URL('/__lonelysail-pages__', shell).href;
  async function report(done, total) {
    for (const client of await self.clients.matchAll({type:'window', includeUncontrolled:true}))
      client.postMessage({type:'lonelysail-update', done, total});
  }
  async function install() {
    try {
      const cache = await caches.open(name);
      const older = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name);
      const previous = await Promise.all(older.map(key => caches.open(key)));
      // For a previous WebGL2 user, the new version must be able to reopen offline
      // as soon as it activates. Other browsers download shaders only on first use.
      let installAssets = assets;
      if (shaders && await caches.match(shaderUseKey, {cacheName:ledgerName})) {
        const [path, digest] = shaders, url = new URL('/'+path, shell).href;
        // On the first WebGL2 visit the page may have already saved this response.
        if (!await cache.match(url, {ignoreVary:true})) installAssets = [...assets, [url, digest]];
      }
      const missing = [];
      // A file with the same fingerprinted URL was verified when it was stored: copy it, download the rest.
      for (const [url, digest] of installAssets) {
        let response;
        for (const candidate of previous) if ((response = await candidate.match(url, {ignoreVary:true}))) break;
        if (response) await cache.put(url, response);
        else missing.push([url, digest]);
      }
      const total = missing.length + 1;
      let done = 0;
      await report(done, total);
      const page = await fetch(shell, {cache:'reload'});
      if (!await verified(page, shellHash)) throw Error('Game shell changed during installation');
      await cache.put(shell, page);
      await report(++done, total);
      const results = await Promise.allSettled(Array.from({length:4}, async () => {
        while (missing.length) {
          const [url, digest] = missing.shift();
          let response = await fetch(url);
          if (!await verified(response, digest)) {
            response = await fetch(url, {cache:'reload'});
            if (!await verified(response, digest)) throw Error('Invalid game asset: '+url);
          }
          await cache.put(url, response);
          await report(++done, total);
        }
      }));
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      await cache.put(cleanupKey, new Response(JSON.stringify(older)));
    } catch (error) {
      // The release that was active stays complete and in use.
      await caches.delete(name).catch(() => {});
      throw error;
    }
  }
  let ledger = Promise.resolve();
  // Record a page's release, forget closed pages, and delete older caches no open page runs.
  function prune(page, pageRelease) {
    ledger = ledger.then(async () => {
      const store = await caches.open(ledgerName);
      const pages = await (await store.match(ledgerKey))?.json() ?? {};
      if (page) pages[page] = prefix + pageRelease;
      const open = new Set((await self.clients.matchAll({type:'window', includeUncontrolled:true})).map(client => client.id));
      for (const id of Object.keys(pages)) if (!open.has(id)) delete pages[id];
      await store.put(ledgerKey, new Response(JSON.stringify(pages)));
      const cache = await caches.open(name), record = await cache.match(cleanupKey);
      if (!record) return;
      const inUse = new Set(Object.values(pages)), kept = [];
      for (const key of await record.json()) {
        if (inUse.has(key)) kept.push(key);
        else await caches.delete(key);
      }
      if (kept.length) await cache.put(cleanupKey, new Response(JSON.stringify(kept)));
      else await cache.delete(cleanupKey);
    }).catch(() => {});
    return ledger;
  }
  self.addEventListener('install', event => event.waitUntil(install()));
  self.addEventListener('message', event => {
    // Only a starting page asks this (cacheClient); one already at sea never does.
    if (event.data === 'take-over') self.skipWaiting();
    else if (event.data?.type === 'lonelysail-client' && typeof event.data.release === 'string')
      event.waitUntil(prune(event.source.id, event.data.release));
  });
  self.addEventListener('activate', event => event.waitUntil(prune()));
  async function navigate(request) {
    try {
      const cache = await caches.open(name);
      const present = new Set((await cache.keys()).map(key => key.url));
      if (required.every(url => present.has(url))) {
        const page = await cache.match(shell, {ignoreVary:true});
        if (page) return page;
      }
    } catch {}
    const response = await fetch(request);
    // Repair a missing shell only if it is still the exact active release.
    try {
      if (await verified(response, shellHash)) await (await caches.open(name)).put(shell, response.clone());
    } catch {}
    return response;
  }
  async function asset(request) {
    try {
      const cache = await caches.open(name);
      const response = await cache.match(request, {ignoreVary:true});
      if (response) return response;
    } catch {}
    const response = await fetch(request);
    // An evicted entry can be restored without a new deployment. Never retain
    // an error page, partial response or a different file under an old hash.
    try {
      if (await verified(response, assets.get(request.url)))
        await (await caches.open(name)).put(request.url, response.clone());
    } catch {}
    return response;
  }
  // A page still running an older release asks for files the new deployment no longer serves.
  async function olderAsset(request) {
    return await caches.match(request, {ignoreVary:true}).catch(() => null) ?? fetch(request);
  }
  self.addEventListener('fetch', event => {
    const request = event.request, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin ||
        request.headers.has('range') || request.headers.has('authorization')) return;
    if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
      event.respondWith(navigate(request));
    } else if (assets.has(url.href)) {
      event.respondWith(asset(request));
    } else if (fingerprint.test(url.pathname.slice(1))) {
      event.respondWith(olderAsset(request));
    }
  });
}

function addLocalCache(files, html, paths, shaderPath = null) {
  function entry(path) {
    const match = path.match(fingerprint), bytes = files.get(path);
    if (!match || bytes === undefined || !hash(bytes).startsWith(match[1]))
      throw Error('Invalid fingerprinted game resource: '+path);
    return [path, match[1]];
  }
  const entries = [...new Set(paths)].sort().map(entry);
  const shaders = shaderPath && entry(shaderPath);
  if (!html.includes('</head>')) throw Error('Game shell has no closing head');
  const verify = verified.toString();
  const release = hash(JSON.stringify([html, entries, shaders, storage, cacheClient.toString(), worker.toString(), verify])).slice(0,24);
  // Before the startup scripts, which call it.
  html = html.replace('</head>', () => '<script>window.lonelySailRelease=('+cacheClient.toString()+')('+
    [release, shaders, storage].map(v=>JSON.stringify(v)).join(',')+','+verify+');</script>\n</head>');
  const shellHash = hash(html);
  files.set('sw.js', '('+worker.toString()+')('+[release, shellHash, entries, shaders, fingerprint.source, storage]
    .map(v=>JSON.stringify(v)).join(',')+','+verify+');\n');
  return html;
}

module.exports = {addLocalCache};
