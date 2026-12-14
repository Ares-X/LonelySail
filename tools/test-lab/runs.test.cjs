'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {EventEmitter} = require('node:events');
const {createRun, nextPass, start, settle, expire, cancel, complete, offlineMs} = require('./runs.cjs');

const run = (id = 'r1') => createRun({id, devices:['razer', 'iphone'], scenarios:['calm', 'storm'], backends:['webgpu', 'webgl2'],
  seconds:10, build:null, now:0});

test('each device runs one pass at a time, in order, while other devices run in parallel', () => {
  const r = run();
  assert.equal(r.passes.length, 8);
  const a = nextPass([r], 'razer'), b = nextPass([r], 'iphone');
  assert.deepEqual([a.run.passes[a.index].device, b.run.passes[b.index].device], ['razer', 'iphone']);
  start(a.run.passes[a.index], 0);
  assert.equal(nextPass([r], 'razer'), null);
  settle(a.run.passes[a.index], 'pass', {}, 1);
  const c = nextPass([r], 'razer');
  assert.deepEqual([c.run.passes[c.index].scenario, c.run.passes[c.index].backend], ['calm', 'webgl2']);
});

test('a pass that never reports times out, and a silent device goes offline; neither counts as success', () => {
  const r = run(), seen = new Map([['razer', 0], ['iphone', 0]]);
  const a = nextPass([r], 'razer');
  start(a.run.passes[a.index], 0);
  seen.set('razer', 1e6);
  expire([r], seen, 1e6);
  assert.equal(a.run.passes[a.index].status, 'timeout');
  assert.ok(r.passes.filter(p => p.device === 'iphone').every(p => p.status === 'offline'));
  assert.ok(r.passes.filter(p => p.device === 'razer' && p !== a.run.passes[a.index]).every(p => p.status === 'queued'));
  assert.ok(!complete(r));
});

test('a late report cannot overwrite a timeout or cancellation', () => {
  const r = run(), seen = new Map([['razer', 0], ['iphone', 0]]);
  const pass = r.passes[0];
  start(pass, 0);
  assert.equal(cancel(r, 5).length, 8);
  assert.equal(settle(pass, 'pass', {}, 6), false);
  assert.equal(pass.status, 'cancelled');
  assert.equal(expire([r], seen, offlineMs * 10).length, 0);
  assert.ok(complete(r));
});

