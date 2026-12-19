// The diagnostic switch and its panel (#435). One small fixed element beside the sailing HUD: a header with the two
// headline numbers and a collapse button, and below it a grid of metric cards (label, value, detail line, bar). Its
// card layout follows the telemetry HUD of https://github.com/ericflo/webgpu-virtual-mesh (commit 563e2b04,
// Apache-2.0); no code or CSS was taken from it. Text is set every 100 ms on existing nodes: no canvas, no blur, no GPU pass.
import { bootQuery, setReportSource } from '../startup/cover-state.js';
import { readLocal, writeLocal } from '../storage/keys.js';
import { measureBreakdown } from './breakdown.js';
import { baseline, chip, collect, forgetPrevious, previous, reportText, saveLast } from './report.js';
import { Telemetry } from './telemetry.js';

const SWITCH_KEY = 'lone-sail.telemetry', OPEN_KEY = 'lone-sail.telemetry-open', REFRESH_MS = 100, PASS_ROWS = 10;
const na = 'N/A';
const partName = {ocean:'Ocean',land:'Land, boats and ports',sky:'Sky, lightning and haze',rigging:'Rigging',
  effects:'Rain, spray, lights and flotsam',mist:'Sea mist and campfires'};
const eventName = new Map([
  ['start','Diagnostics started'], ['texture','Large texture allocated'], ['visibility','Page visibility changed'],
  ['error','Page error reported'], ['boot','Startup state changed'], ['device-lost','GPU device lost'],
  ['quality','Quality changed'], ['diagnosis','Full diagnosis status changed']
]);
const ms = value => value === null ? na : value.toFixed(1);
const count = value => value.toLocaleString('en-US');
const mib = bytes => (bytes / 1048576).toFixed(1);
const kilo = value => value >= 1e6 ? (value / 1e6).toFixed(2) + 'M' : value >= 1e4 ? (value / 1e3).toFixed(1) + 'k' : String(value);
const pct = (value, full) => value === null ? 0 : Math.max(0, Math.min(100, value / full * 100));

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}
// A node whose text is rewritten only when it changed, so an idle figure costs no layout.
function put(node, text) { if (node.textContent !== text) node.textContent = text; }

let panel = null, timer = 0;

// label, a headline value, a detail line and an optional bar, each an existing node updated in place.
function metric(label, {bar = false, wide = false} = {}) {
  const card = element('div', wide ? 'metric-card metric-wide' : 'metric-card'), value = element('div', 'metric-value'), sub = element('div', 'metric-sub');
  card.append(element('div', 'metric-label', label), value, sub);
  let fill = null;
  if (bar) {
    const track = element('div', 'bar-track');
    fill = element('div', 'bar-fill');
    track.append(fill);
    card.append(track);
  }
  return {card, value, sub, fill};
}

