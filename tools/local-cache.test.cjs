'use strict';

const assert = require('node:assert/strict');
const {createHash, webcrypto} = require('node:crypto');
const {test} = require('node:test');
const vm = require('node:vm');
const {addLocalCache} = require('./local-cache.cjs');
const origin = 'https://game.example';
const prefix = 'lonelysail-web-v1-';

function fixture(version, shaderRevision, cabin = false) {
  const files = new Map();
  function resource(path, ext, bytes) {
    const name = path+'.'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.'+ext;
    files.set(name, bytes);
    return name;
  }
  const game = resource('game','js','window.release='+JSON.stringify(version)+';');
  const shared = resource('assets/ui/chart','webp','same bytes');
  const shaders = shaderRevision ? resource('glsl','json',JSON.stringify({revision:shaderRevision})) : null;
  const reference = shaders ? '<script data-glsl="'+shaders+'"></script>' : '';
  const html = '<html data-boot="ready"><head></head><body>'+version+reference+'</body></html>';
  const spyglass = cabin ? resource('assets/vessels/cabin-spyglass','glb','full spyglass bytes') : null;
  files.set('index.html', addLocalCache(files,html,spyglass ? [game,shared,spyglass] : [game,shared],shaders));
  return {files,game,shared,shaders,spyglass};
}

function environment() {
  const stores = new Map(), requests = [], pages = new Map(), warnings = [];
  let deployed, offline = false, corrupt, failedWrite, digests = 0;
  const key = input => typeof input === 'string' ? input : input.url;
  const caches = {
    async match(input, {cacheName}={}) {
      if (cacheName) return stores.get(cacheName)?.get(key(input))?.clone();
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
      request(path, {mode='cors',method='GET',headers={},cache='default'}={}) {
        let result;
        events.get('fetch')({request:{url:new URL(path,origin).href,mode,method,cache,headers:new Headers(headers)},
          respondWith:value=>{result=value;}});
        return result;
      }
    };
  }
  function loadClient(build) {
    const [, script] = build.files.get('index.html').match(/<script>(window\.lonelySailRelease=[\s\S]*?)<\/script>/);
    const window = {isSecureContext:true};
    window.top = window;
    vm.runInNewContext(script, {
      window, navigator:{serviceWorker:{}}, location:{origin}, document:{documentElement:{dataset:{boot:'loading'}}},
      MutationObserver:class { observe() {} }, URL, Response, crypto:webcrypto, caches, fetch, console:{warn:message=>warnings.push(message)}
    });
    return window.lonelySailGLSL;
  }
  // An open window: what the worker posts to it is kept in its inbox.
  function open(id) {
    const inbox = [];
    pages.set(id,{id, postMessage:data=>inbox.push(data)});
    return inbox;
  }
  return {stores,requests,warnings,caches,load,loadClient,open,close:id=>pages.delete(id), get digests() {return digests;}, failWrite(path) {failedWrite=path ? new URL(path,origin).href : null;}, deploy(build,bad) {deployed=build; corrupt=bad;},
    setOffline(value) {offline=value;}};
}

test('manifest is deterministic, fingerprinted and opt-in for web only', () => {
  const a=fixture('v1'), b=fixture('v1'), c=fixture('v2');
  assert.equal(a.files.get('sw.js'),b.files.get('sw.js'));
  assert.notEqual(a.files.get('sw.js'),c.files.get('sw.js'));
  assert.match(a.files.get('index.html'), /window\.lonelySailRelease=/);
  assert.throws(()=>addLocalCache(new Map([['game.0000000000000000.js','wrong']]),'<body></body>',['game.0000000000000000.js']),/Invalid fingerprinted/);
});

let publishedFiles;
function publishedBuild() {
  return publishedFiles ??= require('./build-game.cjs').renderBuild(true,{previewWebsite:false});
}