function labFixture({preview, clock = Date} = {}) {
  const sources = Object.fromEntries(['hub.cjs', 'lab.html', 'game-runner.js'].map(name =>
    [name, fs.readFileSync(path.join(__dirname, name), 'utf8')]));
  let handle, tick, lockCount = 0, releases = 0;
  const results = new Map();
  const mocks = {
    'node:https':{createServer(_options, callback){ handle = callback; return {listen(){}}; }},
    'node:fs':{existsSync:()=>true, readFileSync:file=>sources[path.basename(file)] ?? '<head></head>',
      statSync:()=>({dev:1, ino:1, size:13, mtimeMs:1, mtimeNs:1}), mkdirSync(){},
      writeFileSync:(file, bytes)=>results.set(file, bytes), renameSync:(from, to)=>{ results.set(to, results.get(from)); results.delete(from); }},
    'node:child_process':{execFileSync:()=>''},
    '../gpu-lock.cjs':{tryGpuLock(){ lockCount++; return {release(){ releases++; }}; }},
    '../performance-baseline.cjs':{summarize:()=>({presentationCount:600, faultedFrames:0})},
    '../performance-scenes.cjs':{captureSeed:9848, scenarios:{storm:{query:'practice&scene=04'}},
      seedGame(){}, installFrameCapture(){}, startFrameCapture(){}, finishFrameCapture(){}},
    [path.resolve(__dirname, '../qa-build.cjs')]:{qaGamePath:()=>'/fixture/game.html'}
  };
  function restartHub() {
    const hub = {exports:{}};
    const requireHub = name => name === './wake633-preview.cjs' && preview ? preview : Object.hasOwn(mocks, name) ? mocks[name] : require(name);
    requireHub.main = hub;
    vm.runInNewContext(sources['hub.cjs'], {require:requireHub, module:hub, __dirname, Buffer, URL, URLSearchParams, Date:clock,
      process:{env:{LAB_HOST:'127.0.0.1', LAB_ON_CONNECT:'off', ...(preview && {LAB_WAKE633_LAUNCH:'fixture'})}}, setInterval(fn){ tick = fn; }});
  }
  restartHub();
  async function request(url, data, expectedStatus = 200) {
    const req = new EventEmitter();
    req.url = url;
    req.method = data === undefined ? 'GET' : 'POST';
    req.headers = {'content-type':'application/json'};
    let status, type, body;
    const served = handle(req, {writeHead(code, headers){ status = code; type = headers['content-type']; }, end(value){ body = value; }});
    if (data !== undefined) { req.emit('data', JSON.stringify(data)); req.emit('end'); }
    await served;
    assert.equal(status, expectedStatus, String(body));
    return type === 'application/json' ? JSON.parse(body) : String(body);
  }

  const device = 'regression';
  function createPage(beforeReply = async () => {}, {tab = {name:''}, timeOrigin = 10, type = 'navigate'} = {}) {
    const urls = [], go = {}, firstPoll = Promise.withResolvers();
    let nextPoll, child, removed = 0;
    vm.runInNewContext(sources['lab.html'].match(/<script>([\s\S]*?)<\/script>/)[1], {
      document:{addEventListener(){}, getElementById:id=>id === 'go' ? go : {},
        createElement:()=>({contentWindow:{}, remove(){ removed++; }}), body:{append(frame){ child = frame.contentWindow; urls.push(frame.src); }}},
      location:{search:'?device=' + device}, navigator:{userAgent:'fixture'}, URLSearchParams, addEventListener(){},
      localStorage:{getItem(){}, setItem(){}}, sessionStorage:{getItem(){}},
      window:tab, performance:{timeOrigin, now:()=>0, getEntriesByType:()=>[{type}]}, setTimeout(fn){ nextPoll = fn; firstPoll.resolve(); },
      fetch:async (url, options) => {
        const reply = await request(url, JSON.parse(options.body));
        await beforeReply(reply);
        return {json:async()=>reply};
      }
    });
    return {urls, setTick(simT){ child.labTick = {at:Date.now(), simT}; }, removed:()=>removed, start(){ go.onclick(); return firstPoll.promise; }, poll:()=>nextPoll()};
  }
  async function startRunner(url, {ready = false, timeOrigin = 20} = {}) {
    const messages = [], requests = [], reload = Promise.withResolvers();
    const window = {sailQA:{rendererReady:ready, RT:{w:570, h:993, quality:1}, RenderResolution:{automatic:false}},
      LoneSailCover:{preparedGraphics:()=>({api:'webgpu'})}, __sailPerf:{readyMs:1500}};
    const storage = new Map();
    vm.runInNewContext(sources['game-runner.js'], {
      window, sailQA:window.sailQA, location:new URL(url, 'https://localhost'), URLSearchParams,
      parent:{location:{reload(){ messages.push('reload'); reload.resolve(); }}},
      navigator:{userAgent:'fixture', sendBeacon(endpoint, data){
        messages.push(JSON.parse(data).phase);
        requests.push(request(endpoint, JSON.parse(data)));
        return true;
      }},
      sessionStorage:{getItem:k=>storage.get(k) ?? null, setItem:(k,v)=>storage.set(k,v), clear:()=>storage.clear()},
      document:{documentElement:{dataset:{boot:ready ? 'ready' : 'loading'}}, createElement:()=>({getContext:()=>null})},
      performance:{timeOrigin, now:()=>0}, addEventListener(){}, requestAnimationFrame(){}, setInterval(){},
      setTimeout(fn){ if (ready) queueMicrotask(fn); },
      console:{error(){}}, seedGame(){}, installFrameCapture(){}, startFrameCapture(){},
      finishFrameCapture:()=>({frames:[], gpu:[], wall:10000}), isSecureContext:true,
      devicePixelRatio:1, innerWidth:570, innerHeight:993, screen:{width:570, height:993},
      fetch:async (endpoint, options) => {
        const result = await request(endpoint, JSON.parse(options.body));
        messages.push('report');
        return result;
      }
    });
    if (ready) await reload.promise;
    await Promise.all(requests);
    return messages;
  }
  const queue = (repeat = 1) => request('/lab/runs', {devices:[device], scenarios:['storm'], backends:['webgpu'], seconds:10, repeat});
  const persisted = run => {
    tick();
    return JSON.parse(results.get(path.resolve(__dirname, '../..', run.result)));
  };
  return {createPage, lockCount:()=>lockCount, persisted, queue, releaseCount:()=>releases, request, restartHub, startRunner, tick:()=>tick()};
}

