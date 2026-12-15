'use strict';
// LAN test lab hub (Issue #607). Serves this worktree's QA build over https to phones and other computers on the home
// LAN, hands each connected device its queued passes, and writes output/test-lab/<runId>/result.json.
//   npm run lab:serve            then open https://<this Mac>:38810/lab on each device (Windows: see windows.ps1)
//   npm run lab -- run           calm + storm on WebGPU and WebGL2, on every connected device
// The LAN is trusted: no accounts or tokens. https only because WebGPU needs a secure context.
const https = require('node:https');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {tryGpuLock} = require('../gpu-lock.cjs');
const {summarize} = require('../performance-baseline.cjs');
const {captureSeed, scenarios, seedGame, installFrameCapture, startFrameCapture, finishFrameCapture, applyFixedQuality} = require('../performance-scenes.cjs');
const runs = require('./runs.cjs');
// What a browser cannot tell us (model, memory): the lab's known devices, by device name.
const hardware = require('./devices.json');

const root = path.resolve(__dirname, '../..');
// LAB_GAME_ROOT serves another checkout's QA build (an open PR's worktree, a baseline) with this checkout's lab.
const gameRoot = path.resolve(process.env.LAB_GAME_ROOT || root);
// Only the hub operator can configure a baseline checkout. Requests select it by commit, never by path.
const baseRoot = process.env.LAB_BASE_ROOT && path.resolve(process.env.LAB_BASE_ROOT);
const out = path.join(root, 'output', 'test-lab');
const port = +(process.env.LAB_PORT || 38810);
const lanIp = process.env.LAB_HOST || Object.values(os.networkInterfaces()).flat()
  .find(a => a.family === 'IPv4' && !a.internal && /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))\./.test(a.address))?.address || '127.0.0.1';
const hubUrl = `https://${lanIp}:${port}`;

// One self-signed certificate per LAN address, usable as its own root so a device can trust it once.
function certificate() {
  const dir = path.join(out, 'cert'), key = path.join(dir, 'key.pem'), cert = path.join(dir, `cert-${lanIp}.pem`);
  if (!fs.existsSync(cert)) {
    fs.mkdirSync(dir, {recursive:true});
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '825', '-subj', '/CN=LonelySail Test Lab ' + lanIp,
      '-addext', `subjectAltName=IP:${lanIp},IP:127.0.0.1,DNS:localhost`, '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'extendedKeyUsage=serverAuth'], {stdio:'ignore'});
  }
  return {key:fs.readFileSync(key), cert:fs.readFileSync(cert), certPath:cert};
}

// The scenes a page can set up on its own (no keyboard or Playwright steps).
const supported = name => scenarios[name] && (!scenarios[name].action || scenarios[name].action === 'night') && !scenarios[name].pine;
const runnerSource = [seedGame, installFrameCapture, startFrameCapture, finishFrameCapture, applyFixedQuality].map(String).join('\n')
  + '\n' + fs.readFileSync(path.join(__dirname, 'game-runner.js'), 'utf8');

const games = new Map();
// Rebuild the QA game when its checkout changes (qaGamePath caches), and record the bytes the run will serve.
function currentBuild(checkout = gameRoot, expected) {
  const git = (...args) => execFileSync('git', args, {cwd:checkout, encoding:'utf8'}).trim();
  const head = git('rev-parse', 'HEAD'), dirty = !!git('status', '--porcelain');
  if (expected && (dirty || !head.startsWith(expected)))
    throw Error('compare baseline must be a clean LAB_BASE_ROOT checkout at ' + expected);
  const {qaGamePath} = require(path.join(checkout, 'tools/qa-build.cjs'));
  const file = qaGamePath(), {dev, ino, size, mtimeNs} = fs.statSync(file, {bigint:true});
  const stamp = [dev, ino, size, mtimeNs].join(':');
  let game = games.get(checkout);
  if (game?.stamp !== stamp) {
    const bytes = fs.readFileSync(file);
    const html = Buffer.from(bytes.toString('utf8').replace(/<head[^>]*>/, m => `${m}<script>${runnerSource}</script>`));
    const hash = data => createHash('sha256').update(data).digest('hex');
    game = {stamp, html, sha256:hash(bytes), servedSha256:hash(html)};
    games.set(checkout, game);
  }
  return {html:game.html, build:{checkout, head, branch:git('rev-parse', '--abbrev-ref', 'HEAD'), dirty,
    gameSha256:game.sha256, servedGameSha256:game.servedSha256}};
}

