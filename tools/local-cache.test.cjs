'use strict';

const assert = require('node:assert/strict');
const {createHash, webcrypto} = require('node:crypto');
const {test} = require('node:test');
const vm = require('node:vm');
const {addLocalCache} = require('./local-cache.cjs');
const origin = 'https://game.example';
const prefix = 'lonelysail-web-v1-';

function fixture(version, {withGLSL=false, omitGLSL=false}={}) {
  const files = new Map();
  function resource(path, ext, bytes) {
    const name = path+'.'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.'+ext;
    files.set(name, bytes);
    return name;
  }
  const game = resource('game','js','window.release='+JSON.stringify(version)+';');
  const shared = resource('assets/ui/chart','webp','same bytes');
  const shaders = withGLSL ? resource('glsl','json',JSON.stringify({revision:version})) : null;
  const reference = shaders ? '<script data-glsl="'+shaders+'"></script>' : '';
  const html = '<html data-boot="ready"><head></head><body>'+version+reference+'</body></html>';
  files.set('index.html', addLocalCache(files,html,[game,shared,...(shaders && !omitGLSL ? [shaders] : [])]));
  return {files,game,shared,shaders};
}

function environment() {
  const stores = new Map(), requests = [], pages = new Map();
  let deployed, offline = false, corrupt, failedWrite, digests = 0;
  const key = input => typeof input === 'string' ? input : input.url;
  const caches = {
    async match(input) {
      for (const store of stores.values()) if (store.has(key(input))) return store.get(key(input)).clone();
    },
    async keys() {return [...stores.keys()];},
    async delete(name) {return stores.delete(name);},
    async open(name) {
      if (!stores.has(name)) stores.set(name,new Map());
      const store = stores.get(name);
      return {
        async keys() {return [...store.keys()].map(url => ({url}));},
        async match(input) {return store.get(key(input))?.clone();},
        async put(input,response) {
          if (key(input) === failedWrite) throw new DOMException('Storage is full','QuotaExceededError');
          store.set(key(input),response.clone());
        },
        async delete(input) {return store.delete(key(input));}
      };
    }
  };
  async function fetch(input) {
    if (offline) throw Error('offline');
    const path = new URL(key(input)).pathname.slice(1) || 'index.html';
    requests.push(path);
    const content = path === corrupt ? 'corrupt' : deployed.files.get(path);
    const headers = path.endsWith('.json') ? {'Content-Type':'application/json'} : {};
    return content === undefined ? new Response('missing',{status:404}) : new Response(content,{headers});
  }
  function load(build) {
    const events = new Map();
    const scope = {skipped:false};
    vm.runInNewContext(build.files.get('sw.js'), {
      self:{location:{origin}, skipWaiting() {scope.skipped=true;},
        clients:{matchAll:async()=>[...pages.values()]},
        addEventListener:(name,fn)=>events.set(name,fn)},
      URL, Response, crypto:{subtle:{digest(algorithm,bytes) {
        digests++;
        return webcrypto.subtle.digest(algorithm,bytes);
      }}}, caches, fetch
    });
    return {
      scope,
      // A page that tells this worker which release it runs (cacheClient does so on load).
      message(data, id) {
        let promise;
        events.get('message')({data, source:{id}, waitUntil:value=>{promise=value;}});
        return promise;
      },
      lifecycle(name) {
        let promise;
        events.get(name)({waitUntil:value=>{promise=value;}});
        return promise;
      },
      request(path, {mode='cors',method='GET',headers={}}={}) {
        let result;
        events.get('fetch')({request:{url:new URL(path,origin).href,mode,method,headers:new Headers(headers)},
          respondWith:value=>{result=value;}});
        return result;
      }
    };
  }
  // An open window: what the worker posts to it is kept in its inbox.
  function open(id) {
    const inbox = [];
    pages.set(id,{id, postMessage:data=>inbox.push(data)});
    return inbox;
  }
  return {stores,requests,caches,load,open,close:id=>pages.delete(id), get digests() {return digests;}, failWrite(path) {failedWrite=new URL(path,origin).href;}, deploy(build,bad) {deployed=build; corrupt=bad;},
    setOffline(value) {offline=value;}};
}

test('manifest is deterministic, fingerprinted and opt-in for web only', () => {
  const a=fixture('v1'), b=fixture('v1'), c=fixture('v2');
  assert.equal(a.files.get('sw.js'),b.files.get('sw.js'));
  assert.notEqual(a.files.get('sw.js'),c.files.get('sw.js'));
  assert.match(a.files.get('index.html'), /window\.lonelySailRelease=/);
  assert.throws(()=>addLocalCache(new Map([['game.0000000000000000.js','wrong']]),'<body></body>',['game.0000000000000000.js']),/Invalid fingerprinted/);
});

