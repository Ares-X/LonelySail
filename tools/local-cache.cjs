'use strict';

const {createHash} = require('node:crypto');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = /^(?:game|assets\/(?:[\w-]+\/)+[\w-]+)\.([a-f0-9]{16})\.[a-z0-9]+$/;

// Register only after the initial game is ready. The existing loader owns cold
// startup, and registration/storage failure must never interrupt the voyage.
function registerCache() {
  if (!window.isSecureContext || window.top !== window || !('serviceWorker' in navigator)) return;
  const root = document.documentElement;
  const observer = new MutationObserver(start);
  function start() {
    if (root.dataset.boot !== 'ready') return;
    observer.disconnect();
    navigator.serviceWorker.register('/sw.js', {scope:'/', updateViaCache:'none'})
      .then(registration => navigator.serviceWorker.controller && registration.update())
      .catch(() => {});
  }
  observer.observe(root, {attributes:true, attributeFilter:['data-boot']});
  start();
}

// Serialised into sw.js with a manifest from the exact published build.
function worker(release, shellHash, entries) {
  const prefix = 'lonelysail-web-v1-';
  const name = prefix + release;
  const shell = new URL('/', self.location.origin).href;
  const assets = new Map(entries.map(([path, digest]) => [new URL('/'+path, shell).href, digest]));
  const required = [shell, ...assets.keys()];
  const cleanupKey = new URL('/__lonelysail-cache-cleanup__', shell).href;
  async function verified(response, digest) {
    if (!response || response.status !== 200 || response.redirected) return false;
    const bytes = await response.clone().arrayBuffer();
    const actual = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
      byte => byte.toString(16).padStart(2,'0')).join('');
    return actual.startsWith(digest);
  }
  async function install() {
    try {
      const cache = await caches.open(name);
      const oldNames = (await caches.keys()).filter(key => key.startsWith(prefix) && key !== name);
      const previous = await Promise.all(oldNames.map(key => caches.open(key)));
      const page = await fetch(shell, {cache:'reload'});
      if (!await verified(page, shellHash)) throw Error('Game shell changed during installation');
      await cache.put(shell, page);
      const queue = Array.from(assets);
      // Bound concurrency and do not duplicate network transfers for unchanged hashes.
      const results = await Promise.allSettled(Array.from({length:4}, async () => {
        while (queue.length) {
          const [url, digest] = queue.shift();
          let response, valid = false;
          for (const candidate of [cache, ...previous]) {
            response = await candidate.match(url, {ignoreVary:true});
            if (await verified(response, digest)) { valid = true; break; }
          }
          if (!valid) {
            response = await fetch(url);
            if (!await verified(response, digest)) {
              response = await fetch(url, {cache:'reload'});
              if (!await verified(response, digest)) throw Error('Invalid game asset: '+url);
            }
          }
          await cache.put(url, response);
        }
      }));
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
      await cache.put(cleanupKey, new Response(JSON.stringify(oldNames)));
    } catch (error) {
      await caches.delete(name).catch(() => {});
      throw error;
    }
  }
  self.addEventListener('install', event => event.waitUntil(install()));
  // The active release asks a waiting one to take over when the last tab reloads (see navigate).
  self.addEventListener('message', event => { if (event.data === 'take-over') self.skipWaiting(); });
  // Default lifecycle: do not claim existing pages or interrupt an active voyage.
  self.addEventListener('activate', event => event.waitUntil((async () => {
    // The old controlled tabs have closed. Prune only caches recorded by this
    // installation, never unrelated origin data or a later release's cache.
    try {
      const cache = await caches.open(name);
      const record = await cache.match(cleanupKey);
      if (record) {
        for (const key of await record.json()) {
          if (typeof key === 'string' && key.startsWith(prefix) && key !== name)
            await caches.delete(key);
        }
        await cache.delete(cleanupKey);
      }
    } catch {}
  })()));
  async function navigate(request) {
    // A refresh in the only open tab loads a release that has finished installing. With other
    // tabs open the old release keeps serving, so no voyage loses its files part-way through.
    // Offline, or if the network fails, the cached release below still opens the game.
    const next = self.registration.waiting;
    if (next && (await self.clients.matchAll({type:'window'})).length <= 1) {
      try {
        const response = await fetch(request);
        if (response.ok) { next.postMessage('take-over'); return response; }
      } catch {}
    }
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
  self.addEventListener('fetch', event => {
    const request = event.request, url = new URL(request.url);
    if (request.method !== 'GET' || url.origin !== self.location.origin ||
        request.headers.has('range') || request.headers.has('authorization')) return;
    if (request.mode === 'navigate' && (url.pathname === '/' || url.pathname === '/index.html')) {
      event.respondWith(navigate(request));
    } else if (assets.has(url.href)) {
      event.respondWith(asset(request));
    }
  });
}

function addLocalCache(files, html, paths) {
  const entries = [...new Set(paths)].sort().map(path => {
    const match = path.match(fingerprint), bytes = files.get(path);
    if (!match || bytes === undefined || !hash(bytes).startsWith(match[1]))
      throw Error('Invalid fingerprinted game resource: '+path);
    return [path, match[1]];
  });
  if (!html.includes('</body>')) throw Error('Game shell has no closing body');
  html = html.replace('</body>', () => '<script>('+registerCache.toString()+')();</script>\n</body>');
  const shellHash = hash(html);
  const release = hash(JSON.stringify([shellHash, entries, worker.toString()])).slice(0,24);
  files.set('sw.js', '('+worker.toString()+')('+JSON.stringify(release)+','+
    JSON.stringify(shellHash)+','+JSON.stringify(entries)+');\n');
  return html;
}

module.exports = {addLocalCache};