test('a report cannot dispatch the next pass to a parent that still holds the old iframe', async () => {
  const {createPage, lockCount, queue, request} = labFixture();
  const page = createPage(), {urls} = page;
  const run = await queue(2);
  await page.start();
  assert.equal(new URL(urls[0], 'https://localhost').searchParams.get('pass'), '0');
  await page.poll();
  assert.equal(page.removed(), 0, 'a running pass keeps its iframe');
  await request('/lab/report', {run:run.id, pass:0, status:'measured', recoveryReloads:1, graphics:{actual:'webgpu'}, environment:{},
    capture:{frames:[], gpu:[], wall:10000}});
  await page.poll(); // The report arrived, but game-runner has not reloaded the parent yet.
  const midway = await request('/lab/runs/' + run.id);
  assert.equal(midway.passes[0].status, 'fail', 'recovery still counts as a stability failure');
  assert.equal(midway.passes[0].result.recoveryReloads, 1);
  assert.equal(midway.passes[1].status, 'queued', 'a poll from the old iframe must not consume the next job');
  assert.equal(lockCount(), 1);
  assert.equal(page.removed(), 1);
  await page.poll();
  assert.equal(new URL(urls[1], 'https://localhost').searchParams.get('pass'), '1');
  assert.equal((await request('/lab/runs/' + run.id)).passes[1].status, 'running');
  assert.equal(lockCount(), 2);
});


test('an old busy parent drains its iframe on Hub restart before accepting a new job', async () => {
  const {createPage, lockCount, queue, request, restartHub} = labFixture();
  const page = createPage();
  await queue();
  await page.start();
  assert.equal(page.urls.length, 1);
  restartHub();
  const fresh = await queue();
  await page.poll();
  assert.equal(page.removed(), 1);
  assert.equal((await request('/lab/runs/' + fresh.id)).passes[0].status, 'queued');
  assert.equal(lockCount(), 1);
  await page.poll();
  assert.equal(new URL(page.urls[1], 'https://localhost').searchParams.get('lab'), fresh.id);
  assert.equal(lockCount(), 2);
});

test('a new parent recovers the same offer if no game request reached the Hub', async () => {
  const {createPage, lockCount, persisted, queue, request} = labFixture();
  let lostUrl;
  const first = createPage(async ({job}) => {
    lostUrl = job.url;
    throw Error('parent navigation lost the polling response');
  });
  const run = await queue();
  await first.start();
  assert.equal(first.urls.length, 0);
  const inspect = async () => (await request('/lab/runs/' + run.id)).passes[0];
  const initial = await inspect();
  assert.equal(initial.status, 'running');

  const second = createPage();
  await second.start();
  const [resentUrl] = second.urls;
  const original = new URL(lostUrl, 'https://localhost'), resent = new URL(resentUrl, 'https://localhost');
  for (const parameter of ['lab', 'pass', 'scene', 'seed']) assert.equal(resent.searchParams.get(parameter), original.searchParams.get(parameter));
  assert.notEqual(resent.searchParams.get('labTab'), original.searchParams.get('labTab'));
  assert.equal(lockCount(), 1);
  let pass = await inspect();
  assert.equal(pass.startedAt, initial.startedAt);
  assert.equal(pass.dispatch.offers, 2);
  assert.equal(pass.dispatch.htmlRequestedAt, undefined);

  await request(resentUrl);
  pass = await inspect();
  assert.ok(pass.dispatch.htmlRequestedAt);
  assert.equal(pass.lastFrame, undefined, 'an HTML request is not a frame heartbeat');
  const third = createPage();
  await third.start();
  assert.equal(third.urls.length, 0, 'a delivered game is not automatically restarted');
  assert.equal(lockCount(), 1);
  const final = await inspect();
  assert.ok(final.dispatch.unmatchedIdleAt);
  assert.equal(final.dispatch.idleAfterRequestAt, undefined);
  assert.deepEqual(persisted(run).passes[0].dispatch, final.dispatch);
});


