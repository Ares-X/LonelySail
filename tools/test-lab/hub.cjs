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
const {captureSeed, scenarios, seedGame, installFrameCapture, startFrameCapture, finishFrameCapture} = require('../performance-scenes.cjs');
const runs = require('./runs.cjs');
const {wake633Preview, departureJob} = require('./wake633-preview.cjs');
// What a browser cannot tell us (model, memory): the lab's known devices, by device name.
const hardware = require('./devices.json');

const root = path.resolve(__dirname, '../..');
// LAB_GAME_ROOT serves another checkout's QA build (an open PR's worktree, a baseline) with this checkout's lab.
const gameRoot = path.resolve(process.env.LAB_GAME_ROOT || root);
const {qaGamePath} = require(path.join(gameRoot, 'tools/qa-build.cjs'));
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
const {installGpuLossProbe} = require('../webgpu/loss-probe.cjs');
const runnerSource = [installGpuLossProbe, seedGame, installFrameCapture, startFrameCapture, finishFrameCapture].map(String).join('\n')
  + '\n' + fs.readFileSync(path.join(__dirname, 'game-runner.js'), 'utf8');

let game = null;
// Rebuild the QA game when the worktree changed (qaGamePath caches), and record what the run measured.
function currentBuild() {
  const file = qaGamePath(), stat = fs.statSync(file);
  if (game?.mtimeMs !== stat.mtimeMs) {
    const bytes = fs.readFileSync(file);
    const html = bytes.toString('utf8').replace(/<head[^>]*>/, m => `${m}<script>${runnerSource}</script>`);
    game = {mtimeMs:stat.mtimeMs, html:Buffer.from(html), sha256:createHash('sha256').update(bytes).digest('hex')};
  }
  const git = (...args) => execFileSync('git', args, {cwd:gameRoot, encoding:'utf8'}).trim();
  return {checkout:gameRoot, head:git('rev-parse', 'HEAD'), branch:git('rev-parse', '--abbrev-ref', 'HEAD'), dirty:!!git('status', '--porcelain'), gameSha256:game.sha256};
}

const all = [], seen = new Map(), agents = new Map(), locks = new Map();

function save(run) {
  const dir = path.join(out, run.id), file = path.join(dir, 'result.json');
  fs.mkdirSync(dir, {recursive:true});
  const view = {...run, complete:runs.complete(run), passes:run.passes.map(({deadline, ...p}) => ({...p, ...p.result && {result:p.result}}))};
  fs.writeFileSync(file + '.tmp', JSON.stringify(view, null, 2) + '\n');
  fs.renameSync(file + '.tmp', file);
}
function release(pass) { locks.get(pass)?.release(); locks.delete(pass); }

// What a measured pass means: the shared baseline summary plus what this device actually ran.
function judge(pass, report, agent) {
  const base = {device:pass.device, hardware:hardware[pass.device] ?? null, userAgent:report.environment?.userAgent ?? agent?.userAgent, environment:report.environment,
    graphics:report.graphics, boot:report.boot, errors:report.errors ?? [], errorText:report.errorText ?? report.capture?.errorText ?? null, shaders:report.shaders ?? undefined, gpu:report.gpu, recoveryReloads:report.recoveryReloads ?? 0, losses:report.losses ?? [], stalls:report.stalls ?? []};
  if (report.status !== 'measured') return {status:report.status, result:{...base, step:report.step, error:report.error ?? null, target:report.target ?? null}};
  const {capture} = report, summary = summarize(capture.frames, capture.gpu, capture.wall), warnings = [];
  const actual = report.graphics?.actual;
  if (actual !== pass.backend) warnings.push(`requested ${pass.backend} but the game ran ${actual}` + (report.graphics.fallbackReason ? ` (${report.graphics.fallbackReason})` : ''));
  if (/swiftshader|llvmpipe|software|basic render/i.test(report.environment.webglRenderer || '')) warnings.push('software renderer');
  if (capture.hidden) warnings.push('page was hidden during capture');
  const insufficient = summary.presentationCount < 2 || capture.wall < pass.seconds * 950;
  if (insufficient) warnings.push('insufficient frame capture');
  if (base.stalls.length) warnings.push('simulation stalled: ' + base.stalls.map(x => `simT ${x.simT.toFixed(2)} halted=${x.halted} boot=${x.boot}`).join('; '));
  if (base.recoveryReloads > 0) warnings.push('game automatically reloaded after device loss');
  const runtimeError = !!(base.losses.length || summary.faultedFrames || capture.deviceLost || capture.halted || capture.errorText || base.errors.length);
  if (runtimeError) warnings.push('runtime error or device loss during capture');
  const status = actual !== pass.backend ? 'blocked' : runtimeError || base.recoveryReloads > 0 || insufficient || capture.hidden ? 'fail' : 'pass';
  return {status, result:{...base, render:report.render, summary, warnings, initial:capture.initial, final:capture.final, deviceLost:capture.deviceLost}};
}

