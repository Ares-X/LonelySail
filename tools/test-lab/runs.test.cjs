'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const {createHash} = require('node:crypto'), {EventEmitter} = require('node:events'), vm = require('node:vm');
const {compareRuns, fixedRender, renderMismatch, createRun, nextPass, start, settle, expire, cancel, complete, offlineMs} = require('./runs.cjs');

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

test('fixed resolution defaults to high, and invalid sizes or presets cannot queue', () => {
  assert.equal(fixedRender(undefined, undefined), undefined);
  assert.deepEqual(fixedRender(undefined, '3840x2160'), {profile:'high', scale:1, size:[3840, 2160]});
  assert.deepEqual(fixedRender('medium'), {profile:'medium', scale:.9});
  assert.throws(() => fixedRender('auto'), /quality/);
  assert.throws(() => fixedRender('high', '3840x0'), /dimensions/);
  assert.throws(() => fixedRender('high', '4K'), /WIDTHxHEIGHT/);
});

test('a fixed run detects lower targets and any drawn frame using other settings', () => {
  const request = fixedRender('high', '2560x1440');
  const render = {quality:'manual:1', profile:'high', canvas:[2560, 1440], targets:[2560, 1440]};
  const sampled = {draws:1, width:2560, height:1440, quality:'manual:1'};
  assert.deepEqual(renderMismatch(undefined, undefined, []), []);
  assert.deepEqual(renderMismatch(request, render, [sampled]), []);
  assert.match(renderMismatch(request, {...render, targets:[1280, 720]}, [sampled])[0], /targets were 1280×720/);
  assert.match(renderMismatch(request, render, [sampled, {...sampled, width:1280}])[0], /during frame capture/);
  assert.match(renderMismatch(request, {...render, profile:'low'}, [sampled])[0], /manual:1 \/ low/);
  assert.match(renderMismatch(request, undefined, [])[0], /not reported/);
});