test('navigation diagnostics distinguish an HTML request from a started runner and a scripted reload', async () => {
  const {createPage, persisted, queue, request, startRunner} = labFixture();
  const tab = {name:''}, original = createPage(undefined, {tab, timeOrigin:10});
  const run = await queue(2);
  const read = async index => (await request('/lab/runs/' + run.id)).passes[index];
  await original.start();
  const [firstUrl] = original.urls;
  await request(firstUrl);

  const newDocument = createPage(undefined, {tab, timeOrigin:30, type:'reload'});
  await newDocument.start();
  const htmlOnly = await read(0);
  assert.ok(htmlOnly.dispatch.htmlRequestedAt);
  assert.equal(htmlOnly.dispatch.runnerStarted, undefined);
  assert.equal(htmlOnly.lastFrame, undefined);
  assert.deepEqual(htmlOnly.dispatch.lastOfferPage, {tabId:tab.name, timeOrigin:10, type:'navigate'});
  assert.deepEqual(htmlOnly.dispatch.unmatchedIdlePage, {tabId:tab.name, timeOrigin:30, type:'reload'});
  assert.equal(htmlOnly.dispatch.idleAfterRequestAt, undefined);

  const otherTab = createPage(undefined, {timeOrigin:40});
  await otherTab.start();
  assert.deepEqual((await read(0)).dispatch.unmatchedIdlePage, htmlOnly.dispatch.unmatchedIdlePage, 'later idle polls do not overwrite the first');
  assert.deepEqual(await startRunner(firstUrl), ['started']);
  const started = await read(0);
  assert.equal(started.dispatch.runnerStarted.timeOrigin, 20);
  assert.equal(started.dispatch.parentReload, undefined);
  assert.equal(started.lastFrame, undefined);
  assert.equal((await request('/lab/phase', {run:run.id, pass:1, phase:'started', timeOrigin:99})).ok, false,
    'the phase must refer to a pass that fetched HTML');

  assert.deepEqual(await startRunner(firstUrl, {ready:true, timeOrigin:21}), ['started', 'report', 'parentReload', 'reload']);
  const final = persisted(run).passes[0];
  assert.equal(final.status, 'pass');
  assert.equal(final.dispatch.runnerStarted.timeOrigin, 20);
  assert.equal(final.dispatch.parentReload.timeOrigin, 21);
  assert.equal(final.dispatch.parentReload.reportStatus, 'measured');
});


test('only the same-name page that took the HTML can supply the running pass heartbeat or idle', async () => {
  const {createPage, lockCount, queue, request} = labFixture();
  const tabA = {name:''}, tabB = {name:''};
  const pageA = createPage(undefined, {tab:tabA, timeOrigin:10});
  const pageB = createPage(undefined, {tab:tabB, timeOrigin:20});
  const run = await queue();
  const read = async () => (await request('/lab/runs/' + run.id)).passes[0];
  await pageA.start();
  await pageB.start();
  assert.equal(lockCount(), 1);

  // A gets to /game first, even though B received the most recent offer.
  await request(pageA.urls[0]);
  const firstRequestAt = (await read()).dispatch.htmlRequestedAt;
  assert.match(await request(pageB.urls[0], undefined, 409), /already taken/);
  await request(pageA.urls[0]);
  assert.equal((await read()).dispatch.htmlRequestedAt, firstRequestAt);
  pageA.setTick(10);
  await pageA.poll();
  const fromA = (await read()).lastFrame;
  assert.equal(fromA.simT, 10);

  pageB.setTick(99);
  await pageB.poll();
  assert.deepEqual((await read()).lastFrame, fromA, 'the other parent must not overwrite the owner heartbeat');

  const reopenedB = createPage(undefined, {tab:tabB, timeOrigin:21, type:'reload'});
  await reopenedB.start();
  assert.deepEqual(reopenedB.urls, []);
  const afterB = (await read()).dispatch;
  assert.deepEqual(afterB.ownerPage, {tabId:tabA.name, timeOrigin:10});
  assert.equal(afterB.idleAfterRequestAt, undefined, 'the other parent must not be logged as an idle owner');
  assert.equal(afterB.unmatchedIdlePage.tabId, tabB.name);

  await request('/lab/hello', {device:'regression', busy:false, page:{tabId:tabA.name, timeOrigin:10, type:'navigate'}});
  const afterA = (await read()).dispatch;
  assert.ok(afterA.idleAfterRequestAt);
  assert.equal(afterA.idlePage.tabId, tabA.name);
  assert.equal(lockCount(), 1);
});