function tick() {
  const now = Date.now();
  launchJob?.expire(now);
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
    userAgent:agents.get(device)?.userAgent, running:(device === 'iphone' && launchJob?.running()) || all.some(r => r.passes.some(p => p.device === device && p.status === 'running'))}));
}

// LAB_ON_CONNECT=off turns the arrival check off.
const onConnect = process.env.LAB_ON_CONNECT === 'off' ? null : {scenarios:['calm', 'storm'], backends:['webgpu', 'webgl2'], seconds:20};

function queue(devices, {scenarios:names, backends, seconds, query, repeat}) {
  const now = Date.now(), id = new Date(now).toISOString().replace(/\D/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
  const run = runs.createRun({id, devices, scenarios:names, backends, seconds, query, repeat, build:currentBuild(), now});
  all.push(run); save(run);
  return {id, passes:run.passes.length, devices, result:path.relative(root, path.join(out, id, 'result.json'))};
}

const pageIdentity = page => ({tabId:page?.tabId, timeOrigin:page?.timeOrigin, type:page?.type});
const sameParent = (owner, page) => owner && owner.tabId === page?.tabId && owner.timeOrigin === page?.timeOrigin;

let launchJob;
const routes = {
  'POST /lab/hello': async request => {
    const {device, machine = device, userAgent, busy, frame, page} = await body(request), now = Date.now();
    // A device that connects for the first time, or comes back after going offline, gets the standard check unasked.
    const arrived = !(now - (seen.get(device) ?? -Infinity) < runs.offlineMs);
    const gap = now - (seen.get(device) ?? now);
    if (gap > 10_000) console.log(`${device} back after ${Math.round(gap / 1000)} s; page ${JSON.stringify(page)}`);
    seen.set(device, now); agents.set(device, {userAgent, machine});
    if (arrived && onConnect) console.log(`${device} connected: run ${queue([device], onConnect).id}`);
    if (device === 'iphone' && launchJob?.running()) return {job:null, running:true};
    const isRunning = pass => pass.device === device && pass.status === 'running';
    const active = all.find(run => run.passes.some(isRunning));
    let assignment = active && {run:active, index:active.passes.findIndex(isRunning)};
    const current = active?.passes[assignment.index];
    if (frame && sameParent(current?.dispatch.ownerPage, page)) current.lastFrame = {...frame, seenAt:now};
    // A report can arrive before the parent drops its old iframe. Wait for its idle poll.
    const next = !assignment && !busy && runs.nextPass(all, device);
    // One lock per machine: two browsers on one laptop (discrete and integrated GPU) share its CPU, power and heat.
    const lock = next && tryGpuLock(`test-lab ${next.run.id} ${device}`, machine);
    if (lock) {
      const pass = next.run.passes[next.index];
      // The game is rebuilt when its checkout changes, so record the build each pass actually loads, not the one at queue time.
      pass.build = currentBuild();
      runs.start(pass, now);
      pass.dispatch = {offers:0};
      locks.set(pass, lock);
      assignment = next;
    }
    if (!busy && !assignment && !next && launchJob && device === 'iphone' && /iPhone/.test(userAgent)) {
      const job = launchJob.offer();
      if (job) return {job, running:true};
    }
    if (busy || !assignment) return {job:null, running:!!assignment};
    const {run, index} = assignment, pass = run.passes[index], {dispatch} = pass;
    // The reply can be lost during parent navigation. Offer the same job until its HTML request arrives.
    if (dispatch.htmlRequestedAt !== undefined) {
      if (sameParent(dispatch.ownerPage, page)) {
        if (dispatch.idleAfterRequestAt === undefined) {
          dispatch.idleAfterRequestAt = now;
          dispatch.idlePage = pageIdentity(page);
          run.dirty = true;
        }
      } else if (dispatch.unmatchedIdleAt === undefined) {
        dispatch.unmatchedIdleAt = now;
        dispatch.unmatchedIdlePage = pageIdentity(page);
        run.dirty = true;
      }
      return {job:null, running:true};
    }
    dispatch.offers++;
    dispatch.lastOfferedAt = now;
    dispatch.lastOfferPage = pageIdentity(page);
    run.dirty = true;
    const config = scenarios[pass.scenario], url = new URL('/game?' + config.query, hubUrl);
    for (const [k, v] of Object.entries({seed:captureSeed, seconds:pass.seconds, action:config.action ?? ''})) url.searchParams.set(k, v);
    if (pass.backend === 'webgl2') url.searchParams.set('gpu', 'webgl2');
    for (const [k, v] of new URLSearchParams(pass.query)) url.searchParams.set(k, v);
    url.searchParams.set('lab', run.id);
    url.searchParams.set('pass', index);
    url.searchParams.delete('labTab');
    url.searchParams.delete('labParent');
    if (page?.tabId && Number.isFinite(page.timeOrigin)) {
      url.searchParams.set('labTab', page.tabId);
      url.searchParams.set('labParent', page.timeOrigin);
    }
    return {job:{url:url.pathname + url.search, label:`${pass.scenario} · ${pass.backend}${pass.query ? ' · ' + pass.query : ''} · ${pass.seconds}s`}, running:true};
  },
  'POST /lab/phase': async request => {
    const {run:id, pass:index, phase, timeOrigin, reportStatus} = await body(request);
    const run = all.find(entry => entry.id === id);
    const pass = Number.isInteger(index) && run?.passes[index], dispatch = pass?.dispatch;
    const field = phase === 'started' ? 'runnerStarted' : phase === 'parentReload' ? 'parentReload' : null;
    if (!field || dispatch?.htmlRequestedAt === undefined || !Number.isFinite(timeOrigin)) return {ok:false};
    if (!dispatch[field] || phase === 'started' && timeOrigin < dispatch[field].timeOrigin) {
      dispatch[field] = {timeOrigin, seenAt:Date.now(), ...(phase === 'parentReload' && {reportStatus})};
      run.dirty = true;
    }
    return {ok:true};
  },
  'POST /lab/report': async request => {
    const report = await body(request), run = all.find(r => r.id === report.run), pass = run?.passes[report.pass];
    if (!pass) return {ok:false};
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
  'GET /lab/devices': async () => devices()
};

function serve() {
  const {key, cert, certPath} = certificate();
  const lab = fs.readFileSync(path.join(__dirname, 'lab.html'));
  if (process.env.LAB_WAKE633_LAUNCH) launchJob = departureJob(out, tryGpuLock, body);
  const preview = wake633Preview(process.env.LAB_WAKE633_A, process.env.LAB_WAKE633_B, process.env.LAB_WAKE633_LAUNCH, launchJob?.gameRequested);
  currentBuild();
  https.createServer({key, cert}, async (request, response) => {
    const url = new URL(request.url, hubUrl), send = (code, type, data) => { response.writeHead(code, {'content-type':type, 'cache-control':'no-store'}); response.end(data); };
    try {
      if (launchJob && url.pathname.startsWith('/lab/departure/') && await launchJob.handle(request,url,send)) return;
      if (preview && url.pathname.startsWith('/wake633/') && await preview(request,response,url)) return;
      const route = routes[request.method + ' ' + url.pathname];
      const match = url.pathname.match(/^\/lab\/runs\/([\w-]+)(\/stop)?$/), run = match && all.find(r => r.id === match[1]);
      if (route) return send(200, 'application/json', JSON.stringify(await route(request)));
      if (run && match[2] && request.method === 'POST') { runs.cancel(run, Date.now()).forEach(release); save(run); return send(200, 'application/json', '{"ok":true}'); }
      if (run) return send(200, 'application/json', JSON.stringify({...run, complete:runs.complete(run)}));
      if (url.pathname === '/lab' || url.pathname === '/') return send(200, 'text/html; charset=utf-8', lab);
      if (url.pathname === '/game') {
        const run = all.find(entry => entry.id === url.searchParams.get('lab'));
        const pass = run?.passes[url.searchParams.get('pass')];
        const dispatch = pass?.status === 'running' ? pass.dispatch : undefined;
        const tabId = url.searchParams.get('labTab'), parentStart = url.searchParams.get('labParent');
        const parent = tabId && parentStart && Number.isFinite(Number(parentStart)) ? {tabId, timeOrigin:Number(parentStart)} : null;
        if (dispatch?.ownerPage && !sameParent(dispatch.ownerPage, parent))
          return send(409, 'text/plain', 'test lab game was already taken by another parent');
        currentBuild();
        if (dispatch && dispatch.htmlRequestedAt === undefined) {
          dispatch.htmlRequestedAt = Date.now();
          if (parent) dispatch.ownerPage = parent;
          run.dirty = true;
        }
        return send(200, 'text/html; charset=utf-8', game.html);
      }
      if (url.pathname === '/lab/cert.crt') return send(200, 'application/x-x509-ca-cert', fs.readFileSync(certPath));
      if (url.pathname === '/lab/windows.ps1') return send(200, 'text/plain; charset=utf-8', fs.readFileSync(path.join(__dirname, 'windows.ps1'), 'utf8').replaceAll('__HUB__', hubUrl));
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