test('the lab sends both devices the queued build bytes, even across an edit', async t => {
  // Exercise the real route handler with ephemeral fixtures; do not listen or contact a device.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lonelysail-lab-'));
  t.after(() => fs.rmSync(dir, {recursive:true, force:true}));
  const hubDir = path.join(dir, 'tools', 'test-lab'), qa = path.join(dir, 'game.html');
  const certDir = path.join(dir, 'output', 'test-lab', 'cert');
  const baseRoot = path.join(dir, 'baseline'), baseQa = path.join(dir, 'base.html');
  const baseSha = '0'.repeat(40);
  fs.mkdirSync(hubDir, {recursive:true}); fs.mkdirSync(certDir, {recursive:true});
  for (const name of ['game-runner.js', 'lab.html']) fs.writeFileSync(path.join(hubDir, name), 'fixture');
  for (const name of ['key.pem', 'cert-127.0.0.1.pem']) fs.writeFileSync(path.join(certDir, name), 'fixture, never a real key');
  const html = marker => '<html><head></head><body>' + marker + '</body></html>';
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  let handler, tick, nonce = 0, head = 'fixture-A';
  fs.writeFileSync(qa, html(head));
  fs.writeFileSync(baseQa, html('comparison base'));
  const stamp = new Date('2026-01-01T00:00:00Z');
  fs.utimesSync(qa, stamp, stamp);
  const localModule = {exports:{}};
  const stubs = {
    'node:https':{createServer(_options, serve){ handler = serve; return {listen(){}}; }},
    'node:child_process':{execFileSync(_tool, args, options){ return args.at(-1) === 'HEAD' ? (options.cwd === baseRoot ? baseSha : head) : ''; }},
    '../gpu-lock.cjs':{tryGpuLock:() => ({release(){}})},
    '../performance-baseline.cjs':{},
    '../performance-scenes.cjs':{captureSeed:31415, scenarios:{calm:{query:'scene=calm'}},
      seedGame(){},installFrameCapture(){},startFrameCapture(){},finishFrameCapture(){},applyFixedQuality(){}},
    './devices.json':{}, './runs.cjs':require('./runs.cjs'),
    [path.join(dir, 'tools', 'qa-build.cjs')]:{qaGamePath:() => qa},
    [path.join(baseRoot, 'tools', 'qa-build.cjs')]:{qaGamePath:() => baseQa}
  };
  const importFixture = name => Object.hasOwn(stubs, name) ? stubs[name] : require(name);
  importFixture.main = localModule;
  const math = Object.create(Math);
  math.random = () => ++nonce / 7;
  const context = vm.createContext({
    require:importFixture, module:localModule, __dirname:hubDir, URL, URLSearchParams, Buffer, Math:math,
    process:{env:{LAB_HOST:'127.0.0.1', LAB_ON_CONNECT:'off', LAB_GAME_ROOT:dir, LAB_BASE_ROOT:baseRoot}},
    setInterval(fn){ tick = fn; }
  });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'hub.cjs'), 'utf8'), context);
  const retained = () => vm.runInContext('snapshots.size', context);
  async function visit(url, data, expectedStatus=200) {
    const req = new EventEmitter(); req.url = url; req.method = data === undefined ? 'GET' : 'POST';
    let code, bytes;
    const done = handler(req, {writeHead(status){ code = status; }, end(body){ bytes = body; }});
    if (data !== undefined) { req.emit('data', JSON.stringify(data)); req.emit('end'); }
    await done;
    assert.equal(code, expectedStatus, String(bytes));
    return bytes;
  }
  const runFor = async devices => JSON.parse(await visit('/lab/runs', {devices, scenarios:['calm'], backends:['webgpu'], seconds:10}));
  const jobFor = async device => JSON.parse(await visit('/lab/hello', {device})).job.url;

  const a = await runFor(['early', 'late']), early = await jobFor('early'), first = await visit(early);
  assert.match(String(first), /fixture-A/);
  head = 'fixture-B';
  const changeStamp = new Date(stamp.getTime() + 1000);
  const rebuild = (marker, time) => {
    head = marker;
    fs.writeFileSync(qa + '.new', html(head)); fs.utimesSync(qa + '.new', time, time); fs.renameSync(qa + '.new', qa);
  };
  rebuild('fixture-B', changeStamp);
  const b = await runFor(['next']), late = await jobFor('late');
  const delayed = await visit(late), reload = await visit(early), next = await visit(await jobFor('next'));
  t.diagnostic('A first/late/reload: ' + [first, delayed, reload].map(digest).join(' ') + '; next B: ' + digest(next));
  assert.match(String(next), /fixture-B/, 'a separate run must pick up the new worktree');
  assert.deepEqual(delayed, first, 'a later device must get the bytes its run queued');
  assert.deepEqual(reload, first);
  assert.deepEqual(await visit('/game'), next, 'manual browsing without a run still uses the current worktree');
  await visit('/game?lab=not-a-queued-run', undefined, 404);
  const c = await runFor(['same-build']), shared = await jobFor('same-build');
  assert.equal(retained(), 2, 'two active builds, shared by all runs of those bytes');
  assert.deepEqual(await visit(shared), next);
  for (const [id, expected, bytes] of [[a.id, 'fixture-A', first], [b.id, 'fixture-B', next]]) {
    const saved = JSON.parse(fs.readFileSync(path.join(dir, 'output', 'test-lab', id, 'result.json')));
    const report = JSON.parse(await visit('/lab/runs/' + id));
    const exact = {head:expected, raw:digest(html(expected)), served:digest(bytes)};
    for (const build of [saved.build, report.build, ...report.passes.map(p => p.build)])
      assert.deepEqual({head:build.head, raw:build.gameSha256, served:build.servedGameSha256}, exact);
  }
  rebuild('fixture-C', changeStamp);
  await visit('/lab/runs', {devices:['rejected'], scenarios:['calm'], backends:null, seconds:10}, 400);
  assert.equal(retained(), 2, 'a rejected queue request must not retain the new build');
  assert.match(String(await visit('/game')), /fixture-C/, 'same timestamp with a replaced file is still a new build');
  assert.deepEqual(await visit(late), first);

  const report = (run, pass) => visit('/lab/report', {run, pass, status:'blocked', step:'fixture'});
  await report(a.id, 0); tick();
  assert.deepEqual(await visit(early), first, 'a retry while another device is active keeps the same bytes');
  assert.equal(retained(), 2);
  await report(a.id, 1); tick();
  assert.equal(retained(), 1, 'an unreferenced snapshot is released when its result is saved');
  await visit(late, undefined, 410);
  const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'output', 'test-lab', a.id, 'result.json')));
  assert.equal(receipt.complete, true);
  assert.equal(receipt.build.servedGameSha256, digest(first));
  await visit('/lab/runs/' + b.id + '/stop', {});
  assert.equal(retained(), 1, 'another unfinished run still uses this build');
  assert.deepEqual(await visit(shared), next);
  await visit('/lab/runs/' + c.id + '/stop', {});
  assert.equal(retained(), 0, 'no finished run keeps its game bytes');
  await visit(shared, undefined, 410);
  t.diagnostic('live snapshot count after shared runs finish: ' + retained());
  await visit('/lab/hello', {device:'comparison'});
  const pairInput = {device:'comparison', base:baseSha, candidate:'worktree', scenario:'calm', backend:'webgpu', seconds:10, query:''};
  await visit('/lab/compare', {...pairInput, base:'deadbeef'}, 400);
  assert.equal(retained(), 0, 'a mismatching baseline must not queue a build');
  const pair = JSON.parse(await visit('/lab/compare', pairInput));
  assert.equal(retained(), 2);
  const baseJob = await jobFor('comparison');
  const baseBytes = await visit(baseJob);
  assert.match(String(baseBytes), /comparison base/);
  await visit('/game?lab=' + pair.id, undefined, 404);
  await report(pair.id, 0);
  tick();
  rebuild('fixture-D', changeStamp);
  assert.match(String(await visit('/game')), /fixture-D/);
  const candidateJob = await jobFor('comparison');
  const candidateBytes = await visit(candidateJob);
  assert.match(String(candidateBytes), /fixture-C/);
  assert.deepEqual(await visit(baseJob), baseBytes);
  await report(pair.id, 1);
  tick();
  const paired = JSON.parse(fs.readFileSync(path.join(dir, 'output', 'test-lab', pair.id, 'result.json')));
  assert.deepEqual(paired.passes.map(p=>p.variant), ['base', 'candidate']);
  assert.deepEqual(paired.passes.map(p=>p.build.servedGameSha256), [digest(baseBytes), digest(candidateBytes)]);
  assert.equal(retained(), 0);
  await visit(candidateJob, undefined, 410);
});


test('compare reports submission deltas only for successful matching passes', () => {
  const pass = (variant, p50) => ({variant, status:'pass', device:'mac', machine:'mac', scenario:'storm', backend:'webgpu', seconds:10,
    result:{environment:{userAgent:'Chrome', viewport:[1280, 720]}, graphics:{actual:'webgpu'}, summary:{
      dimensionsAndQualityFrames:{'1280x720@manual:1':100}, submissionIntervalMs:{p50, p95:20, p99:23}}}});
  const base = pass('base', 16), candidate = pass('candidate', 15);
  assert.deepEqual(compareRuns({passes:[base,candidate]}).map(v=>v.delta), [-1,0,0]);
  assert.throws(()=>compareRuns({passes:[base,{...candidate,status:'blocked'}]}), /candidate: blocked/);
  assert.throws(()=>compareRuns({passes:[base,{...candidate,machine:'other'}]}), /conditions differed/);
  candidate.result.summary.dimensionsAndQualityFrames['800x450@manual:1'] = 1;
  assert.throws(()=>compareRuns({passes:[base,candidate]}), /one measurable render size/);
});