function runHashes(run) {
  return new Set([run.build.servedGameSha256, ...run.passes.map(pass => (pass.build ?? run.build).servedGameSha256)]);
}

// The exact response (including the runner) is shared by live runs using the same bytes.
const snapshots = new Map();
const all = [], seen = new Map(), agents = new Map(), locks = new Map();
// Machines whose lab browsers the Windows worker loop restarts at its next poll (worker.ps1).
const restarts = new Set();

function save(run) {
  const dir = path.join(out, run.id), file = path.join(dir, 'result.json');
  fs.mkdirSync(dir, {recursive:true});
  const view = {...run, complete:runs.complete(run), passes:run.passes.map(({deadline, ...p}) => ({...p, ...p.result && {result:p.result}}))};
  fs.writeFileSync(file + '.tmp', JSON.stringify(view, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
  if (view.complete) {
    const active = new Set(all.filter(other => !runs.complete(other)).flatMap(other => [...runHashes(other)]));
    for (const hash of runHashes(run)) if (!active.has(hash)) snapshots.delete(hash);
  }
}
function release(pass) { locks.get(pass)?.release(); locks.delete(pass); }

// What a measured pass means: the shared baseline summary plus what this device actually ran.
function judge(pass, report, agent) {
  const base = {device:pass.device, hardware:hardware[pass.device] ?? null, userAgent:report.environment?.userAgent ?? agent?.userAgent, environment:report.environment,
    graphics:report.graphics, boot:report.boot, errors:report.errors ?? [], errorText:report.errorText ?? report.capture?.errorText ?? null, shaders:report.shaders ?? undefined, frames:report.frames ?? undefined, losses:report.losses ?? [], stalls:report.stalls ?? []};
  if (report.status !== 'measured') return {status:report.status, result:{...base, step:report.step, error:report.error ?? null, target:report.target ?? null}};
  const {capture} = report, summary = summarize(capture.frames, capture.gpu, capture.wall), warnings = [];
  const actual = report.graphics?.actual;
  if (actual !== pass.backend) warnings.push(`requested ${pass.backend} but the game ran ${actual}` + (report.graphics.fallbackReason ? ` (${report.graphics.fallbackReason})` : ''));
  if (/swiftshader|llvmpipe|software|basic render/i.test(report.environment.webglRenderer || '')) warnings.push('software renderer');
  if (capture.hidden) warnings.push('page was hidden during capture');
  const insufficient = summary.presentationCount < 2 || capture.wall < pass.seconds * 950;
  if (insufficient) warnings.push('insufficient frame capture');
  if (base.stalls.length) warnings.push('simulation stalled: ' + base.stalls.map(x => `simT ${x.simT.toFixed(2)} halted=${x.halted} boot=${x.boot}`).join('; '));
  const runtimeError = !!(base.losses.length || summary.faultedFrames || capture.deviceLost || capture.halted || capture.errorText || base.errors.length);
  if (runtimeError) warnings.push('runtime error or device loss during capture');
  const mismatch = runs.renderMismatch(pass.render, report.render, capture.frames);
  warnings.push(...mismatch);
  const status = actual !== pass.backend ? 'blocked' : runtimeError || insufficient || capture.hidden ? 'fail' : mismatch.length ? 'blocked' : 'pass';
  return {status, result:{...base, render:report.render, summary, warnings, initial:capture.initial, final:capture.final, deviceLost:capture.deviceLost}};
}

function tick() {
  const now = Date.now();
  for (const pass of runs.expire(all, seen, now)) { release(pass); all.find(r => r.passes.includes(pass)).dirty = true; }
  for (const run of all) if (run.dirty) { run.dirty = false; save(run); }
}

function body(request) {
  return new Promise((resolve, reject) => {
    let text = '';
    request.on('data', chunk => { text += chunk; if (text.length > 64e6) request.destroy(); });
    request.on('end', () => { try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); } });
  });
}

function devices() {
  const now = Date.now();
  return [...seen].map(([device, at]) => ({device, online:now - at < runs.offlineMs, lastSeenSecondsAgo:Math.round((now - at) / 1000),
    userAgent:agents.get(device)?.userAgent, running:all.some(r => r.passes.some(p => p.device === device && p.status === 'running'))}));
}

// LAB_ON_CONNECT=off turns the arrival check off.
const onConnect = process.env.LAB_ON_CONNECT === 'off' ? null : {scenarios:['calm', 'storm'], backends:['webgpu', 'webgl2'], seconds:20};