function build() {
  const root = element('aside', 'telemetry');
  root.id = 'telemetry';
  root.lang = 'en';
  root.setAttribute('aria-label', 'Performance diagnostics');
  const head = element('div', 'telemetry-head'), compact = element('span', 'telemetry-compact'), toggle = element('button', 'telemetry-ctl');
  toggle.type = 'button';
  head.append(element('i', 'telemetry-dot'), element('b', '', 'Performance diagnostics'), element('span', 'telemetry-badge', 'WebGPU'), compact, toggle);
  const body = element('div', 'telemetry-body');
  const subtitle = element('p', 'telemetry-subtitle');
  const cards = {
    frame:metric('Frame interval', {bar:true}), callback:metric('CPU frame callback', {bar:true}), gpu:metric('GPU frame time', {bar:true}), load:metric('Passes / draws per frame'),
    quality:metric('Quality / render resolution', {bar:true}), switches:metric('Quality changes'), resources:metric('Resources (estimated)'), stream:metric('Streaming / stability'),
    breakdown:metric('Scene breakdown (run full diagnosis)', {wide:true}), conclusion:metric('Diagnosis', {wide:true})
  };
  const grid = element('div', 'telemetry-grid');
  const passes = metric('GPU passes (timestamps overlap; do not add them. Compare within the same configuration.)', {wide:true});
  const passTitle = passes.card.firstChild;
  passes.sub.remove();
  passes.value.remove();
  const barRows = Array.from({length:PASS_ROWS}, () => {
    const row = element('div', 'pass-row'), name = element('span'), track = element('i'), fill = element('u'), value = element('b');
    track.append(fill);
    row.append(name, track, value);
    passes.card.append(row);
    return {row, name, fill, value};
  });
  const passNote = element('div', 'metric-sub');
  passes.card.append(passNote);
  // The per-pass bars come right after the whole-frame GPU card; the rest follow and scroll on a short screen.
  cards.conclusion.card.classList.add('metric-conclusion');
  grid.append(cards.conclusion.card, cards.frame.card, cards.callback.card, cards.gpu.card, cards.load.card, passes.card, cards.quality.card, cards.switches.card, cards.resources.card, cards.stream.card, cards.breakdown.card);
  const previousNote = element('p', 'telemetry-subtitle telemetry-previous');
  previousNote.hidden = true;
  const actions = element('div', 'telemetry-actions');
  const copy = element('button', '', 'Copy report'), save = element('button', '', 'Download JSON'), measure = element('button', '', 'Full diagnosis'), off = element('button', '', 'Turn off diagnostics');
  for (const button of [copy, save, measure, off]) button.type = 'button';
  actions.append(copy, measure, save, off);
  body.append(subtitle, grid, previousNote, actions);
  root.append(head, body);

  const open = value => {
    body.hidden = !value;
    root.classList.toggle('telemetry-collapsed', !value);
    // Words, not a bare +/−: the report buttons live behind this control.
    toggle.textContent = value ? 'Collapse' : 'Report';
    toggle.setAttribute('aria-expanded', String(value));
    toggle.title = value ? 'Collapse diagnostics' : 'Expand diagnostics';
    toggle.setAttribute('aria-label', toggle.title);
  };
  toggle.onclick = () => { open(body.hidden); writeLocal(OPEN_KEY, body.hidden ? '0' : '1'); refresh(); };
  copy.onclick = () => navigator.clipboard.writeText(reportText()).then(() => put(copy, 'Copied'), () => put(copy, 'Copy failed. Download the report.'));
  save.onclick = () => {
    const link = element('a');
    link.href = URL.createObjectURL(new Blob([reportText()], {type:'application/json'}));
    link.download = `lonelysail-telemetry-${Math.round(performance.now() / 1000)}s.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  // About 40 seconds with the canvas covered; the result joins the report and its conclusion.
  measure.onclick = () => {
    measure.disabled = true;
    measureBreakdown((done, total) => put(measure, `Measuring ${done}/${total}`)).finally(() => { measure.disabled = false; put(measure, 'Run again'); refresh(); });
  };
  off.onclick = () => { writeLocal(SWITCH_KEY, '0'); setSwitch(false); };
  previousNote.onclick = () => { forgetPrevious(); previousNote.hidden = true; };
  // Touch and narrow screens start collapsed; a desktop remembers the last choice.
  const narrow = matchMedia('(max-width: 820px), (pointer: coarse)').matches;
  open(!narrow && readLocal(OPEN_KEY) === '1');
  document.body.append(root);
  return {root, compact, body, subtitle, previous:previousNote, copy, cards, barRows, passNote, passTitle};
}

function age(value) { return value === null ? na : (value / 1000).toFixed(1) + ' s ago'; }

// Use the report's decision, not its prose or a second set of bottleneck rules.
function diagnosisSummary(report) {
  const {frame, gpu, cpu}=report, interval=ms(frame.intervalMs.p50);
  const fps=rate=>rate===null ? na : rate.toFixed(0);
  switch (report.diagnosis.bottleneck) {
    case 'gpu':
      return gpu.wholeFrameMs?.p50 != null
        ? `GPU bottleneck · GPU median ${ms(gpu.wholeFrameMs.p50)} ms (p95 ${ms(gpu.wholeFrameMs.p95)} ms)`
        : `Likely GPU bottleneck · Frame interval ${interval} ms; GPU timing unavailable`;
    case 'cpu':
      return `CPU bottleneck · Frame callback median ${ms(cpu.callbackMs.p50)} ms of ${interval} ms between frames`;
    case 'pacing':
      return `Frame pacing · ${fps(frame.rafFps)} callbacks/s, ${fps(frame.presentFps)} frames presented/s`;
    case 'none':
      return `No clear bottleneck · ${fps(frame.presentFps ?? frame.rafFps)} FPS; median frame interval ${interval} ms`;
    default:
      return frame.paused ? 'Not enough samples. Bring the game to the foreground and resume.' :
        'Not enough samples. Sail for 30 seconds, then check again.';
  }
}

function refresh() {
  if (!panel || document.hidden) return;
  const now = performance.now(), c = chip(now);
  put(panel.compact, `${c.rafFps === null ? na : c.rafFps.toFixed(0)} FPS · p95 ${ms(c.p95)} ms · GPU ${c.gpuSupported ? ms(c.gpuMs) : na} ms${previous() ? ' · Previous interruption saved' : ''}`);
  if (panel.body.hidden) return;
  const r = collect(now), k = panel.cards, f = r.frame, interval = f.intervalMs, g = r.gpu, q = r.graphics, geo = r.geometry, res = r.resources, st = r.streaming;
  const a = r.backend.adapter, sys = r.system, named = (...parts) => parts.filter(Boolean).join(' ') || na;
  put(panel.subtitle, `${named(sys.os, sys.osVersion)} · ${named(sys.browser, sys.browserVersion)} · ${[a.vendor, a.architecture].filter(Boolean).join(' ') || na} · ${f.paused ? 'Paused or in background' : 'Running'} · Last ${r.windowSeconds} s`);

  put(k.frame.value, `${interval.mean === null ? na : (1000 / interval.mean).toFixed(1)} FPS · ${ms(interval.mean)} ms`);
  put(k.frame.sub, `p95 ${ms(interval.p95)} · p99 ${ms(interval.p99)} · 1% low ${interval.onePercentLow === null ? na : interval.onePercentLow.toFixed(1)} · Long frames ${interval.over40}/${interval.over100} · Presented ${f.presentFps ?? na} FPS`);
  k.frame.fill.style.width = pct(interval.p95, 33.4).toFixed(0) + '%';

  const cb = r.cpu.callbackMs;
  put(k.callback.value, `${ms(cb.p50)} / ${ms(cb.p95)} ms`);
  put(k.callback.sub, `Simulation p95 ${ms(r.cpu.simulationMs.p95)} · Draw submission p95 ${ms(r.cpu.submitMs.p95)} (CPU, not GPU)`);
  k.callback.fill.style.width = pct(cb.p95, 16.7).toFixed(0) + '%';

  put(k.gpu.value, g.supported ? `${ms(g.wholeFrameMs.p50)} / ${ms(g.wholeFrameMs.p95)} ms` : na);
  put(k.gpu.sub, g.supported ? `p50 / p95 · ${g.wholeFrameMs.count} samples · ${age(g.sampleAgeMs)}` : 'No timestamp-query support. GPU timing is unavailable.');
  k.gpu.fill.style.width = (g.supported ? pct(g.wholeFrameMs.p50, 16.7) : 0).toFixed(0) + '%';

  const role = geo.byRole;
  put(k.load.value, `${geo.passes} passes · ${count(geo.drawsSubmitted)} draws`);
  put(k.load.sub, `${kilo(geo.trianglesSubmitted)} triangles submitted · Main/reflection/shadow ${role.main.draws}/${role.reflection.draws}/${role.shadow.draws}`);

  put(k.quality.value, `${q.tier ?? na} · L${q.level}${q.automatic ? ' Auto' : ''}${q.eco ? ' Eco' : ''} · ${q.internal.width}×${q.internal.height}`);
  put(k.quality.sub, `Canvas ${q.canvas.width}×${q.canvas.height} · DPR ${q.devicePixelRatio} · Pipelines compiling ${q.pipelinesCompiling}`);
  k.quality.fill.style.width = pct(q.level, 6).toFixed(0) + '%';
  put(k.switches.value, `${q.switches.length} changes`);
  put(k.switches.sub, q.switches.length ? q.switches.slice(-3).map(s => `${(s.t / 1000).toFixed(0)}s ${s.fromTier ?? na} L${s.fromLevel}→${s.toTier ?? na} L${s.toLevel}`).join('; ') : 'None');

  put(k.resources.value, `Textures ${res.textures.count} ≈ ${mib(res.textures.bytes)} MiB`);
  put(k.resources.sub, `Buffers ${res.buffers.count} ≈ ${mib(res.buffers.bytes)} MiB · Live allocations tracked since page load`);
  put(k.conclusion.value, diagnosisSummary(r));
  const evidence = [];
  if (!g.supported) evidence.push('This device does not expose GPU timestamps.');
  if (!r.breakdown && r.diagnosis.bottleneck !== 'unknown') evidence.push('Run full diagnosis to separate fixed from per-pixel costs.');
  evidence.push('Download JSON for the detailed findings.');
  put(k.conclusion.sub, evidence.join(' '));
  const b = r.breakdown;
  put(k.breakdown.value, b ? `Frame ${ms(b.full.frameMs)} ms = fixed ${ms(b.frame.fixedMs)} + per megapixel ${ms(b.frame.perMegapixelMs)}` : 'Not measured');
  put(k.breakdown.sub, b ? b.parts.map(part => `${partName[part.id] ?? part.label} ${ms(part.savedMs)}`).join(' · ') + ` · ${b.configuration} ${b.full.width}×${b.full.height}` :
    'Full diagnosis times each scene component and separates fixed from per-pixel costs. The view is covered for about 50 seconds.');
  const s = st.coast, last = r.events.slice(-1)[0];
  put(k.stream.value, `Coast queue ${s.tiles + s.scenery + s.groves + s.shoreJobs}`);
  put(k.stream.sub, `Tiles/props/groves/shore jobs ${s.tiles}/${s.scenery}/${s.groves}/${s.shoreJobs} · Resident props ${s.resident} · Models awaiting use ${st.modelsAwaitingUse} · Device losses ${r.stability.deviceLostEvents} · ${r.stability.safeMode ? 'Safe mode (restart at original quality in Settings)' : 'Normal mode'}${last ? ` · ${(last.t / 1000).toFixed(0)}s ${eventName.get(last.kind) ?? 'Event recorded'}` : ''}`);

  // Only the passes sampled in the configuration drawing now; the title names it and how many frames it has been timed on.
  const config = r.configurations.find(c => c.current);
  put(panel.passTitle, `GPU passes · ${config.id} · n ${config.wholeFrameMs.count} samples (timestamps overlap; do not add them. Compare within this configuration.)`);
  const timed = config.passes.slice().sort((x, y) => y.p50 - x.p50).slice(0, PASS_ROWS);
  const top = timed.length ? timed[0].p50 : 1;
  panel.barRows.forEach((bar, i) => {
    const pass = timed[i];
    bar.row.hidden = !pass;
    if (!pass) return;
    put(bar.name, pass.label);
    bar.fill.style.width = (pass.p50 / top * 100).toFixed(0) + '%';
    put(bar.value, ms(pass.p50));
  });
  put(panel.passNote, g.supported ? `Bars are relative to the slowest pass. See GPU frame time above for the full frame.` : na);
  const p = r.previousSession;
  panel.previous.hidden = !p;
  if (p) put(panel.previous, `Before the last interruption (${(p.savedAtUptimeMs / 1000).toFixed(0)} s): ${p.frame.rafFps ?? na} FPS, p95 ${ms(p.frame.p95)} ms. Click to clear.`);
}

// A failure notice copies the full report when the panel is on, and the parts that need no frame history when it is not.
setReportSource(() => Telemetry.enabled ? collect(performance.now()) : baseline());

function setSwitch(on) {
  if (on === Telemetry.enabled) return;
  if (on) {
    Telemetry.start();
    panel ??= build();
    panel.root.hidden = false;
    document.addEventListener('gpudevicelost', onLoss);
    timer = setInterval(refresh, REFRESH_MS);
    refresh();
  } else {
    clearInterval(timer);
    document.removeEventListener('gpudevicelost', onLoss);
    panel.root.hidden = true;
    Telemetry.stop();
  }
  document.dispatchEvent(new CustomEvent('telemetrychange', {detail:on}));
}
function onLoss() {
  Telemetry.deviceLost();
  saveLast();
}

// The settings checkbox. ?telemetry=1 turns the panel on for this page without touching the saved setting.
// checkbox: the manual's setting. corner: the faint word at the top right of the screen; both are the one saved setting.
// startVoyage calls it once the weather exists, so the full report always has a world to describe.
function initTelemetrySwitch(checkbox, corner) {
  checkbox.checked = bootQuery.get('telemetry') === '1' || readLocal(SWITCH_KEY) === '1';
  checkbox.addEventListener('change', () => {
    writeLocal(SWITCH_KEY, checkbox.checked ? '1' : '0');
    setSwitch(checkbox.checked);
  });
  corner.addEventListener('click', () => { checkbox.checked = !checkbox.checked; checkbox.dispatchEvent(new Event('change')); });
  document.addEventListener('telemetrychange', ({detail}) => { checkbox.checked = detail; corner.setAttribute('aria-pressed', String(detail)); });
  setSwitch(checkbox.checked);
}

export { initTelemetrySwitch };
