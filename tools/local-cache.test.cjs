'use strict';

const assert = require('node:assert/strict');
const {createHash, webcrypto} = require('node:crypto');
const {test} = require('node:test');
const vm = require('node:vm');
const {addLocalCache} = require('./local-cache.cjs');
const origin = 'https://game.example';
const prefix = 'lonelysail-web-v1-';

function fixture(version) {
  const files = new Map();
  function resource(path, ext, bytes) {
    const name = path+'.'+createHash('sha256').update(bytes).digest('hex').slice(0,16)+'.'+ext;
    files.set(name, bytes);
    return name;
  }
  const game = resource('game','js','window.release='+JSON.stringify(version)+';');
  const shared = resource('assets/ui/chart','webp','same bytes');
  const html = '<html data-boot="ready"><head></head><body>'+version+'</body></html>';
  files.set('index.html', addLocalCache(files,html,[game,shared]));
  return {files,game,shared};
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
    return content === undefined ? new Response('missing',{status:404}) : new Response(content);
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