function queue(devices, {scenarios:names, backends, seconds, query, repeat, quality, resolution}, baseline) {
  const now = Date.now(), id = new Date(now).toISOString().replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const render = runs.fixedRender(quality, resolution), candidate = currentBuild();
  const run = runs.createRun({id, devices, scenarios:names, backends, seconds, query, repeat, build:candidate.build, render, now});
  if (baseline) {
    run.passes[0].variant = 'base';
    run.passes[0].build = baseline.build;
    run.passes[1].variant = 'candidate';
    run.passes[1].build = candidate.build;
  }
  save(run);
  all.push(run);
  if (!runs.complete(run)) {
    for (const entry of baseline ? [baseline, candidate] : [candidate])
      snapshots.set(entry.build.servedGameSha256, entry.html);
  }
  return {id, passes:run.passes.length, devices, result:path.relative(root, path.join(out, id, 'result.json'))};
}

const routes = {
  'POST /lab/hello': async request => {
    const {device, machine = device, userAgent, frame, page} = await body(request), now = Date.now();
    // A device that connects for the first time, or comes back after going offline, gets the standard check unasked.
    const arrived = !(now - (seen.get(device) ?? -Infinity) < runs.offlineMs);
    const gap = now - (seen.get(device) ?? now);
    if (gap > 10_000) console.log(`${device} back after ${Math.round(gap / 1000)} s; page ${JSON.stringify(page)}`);
    seen.set(device, now); agents.set(device, {userAgent, machine});
    if (arrived && onConnect) console.log(`${device} connected: run ${queue([device], onConnect).id}`);
    const current = all.flatMap(r => r.passes).find(p => p.device === device && p.status === 'running');
    if (current && frame) current.lastFrame = {...frame, seenAt:now};
    let running = !!current, job = null;
    const next = !running && runs.nextPass(all, device);
    // One lock per machine: two browsers on one laptop (discrete and integrated GPU) share its CPU, power and heat.
    const lock = next && tryGpuLock(`test-lab ${next.run.id} ${device}`, machine);
    if (lock) {
      const pass = next.run.passes[next.index], config = scenarios[pass.scenario];
      pass.build ??= next.run.build;
      if (pass.variant) pass.machine = machine;
      runs.start(pass, now); locks.set(pass, lock); next.run.dirty = running = true;
      const url = new URL('/game?' + config.query, hubUrl);
      for (const [k, v] of Object.entries({seed:captureSeed, seconds:pass.seconds, action:config.action ?? ''})) url.searchParams.set(k, v);
      if (pass.backend === 'webgl2') url.searchParams.set('gpu', 'webgl2');
      for (const [k, v] of new URLSearchParams(pass.query)) url.searchParams.set(k, v);
      // These parameters are owned by the validated run settings.
      url.searchParams.delete('labQuality');
      url.searchParams.delete('labResolution');
      if (pass.render) {
        url.searchParams.set('labQuality', pass.render.scale);
        if (pass.render.size) url.searchParams.set('labResolution', pass.render.size.join('x'));
      }
      url.searchParams.set('lab', next.run.id); url.searchParams.set('pass', next.index);
      job = {url:url.pathname + url.search, size:pass.render?.size, label:`${pass.scenario} · ${pass.backend}${pass.query ? ' · ' + pass.query : ''} · ${pass.seconds}s`};
    }
    return {job, running};
  },
  'POST /lab/report': async request => {
    const report = await body(request), run = all.find(r => r.id === report.run), pass = run?.passes[report.pass];
    if (!pass) return {ok:false};
    // labframes (game-runner.js): the JPEGs go beside result.json, their names into it.
    if (report.frames) {
      fs.mkdirSync(path.join(out, run.id), {recursive:true});
      report.frames = report.frames.map(({jpeg, ...frame}, i) => {
        const file = `pass${report.pass}-${String(i).padStart(2, '0')}-${frame.label}-${frame.atMs}ms.jpg`;
        fs.writeFileSync(path.join(out, run.id, file), Buffer.from(jpeg.split(',')[1], 'base64'));
        return {...frame, file};
      });
    }
    const {status, result} = judge(pass, report, agents.get(pass.device));
    if (runs.settle(pass, status, result, Date.now())) { release(pass); run.dirty = true; }
    return {ok:true};
  },
  'POST /lab/runs': async request => {
    const o = await body(request), online = devices().filter(d => d.online).map(d => d.device);
    const wanted = !o.devices || o.devices === 'all' ? online : o.devices;
    const unknown = o.scenarios.filter(s => !supported(s));
    if (unknown.length) throw Error('scenarios a device page cannot set up yet: ' + unknown.join(', '));
    if (!wanted.length) throw Error('no device is connected: open ' + hubUrl + '/lab on one');
    return queue(wanted, o);
  },
  'POST /lab/compare': async request => {
    const {device, base, candidate, scenario, backend, seconds, query} = await body(request);
    if (typeof base !== 'string' || !/^[\da-f]{7,40}$/i.test(base) || candidate !== 'worktree')
      throw Error('compare requires a base commit SHA and candidate worktree');
    if (!baseRoot || baseRoot === gameRoot) throw Error('configure a separate LAB_BASE_ROOT checkout on this hub');
    if (!devices().some(entry => entry.device === device && entry.online)) throw Error('compare requires one online device');
    if (!supported(scenario) || !['webgpu', 'webgl2'].includes(backend) || !Number.isFinite(seconds) || seconds <= 0 || typeof query !== 'string')
      throw Error('compare requires one supported scenario, one backend and a positive duration');
    const baseline = currentBuild(baseRoot, base.toLowerCase());
    return queue([device], {scenarios:[scenario], backends:[backend], seconds, query, repeat:2}, baseline);
  },
  'GET /lab/devices': async () => devices(),
  'POST /lab/restart': async request => {
    const {machine} = await body(request);
    if (![...agents.values()].some(agent => agent.machine === machine)) throw Error('no device has connected from machine ' + machine);
    restarts.add(machine);
    console.log(`${machine}: lab browsers restart at the worker's next poll`);
    return {ok:true, machine};
  }
};