test('only the published web game installs the service worker', () => {
  const {renderBuild} = require('./build-game.cjs');
  const web = renderBuild(true,{previewWebsite:false});
  const diagnostics = renderBuild(true,{diagnostics:true,previewWebsite:false});
  assert.ok(web.has('sw.js'));
  assert.match(web.get('index.html'), /register\('\/sw\.js'/);
  assert.doesNotMatch(web.get('download/lonelysail.html'), /register\('\/sw\.js'/);
  assert.ok(!diagnostics.has('sw.js'),'instrumented runs must not install a release cache');
  assert.doesNotMatch(diagnostics.get('index.html'), /register\('\/sw\.js'/);
});

const releases = e => [...e.stores.keys()].filter(key=>key.startsWith(prefix));

test('offline warm launch, scope isolation, failed install, incremental update and cleanup', async () => {
  const e=environment(), a=fixture('v1'), b=fixture('v2');
  await e.caches.open('unrelated');
  e.deploy(a);
  const first=e.load(a);
  await first.lifecycle('install'); await first.lifecycle('activate');
  assert.equal(e.digests, 3, 'The shell and each of its two network assets must be hashed exactly once');
  const [original]=releases(e);
  e.setOffline(true);
  assert.equal(await (await first.request('/?scene=test',{mode:'navigate'})).text(),a.files.get('index.html'));
  assert.equal(await (await first.request('/'+a.game)).text(),a.files.get(a.game));
  assert.equal(await (await first.request('/'+a.shared)).text(),'same bytes');
  for (const path of ['/api/bottles','/discover/','/download/lonelysail.html','https://other.example/'+a.game])
    assert.equal(first.request(path,{mode:'navigate'}),undefined);
  assert.equal(first.request('/'+a.shared,{headers:{Range:'bytes=0-1'}}),undefined);
  assert.equal(first.request('/'+a.shared,{method:'POST'}),undefined);
  assert.equal(first.request('/'+a.shared,{headers:{Authorization:'Bearer test'}}),undefined);
  e.setOffline(false);
  e.deploy(b,b.game);
  const broken=e.load(b);
  await assert.rejects(broken.lifecycle('install'),/Invalid game asset/);
  assert.deepEqual(releases(e),[original],'a failed update leaves the complete previous release alone');
  assert.equal(e.requests.filter(path=>path===b.game).length,2,'bad bytes were fetched and checked again');
  assert.equal(await (await first.request('/',{mode:'navigate'})).text(),a.files.get('index.html'));

  // A page at sea on v1 and a starting page that reports the update.
  e.open('at-sea'); const starting=e.open('starting');
  await first.message({type:'lonelysail-client',release:original.slice(prefix.length)},'at-sea');
  const downloads=e.requests.length;
  e.deploy(b);
  const next=e.load(b);
  await next.lifecycle('install');
  assert.deepEqual(e.requests.slice(downloads),['index.html',b.game],'only the shell and the changed file are downloaded');
  assert.deepEqual(starting.map(({done,total})=>done+'/'+total),['0/2','1/2','2/2']);
  // The page asks the installed release to take over; the old one keeps the voyage's files.
  next.message('take-over','starting');
  assert.ok(next.scope.skipped);
  await next.lifecycle('activate');
  assert.ok(e.stores.has(original),'the page at sea still runs v1');
  assert.equal(await (await next.request('/'+a.game)).text(),a.files.get(a.game),'v1 files the new deployment no longer serves');
  assert.equal(await (await next.request('/',{mode:'navigate'})).text(),b.files.get('index.html'));
  // Once the v1 page has closed, the next page to report prunes v1.
  e.close('at-sea');
  await next.message({type:'lonelysail-client',release:releases(e).find(key=>key!==original).slice(prefix.length)},'starting');
  assert.ok(!e.stores.has(original)); assert.ok(e.stores.has('unrelated'));
  e.setOffline(true);
  assert.equal(await (await next.request('/',{mode:'navigate'})).text(),b.files.get('index.html'));
  assert.equal(await (await next.request('/'+b.game)).text(),b.files.get(b.game));
  e.setOffline(false);
  const [name]=releases(e);
  await (await e.caches.open(name)).delete(origin+'/'+b.shared);
  assert.equal(await (await next.request('/'+b.shared)).text(),'same bytes');
  e.setOffline(true);
  assert.equal(await (await next.request('/'+b.shared)).text(),'same bytes');
});

test('a cache write failure after verification cannot evict the previous working release', async () => {
  const e=environment(), a=fixture('v1'), b=fixture('v2');
  e.deploy(a);
  const first=e.load(a);
  await first.lifecycle('install'); await first.lifecycle('activate');
  const original=releases(e);
  e.deploy(b); e.failWrite(b.game);
  await assert.rejects(e.load(b).lifecycle('install'),{name:'QuotaExceededError'});
  assert.deepEqual(releases(e),original);
  e.setOffline(true);
  assert.equal(await (await first.request('/',{mode:'navigate'})).text(),a.files.get('index.html'));
  assert.equal(await (await first.request('/'+a.game)).text(),a.files.get(a.game));
});

test('published WebGL2 GLSL is the only shader file cached and matches data-glsl', async () => {
  const {renderBuild} = require('./build-game.cjs');
  const files = renderBuild(true,{previewWebsite:false});
  const shell = files.get('index.html');
  const [,shaders] = shell.match(/data-glsl="(glsl[.][a-f0-9]{16}[.]json)"/);
  assert.equal(createHash('sha256').update(files.get(shaders)).digest('hex').slice(0,16),shaders.split('.')[1]);
  assert.ok(JSON.parse(files.get(shaders)).modules);
  assert.ok(!/rel="preload"[^>]+href="glsl[.]/.test(shell), 'WebGPU must not preload the WebGL2 data');
  assert.ok(!JSON.parse(shell.match(/data-assets='([^']+)'/)[1]).includes(shaders), 'WebGPU startup asset list must stay unchanged');
  assert.doesNotMatch(files.get('download/lonelysail.html'), /data-glsl=/);
  assert.match(files.get('download/lonelysail.html'), /<script type="application\/json" id="voyage-glsl">/);
  const e = environment(), build = {files};
  e.deploy(build);
  const worker = e.load(build);
  await worker.lifecycle('install');
  assert.deepEqual(e.requests.filter(path=>path.startsWith('glsl.')),[shaders]);
  e.setOffline(true);
  const cached = await worker.request('/'+shaders);
  assert.equal(cached.headers.get('content-type'),'application/json');
  assert.equal(await cached.text(),files.get(shaders));
});

test('GLSL cache upgrades a legacy miss, rejects bad bytes, and prunes the old digest after its last client', async () => {
  const e=environment(), before=fixture('old',{withGLSL:true,omitGLSL:true});
  const first=fixture('fixed',{withGLSL:true}), second=fixture('updated',{withGLSL:true});
  e.deploy(before);
  const legacy=e.load(before);
  await legacy.lifecycle('install'); await legacy.lifecycle('activate');
  const [legacyRelease]=releases(e);
  const legacyCache=await e.caches.open(legacyRelease);
  assert.ok(!await legacyCache.match(origin+'/'+before.shaders));
  e.setOffline(true);
  assert.equal((await legacy.request('/',{mode:'navigate'})).status,200,'old shell launches from cache');
  await assert.rejects(legacy.request('/'+before.shaders),/offline/);

  e.setOffline(false); e.deploy(first);
  const fixed=e.load(first), start=e.requests.length;
  await fixed.lifecycle('install'); await fixed.lifecycle('activate');
  assert.deepEqual(e.requests.slice(start).filter(path=>path.startsWith('glsl.')),[first.shaders]);
  const [fixedRelease]=releases(e);
  assert.notEqual(fixedRelease,legacyRelease);
  e.open('fixed-tab');
  await fixed.message({type:'lonelysail-client',release:fixedRelease.slice(prefix.length)},'fixed-tab');
  e.setOffline(true);
  assert.equal(await (await fixed.request('/'+first.shaders)).text(),first.files.get(first.shaders));
  assert.equal(await (await fixed.request('/',{mode:'navigate'})).text(),first.files.get('index.html'));

  e.setOffline(false); e.deploy(second,second.shaders);
  await assert.rejects(e.load(second).lifecycle('install'),/Invalid game asset/);
  assert.deepEqual(releases(e),[fixedRelease]);
  assert.equal(await (await fixed.request('/'+first.shaders)).text(),first.files.get(first.shaders));

  e.deploy(second);
  const updated=e.load(second);
  await updated.lifecycle('install'); await updated.lifecycle('activate');
  const nextRelease=releases(e).find(key=>key!==fixedRelease);
  assert.ok(nextRelease);
  e.setOffline(true);
  assert.equal(await (await updated.request('/'+first.shaders)).text(),first.files.get(first.shaders),'old tab can use its own fingerprint');
  const current=await updated.request('/'+second.shaders);
  assert.equal(current.headers.get('content-type'),'application/json');
  assert.deepEqual(await current.json(),{revision:'updated'});
  e.close('fixed-tab'); e.open('updated-tab');
  await updated.message({type:'lonelysail-client',release:nextRelease.slice(prefix.length)},'updated-tab');
  assert.deepEqual(releases(e),[nextRelease]);
  await assert.rejects(updated.request('/'+first.shaders),/offline/);
  assert.equal(await (await updated.request('/'+second.shaders)).text(),second.files.get(second.shaders));
});