test('only the published web game installs the service worker', () => {
  const {renderBuild} = require('./build-game.cjs');
  const web = publishedBuild();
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

test('published WebGL2 GLSL is fetched only on use and matches data-glsl', async () => {
  const files = publishedBuild();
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
  assert.deepEqual(e.requests.filter(path=>path.startsWith('glsl.')),[], 'install on WebGPU may not fetch shaders');
  const loadShaders = e.loadClient(build);
  assert.equal(await (await loadShaders()).text(),files.get(shaders));
  assert.deepEqual(e.requests.filter(path=>path.startsWith('glsl.')),[shaders]);
  e.setOffline(true);
  const cached = await worker.request('/'+shaders);
  assert.equal(cached.headers.get('content-type'),'application/json');
  assert.equal(await cached.text(),files.get(shaders));
  assert.equal(await (await loadShaders()).text(),files.get(shaders));
});

test('a first WebGL2 visit saves its shaders before the worker installs', async () => {
  const e=environment(), build=fixture('v1','original');
  e.deploy(build);
  assert.deepEqual(await (await e.loadClient(build)()).json(),{revision:'original'});
  const worker=e.load(build);
  await worker.lifecycle('install'); await worker.lifecycle('activate');
  assert.deepEqual(e.requests.filter(path=>path.startsWith('glsl.')),[build.shaders]);
  e.setOffline(true);
  assert.deepEqual(await (await worker.request('/'+build.shaders)).json(),{revision:'original'});
});

test('a WebGPU-only user upgrades without taking either version’s shaders', async () => {
  const e=environment(), before=fixture('v1','original'), after=fixture('v2','updated');
  e.deploy(before);
  await e.load(before).lifecycle('install');
  e.deploy(after);
  const updated=e.load(after);
  await updated.lifecycle('install'); await updated.lifecycle('activate');
  assert.deepEqual(e.requests.filter(path=>path.startsWith('glsl.')),[]);
  e.setOffline(true);
  assert.equal(await (await updated.request('/',{mode:'navigate'})).text(),after.files.get('index.html'));
});

test('a WebGL2 user can go offline as soon as an upgraded shader digest activates', async () => {
  const e=environment(), first=fixture('v1','original'), same=fixture('v2','original'), changed=fixture('v3','updated');
  e.deploy(first,first.shaders);
  const v1=e.load(first);
  await v1.lifecycle('install'); await v1.lifecycle('activate');
  const loadFirst=e.loadClient(first);
  await assert.rejects(loadFirst(),/Invalid game asset/);
  assert.ok(!await e.caches.match(origin+'/'+first.shaders));

  e.deploy(first);
  assert.deepEqual(await (await loadFirst()).json(),{revision:'original'});
  const downloads=e.requests.length;
  e.deploy(same);
  const v2=e.load(same);
  await v2.lifecycle('install'); await v2.lifecycle('activate');
  assert.deepEqual(e.requests.slice(downloads),['index.html',same.game]);
  const [secondRelease]=releases(e);
  assert.ok(await (await e.caches.open(secondRelease)).match(origin+'/'+same.shaders));
  e.open('at-sea');
  await v2.message({type:'lonelysail-client',release:secondRelease.slice(prefix.length)},'at-sea');

  e.deploy(changed,changed.shaders);
  await assert.rejects(e.load(changed).lifecycle('install'),/Invalid game asset/);
  assert.deepEqual(releases(e),[secondRelease]);
  e.deploy(changed); e.failWrite('/'+changed.shaders);
  await assert.rejects(e.load(changed).lifecycle('install'),{name:'QuotaExceededError'});
  assert.deepEqual(releases(e),[secondRelease]);

  e.failWrite(null);
  const start=e.requests.length, v3=e.load(changed);
  await v3.lifecycle('install'); await v3.lifecycle('activate');
  assert.deepEqual(e.requests.slice(start).sort(),['index.html',changed.game,changed.shaders].sort());
  e.setOffline(true);
  assert.equal(await (await v3.request('/',{mode:'navigate'})).text(),changed.files.get('index.html'));
  assert.deepEqual(await (await v3.request('/'+same.shaders)).json(),{revision:'original'});
  assert.deepEqual(await (await v3.request('/'+changed.shaders)).json(),{revision:'updated'});

  e.close('at-sea'); e.open('updated');
  const currentRelease=releases(e).find(key=>key!==secondRelease);
  await v3.message({type:'lonelysail-client',release:currentRelease.slice(prefix.length)},'updated');
  assert.deepEqual(releases(e),[currentRelease]);
  await assert.rejects(v3.request('/'+same.shaders),/offline/);
  assert.deepEqual(await (await e.loadClient(changed)()).json(),{revision:'updated'});
});

test('an optional GLSL cache write failure allows online use and warns about offline use', async () => {
  const e=environment(), build=fixture('v1','original');
  e.deploy(build);
  const loadShaders=e.loadClient(build);
  e.failWrite('/'+build.shaders);
  assert.deepEqual(await (await loadShaders()).json(),{revision:'original'});
  assert.ok(!await e.caches.match(origin+'/'+build.shaders));
  assert.deepEqual(e.warnings,['Could not prepare WebGL2 shaders for offline use.']);
});

test('the published telescope retries new bad bytes once, without bypassing an existing worker cache hit', async () => {
  const {readFileSync} = require('node:fs');
  const {join} = require('node:path');
  const shell=readFileSync(join(__dirname,'../src/startup/web-entry.js'),'utf8');
  const {default:words}=await import('../src/i18n/startup.zh.js');
  const build=fixture('telescope',null,true), env=environment();
  const {game,spyglass}=build, model='assets/vessels/cabin-spyglass.glb';
  const fileURL=new URL(spyglass,origin).href;
  env.deploy(build);
  const worker=env.load(build);
  await worker.lifecycle('install');
  const [releaseCache]=[...env.stores.keys()].filter(name=>name.startsWith(prefix));
  const storage=await env.caches.open(releaseCache);
  const downloads=()=>env.requests.filter(path=>path===spyglass).length;
  function openPage(){
    let reader;
    const requests=[];
    const bootRoot={style:{},dataset:{boot:'ready'},setAttribute(){}};
    vm.runInNewContext(shell,{
      window:{LoneSailCover:{bootRoot,bootQuery:new URLSearchParams(),bootWork(){},showError:assert.fail,
        installAssets(value){reader=value;},startupText:key=>words[key]}},
      document:{currentScript:{dataset:{game,gameBytes:String(Buffer.byteLength(build.files.get(game))),assets:JSON.stringify([spyglass]),images:'[]',
        models:JSON.stringify({[model]:spyglass}),onDemand:JSON.stringify([spyglass])}},
        querySelectorAll:()=>[],createElement:()=>({}),head:{appendChild(script){script.onload();}}},
      crypto:webcrypto,URL,AbortSignal,setTimeout,clearTimeout,console,
      fetch(url,{cache='default'}={}){
        if(url===spyglass)requests.push(cache);
        return worker.request(url,{cache});
      }
    });
    return {reader,requests};
  }

  // An evicted entry: the Worker declines to store the first bad HTTP 200.
  // The real page must not turn those bytes into a retained success.
  await storage.delete(fileURL);
  env.deploy(build,spyglass);
  const networkBefore=downloads(), cold=openPage();
  await assert.rejects(cold.reader.readFile(spyglass),/发布指纹不符/);
  assert.equal(await storage.match(fileURL),undefined);
  env.deploy(build);
  // Another background read cannot spend the cabin's retry. Concurrent
  // model readers must share it, including before it has resolved.
  await assert.rejects(cold.reader.readFile(spyglass),/发布指纹不符/);
  assert.equal(downloads(),networkBefore+1);
  const retry=cold.reader.readFile(model);
  assert.equal(cold.reader.readFile(model),retry);
  const blob=await retry;
  assert.equal(await blob.text(),build.files.get(spyglass));
  assert.equal(await cold.reader.readFile(model),blob);
  assert.deepEqual(cold.requests,['default','reload']);
  assert.equal(downloads(),networkBefore+2);

  // A pre-existing, deliberately poisoned worker entry still wins even with
  // cache:reload. This fix must neither evict it nor keep retrying it.
  await storage.put(fileURL,new Response('pre-existing bad bytes'));
  const hit=openPage(), cachedBefore=downloads();
  await assert.rejects(hit.reader.readFile(spyglass),/发布指纹不符/);
  await assert.rejects(hit.reader.readFile(model),/发布指纹不符/);
  await assert.rejects(hit.reader.readFile(model),/发布指纹不符/);
  assert.deepEqual(hit.requests,['default','reload']);
  assert.equal(downloads(),cachedBefore);
  assert.equal(await (await storage.match(fileURL)).text(),'pre-existing bad bytes');
});