function serve() {
  const {key, cert, certPath} = certificate();
  const lab = fs.readFileSync(path.join(__dirname, 'lab.html'));
  currentBuild();
  https.createServer({key, cert}, async (request, response) => {
    const url = new URL(request.url, hubUrl), send = (code, type, data) => { response.writeHead(code, {'content-type':type, 'cache-control':'no-store'}); response.end(data); };
    try {
      const route = routes[request.method + ' ' + url.pathname];
      const match = url.pathname.match(/^\/lab\/runs\/([\w-]+)(\/stop)?$/), run = match && all.find(r => r.id === match[1]);
      if (route) return send(200, 'application/json', JSON.stringify(await route(request)));
      if (run && match[2] && request.method === 'POST') { runs.cancel(run, Date.now()).forEach(release); save(run); return send(200, 'application/json', '{"ok":true}'); }
      if (run) return send(200, 'application/json', JSON.stringify({...run, complete:runs.complete(run)}));
      if (url.pathname === '/lab' || url.pathname === '/') return send(200, 'text/html; charset=utf-8', lab);
      if (url.pathname === '/game') {
        const id = url.searchParams.get('lab');
        if (id !== null) {
          const queued = all.find(r => r.id === id);
          if (!queued) return send(404, 'text/plain', 'test lab run not found');
          if (runs.complete(queued)) return send(410, 'text/plain', 'test lab run finished');
          const index = url.searchParams.get('pass'), pass = queued.passes[index];
          if (queued.passes[0]?.variant && !pass) return send(404, 'text/plain', 'test lab pass not found');
          return send(200, 'text/html; charset=utf-8', snapshots.get((pass?.build ?? queued.build).servedGameSha256));
        }
        return send(200, 'text/html; charset=utf-8', currentBuild().html);
      }
      if (url.pathname === '/lab/cert.crt') return send(200, 'application/x-x509-ca-cert', fs.readFileSync(certPath));
      if (url.pathname === '/lab/windows.ps1' || url.pathname === '/lab/worker.ps1')
        return send(200, 'text/plain; charset=utf-8', fs.readFileSync(path.join(__dirname, url.pathname.slice(5)), 'utf8').replaceAll('__HUB__', hubUrl));
      if (url.pathname === '/lab/restart') return send(200, 'text/plain', restarts.delete(url.searchParams.get('machine')) ? 'restart' : 'none');
      // No service worker: every visit loads the build under test.
      send(404, 'text/plain', 'not found');
    } catch (error) { send(400, 'application/json', JSON.stringify({error:error.message})); }
  }).listen(port, '0.0.0.0', () => {
    console.log(`Test lab hub ${hubUrl}
  iPhone / Android / any browser: ${hubUrl}/lab?device=<name>
  Windows (PowerShell): iex (curl.exe -sk ${hubUrl}/lab/windows.ps1 | Out-String)
  Agents: npm run lab -- run`);
  });
  setInterval(tick, 2000);
}

if (require.main === module) serve();

