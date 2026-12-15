'use strict';
// Test-lab run state: which pass each LAN device runs next, and what becomes of passes that never report.
// Pure functions over plain objects so the rules are testable without a browser; the hub owns I/O and GPU locks.
// A pass is queued → running → pass | fail | blocked, or ends as timeout | offline | cancelled. Only 'pass' is success.

// Stopgap, not the cause: Chrome on the Windows RTX 5080 laptop blocks the reloaded lab page for ~50 s after unloading a
// game document (navigation timing: response at 17 ms, unload done at 21 ms, first script at 52 s). Until the teardown is
// traced (#607), a device counts as offline after 90 s of silence rather than 30 s.
// LAB_OFFLINE_SECONDS lengthens it further when a pass is expected to block the page (diagnosing a long stall).
const offlineMs = (+process.env.LAB_OFFLINE_SECONDS || 90) * 1000;
const bootBudgetMs = 150_000;
const finished = new Set(['pass', 'fail', 'blocked', 'timeout', 'offline', 'cancelled']);

const qualityScales = {low:.7, medium:.9, high:1};

function fixedRender(quality, resolution) {
  if (quality === undefined && resolution === undefined) return;
  const profile = quality === undefined ? 'high' : quality;
  if (typeof profile !== 'string' || !Object.hasOwn(qualityScales, profile)) throw Error('quality must be low, medium or high');
  let size;
  if (resolution !== undefined) {
    if (typeof resolution !== 'string' || !/^\d{1,5}x\d{1,5}$/i.test(resolution))
      throw Error('resolution must be WIDTHxHEIGHT in pixels');
    size = resolution.toLowerCase().split('x').map(Number);
    if (size.some(value => value < 16 || value > 16384)) throw Error('resolution dimensions must be between 16 and 16384 pixels');
  }
  return {profile, scale:qualityScales[profile], ...(size && {size})};
}

function renderMismatch(request, render, frames) {
  if (!request) return [];
  if (!render) return ['fixed render settings were not reported'];
  const {profile, scale, size} = request, quality = 'manual:' + scale;
  const {canvas = [], targets = []} = render;
  const sameSize = (width, height) => !size || width === size[0] && height === size[1];
  const warnings = [];
  if (render.quality !== quality || render.profile !== profile)
    warnings.push(`requested fixed ${profile} but the game ran ${render.quality} / ${render.profile}`);
  if (!sameSize(...canvas) || !sameSize(...targets))
    warnings.push(`requested ${size.join('×')} but canvas was ${canvas.join('×') || 'unreported'} and targets were ${targets.join('×') || 'unreported'}`);
  if (frames.some(frame => frame.draws > 0 && (frame.quality !== quality || !sameSize(frame.width, frame.height))))
    warnings.push('render settings differed from the request during frame capture');
  return warnings;
}

function createRun({id, devices, scenarios, backends, seconds, query = '', repeat = 1, build, render, now}) {
  const passes = [];
  for (const device of devices) for (const scenario of scenarios) for (const backend of backends) for (let i = 0; i < repeat; i++)
    passes.push({device, scenario, backend, seconds, query, ...(render && {render}), status:'queued'});
  return {id, createdAt:new Date(now).toISOString(), build, passes};
}

// The next queued pass for a device that is not already running one, across runs in creation order.
function nextPass(runs, device) {
  if (runs.some(run => run.passes.some(p => p.device === device && p.status === 'running'))) return null;
  for (const run of runs) {
    const index = run.passes.findIndex(p => p.device === device && p.status === 'queued');
    if (index >= 0) return {run, index};
  }
  return null;
}

function start(pass, now) {
  pass.status = 'running';
  pass.startedAt = now;
  // labboot=<s> in the pass query lengthens the page's boot limit; the hub waits a minute past it.
  const boot = +new URLSearchParams(pass.query ?? '').get('labboot') * 1000 + 60_000;
  pass.deadline = now + Math.max(bootBudgetMs, boot) + pass.seconds * 1000;
}

function settle(pass, status, result, now) {
  if (finished.has(pass.status)) return false;
  Object.assign(pass, {status, finishedAt:now}, result && {result});
  return true;
}

// Called on every hub tick: running passes past their deadline time out, and work for a device that stopped
// polling ends offline. Returns the passes it settled so the hub can release their locks.
function expire(runs, lastSeen, now) {
  const settled = [];
  for (const run of runs) for (const pass of run.passes) {
    const gone = !(now - (lastSeen.get(pass.device) ?? -Infinity) < offlineMs);
    if (pass.status === 'running' && now > pass.deadline) settle(pass, 'timeout', {error:'no report before the deadline', lastFrame:pass.lastFrame ?? null}, now) && settled.push(pass);
    else if ((pass.status === 'running' || pass.status === 'queued') && gone) settle(pass, 'offline', {error:'device stopped polling the hub'}, now) && settled.push(pass);
  }
  return settled;
}

function cancel(run, now) {
  return run.passes.filter(pass => settle(pass, 'cancelled', null, now));
}

const complete = run => run.passes.every(p => finished.has(p.status));

function compareRuns(run) {
  const [base, candidate] = run.passes;
  if (run.passes.length !== 2 || base.variant !== 'base' || candidate.variant !== 'candidate')
    throw Error('the hub did not return a paired comparison');
  if (base.status !== 'pass' || candidate.status !== 'pass')
    throw Error(`comparison did not complete successfully (base: ${base.status}, candidate: ${candidate.status})`);
  const signature = pass => {
    const {environment, graphics, summary, warnings} = pass.result;
    const sizes = Object.keys(summary.dimensionsAndQualityFrames);
    if (sizes.length !== 1 || warnings?.includes('software renderer') || !environment?.userAgent)
      throw Error(`${pass.variant} did not keep one measurable render size and quality on the target GPU`);
    return JSON.stringify([pass.device, pass.machine, pass.scenario, pass.backend, pass.seconds, pass.query,
      graphics.actual, graphics.adapter, environment.userAgent, environment.webglRenderer, environment.devicePixelRatio,
      environment.viewport, sizes[0]]);
  };
  if (signature(base) !== signature(candidate))
    throw Error('comparison conditions differed (device, scene, sampler, renderer, viewport or render size/quality)');
  return ['p50', 'p95', 'p99'].map(percentile => {
    const a = base.result.summary.submissionIntervalMs?.[percentile], b = candidate.result.summary.submissionIntervalMs?.[percentile];
    if (!Number.isFinite(a) || !Number.isFinite(b)) throw Error('both passes must provide submitted-frame intervals');
    return {percentile, base:a, candidate:b, delta:b-a};
  });
}

module.exports = {compareRuns, fixedRender, renderMismatch, createRun, nextPass, start, settle, expire, cancel, complete, offlineMs};