test('one-shot departure stays running through launch and preserves completed and timed-out stages', async t => {
  const out = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'wake633-test-'));
  t.after(()=>fs.rmSync(out,{recursive:true,force:true}));
  let now = 1000;
  class Clock extends Date { static now() { return now; } }
  const previewFile = path.join(__dirname,'wake633-preview.cjs'), previewModule = {exports:{}};
  const source = fs.readFileSync(previewFile,'utf8');
  const bundledHashes = Object.fromEntries([...source.matchAll(/(a|b|launch):'game\.([a-f0-9]{16})\.js'/g)].map(([,arm,hash])=>[arm,hash]));
  for (const [arm,hash] of Object.entries(bundledHashes)) {
    const dir=path.join(out,arm), bundle='game.'+hash+'.js';
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir,bundle),hash);
    const cache=arm==='launch' ? '' : '<script>window.lonelySailRelease=(function cacheClient(){})();</script>';
    fs.writeFileSync(path.join(dir,'index.html'),'<head>'+cache+'</head><script data-game="'+bundle+'">window.qaColourDeparture = {}; mark(\'launch\');</script>');
  }
  const importPreview = name => name==='node:crypto'
    ? {...require(name), createHash:()=>({update:bytes=>({digest:()=>String(bytes)})})}
    : require(name);
  vm.runInNewContext(source,{require:importPreview,module:previewModule,Date:Clock});
  const actual = previewModule.exports;
  const preview = {departureJob:(_out,lock,body)=>actual.departureJob(out,lock,body),
    wake633Preview:(_a,_b,_launch,record)=>actual.wake633Preview(path.join(out,'a'),path.join(out,'b'),path.join(out,'launch'),record)};
  const {request, tick, lockCount, releaseCount} = labFixture({preview,clock:Clock});
  const hello = (device,userAgent='iPhone') => request('/lab/hello',{device,userAgent});
  const iphone = () => hello('iphone');
  const flag = mode => fs.writeFileSync(path.join(out,'departure-once'),mode);
  const sendPhase = (url,phase) => request(url+'/phase',{phase});
  flag('flash');
  assert.deepEqual(await hello('razer','Windows'),{job:null,running:false});
  const first = await iphone(), url = first.job.url;
  assert.equal(first.running,true);
  assert.deepEqual(await iphone(),{job:null,running:true}, 'the job is only offered once');
  const devices = await request('/lab/devices');
  assert.equal(devices.find(entry=>entry.device==='razer').running,false);
  assert.equal(devices.find(entry=>entry.device==='iphone').running,true);
  assert.deepEqual(Object.keys((await request(url+'/status')).stages),['offered']);

  now++;
  assert.match(await request(url), /navigating/);
  now++;
  await sendPhase(url,'navigating');
  now++;
  const launch = '/wake633/launch/?capture='+url.split('/').at(-1);
  const shell = await request(launch);
  assert.match(shell,/markDeparture\('gameStarted'\)/);
  assert.match(shell,/markDeparture\('autoLaunch'\)/);
  now++;
  await sendPhase(url,'gameStarted');
  now++;
  await sendPhase(url,'autoLaunch');
  now++;
  assert.deepEqual(await request(url,{schema:'lonelysail.qa-colour-departure/1',marks:[]}),{saved:true});
  const complete = await request(url+'/status');
  assert.equal(complete.status,'completed');
  assert.deepEqual(Object.keys(complete.stages),['offered','redirectRequested','navigating','gameRequested','gameStarted','autoLaunch','completed']);
  assert.equal(releaseCount(),1);
  assert.deepEqual(await iphone(),{job:null,running:false});

  flag('blocks');
  const second = (await iphone()).job.url;
  now+=160000;
  tick();
  const timeout = await request(second+'/status');
  assert.equal(timeout.status,'timeout');
  assert.equal(timeout.stages.timeout,now);
  assert.deepEqual(await iphone(),{job:null,running:false}, 'a timeout does not retry');
  assert.equal(lockCount(),2);
  assert.equal(releaseCount(),2);
  assert.equal(await request(second+'/phase',{phase:'gameStarted'},404),'not found');
  assert.equal(await request(second,{schema:'lonelysail.qa-colour-departure/1',marks:[]},404),'not found');
  assert.deepEqual(await request(second+'/status'),timeout);
});
