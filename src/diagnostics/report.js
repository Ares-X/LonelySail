// The figures the panel shows and the local JSON report (#435). The schema is documented in docs/performance.md
// (the live diagnostics panel). A report carries no save data, no position and no player identity: it is timings, counts, the
// graphics configuration, the browser's own adapter description and the system it reports (system.js).
import { canvas, graphics as device } from '../render/context.js';
import { gpuMemory } from '../render/gpu.js';
import { RT, RenderResolution } from '../render/targets.js';
import { preparedModelCount } from '../render/scene/asset-gltf.js';
import { bootQuery, graphicsLossKey, graphicsRecoveryMode } from '../startup/cover-state.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { OVR, SeaRisk, Weather } from '../world/weather.js';
import { lastBreakdown } from './breakdown.js';
import { diagnose } from './diagnosis.js';
import { parseJSON, readSession, removeSession, writeSession } from '../storage/keys.js';
import { coastWork } from '../world/coastlines.js';
import { summarize } from './stats.js';
import { environment, gpuCapabilities, system } from './system.js';
import { Telemetry, WINDOW_MS, tierName } from './telemetry.js';

const SCHEMA = 'lonelysail-telemetry/5', LAST_KEY = 'lone-sail.telemetry-last';

const round = value => value === null || value === undefined ? null : Math.round(value * 100) / 100;
const fps = ms => ms ? round(1000 / ms) : null;
const timing = ({count, p50, p95, p99, mean, max, onePercentLow, over40, over100}) =>
  ({count, p50:round(p50), p95:round(p95), p99:round(p99), mean:round(mean), max:round(max), onePercentLow:round(onePercentLow), over40, over100});

// The game script of a web build is fingerprinted in its file name; the single-file edition has none.
function build() {
  const script = [...document.scripts].find(({src}) => /game\.[0-9a-f]{16}\.js/.test(src));
  return {id:script ? /game\.([0-9a-f]{16})\.js/.exec(script.src)[1] : null, edition:script ? 'web' : 'single-file', userAgent:navigator.userAgent};
}

function graphics() {
  const s = Telemetry.state;
  return {tier:tierName(), automatic:RenderResolution.automatic, level:RenderResolution.level, eco:RenderResolution.eco, safeMode:graphicsRecoveryMode,
    canvas:{width:canvas.width, height:canvas.height}, internal:{width:RT.w, height:RT.h}, devicePixelRatio:window.devicePixelRatio,
    pixelLimit:RT.pixelLimit < Infinity ? RT.pixelLimit : null, configuration:s?.config.id ?? null,
    pipelinesCompiling:Telemetry.compiling(), switches:s?.switches.slice() ?? []};
}

// What the player is looking at, without a position: the scene the address asked for, what the voyage is doing, the boat,
// the kind of water and the weather and hour that set how much of the sky, sea and rain is drawn.
function context() {
  const W = Weather.cur;
  return {scene:bootQuery.get('scene'), practice:bootQuery.get('practice'), activity:{...Activity}, ship:Boat.ship.id, seaRegion:SeaRisk.current?.id ?? null,
    weather:{preset:OVR[Weather.ovr]?.name ?? null, hour:round(Weather.hour), clockPaused:Weather.paused,
      storm:round(W.storm), rain:round(W.rain), fog:round(W.fog), cloud:round(W.cloud), lightning:round(W.lightning), wind:round(W.wind)}};
}

// Why the page is in safe mode, and the device loss that put it there if this tab saw one (graphics-recovery.js keeps it).
// Safe mode lasts for the tab: the manual's settings page has the button that leaves it.
function stability(lost) {
  const loss = parseJSON(readSession(graphicsLossKey));
  return {deviceLostEvents:lost, safeMode:graphicsRecoveryMode,
    safeModeCause:!graphicsRecoveryMode ? null : loss ? 'device lost' : bootQuery.get('graphics') === 'safe' ? 'address' : 'tab session',
    lastDeviceLoss:loss};
}

// Live GPU textures and buffers, counted since the page loaded (gpu.js).
function resources() {
  const m = gpuMemory;
  return {estimated:true, since:'page load, net of destroy()', textures:{count:m.textures, bytes:m.textureBytes, unknownSize:m.unknownTextures},
    buffers:{count:m.buffers, bytes:m.bufferBytes}};
}

// Every kept configuration: its own frame figures, its passes (sample count, mean, p50, p95 over the newest samples, the last one
// and its age) and the frame graph as recorded at pass begin.
function configurations(s, now) {
  return s.configs.map(c => {
    const whole = summarize(c.gpu, 0), interval = summarize(c.interval, 0);
    return {id:c.id, tier:c.tier, multisampled:c.multisampled, width:c.width, height:c.height, current:c === s.config, sinceMs:Math.round(c.since),
      intervalMs:{count:interval.count, p50:round(interval.p50), p95:round(interval.p95)},
      wholeFrameMs:{count:c.gpuTotal, mean:round(whole.mean), p50:round(whole.p50), p95:round(whole.p95)},
      passes:[...c.passes.values()].map(pass => { const sums = summarize(pass.ring, 0);
        return {label:pass.label, role:pass.role, samples:pass.total, mean:round(sums.mean), p50:round(sums.p50), p95:round(sums.p95), last:round(pass.last), lastAgeMs:Math.round(now - pass.at)}; }),
      graph:[...c.graph].map(([label, {colour, depth}]) => ({label, colour, depth}))};
  });
}

function backend(info) {
  return {api:device.api, fallbackReason:device.fallbackReason ?? null, adapter:{vendor:info.vendor, architecture:info.architecture, device:info.device, description:info.description},
    timestampQuery:info.features.timestampQuery, maxTextureDimension2D:info.maxTextureDimension2D, capabilities:gpuCapabilities()};
}

// The part of the report that needs no frame history: what a failure notice copies when the panel was never on.
function baseline() {
  return {schema:SCHEMA, generatedAt:new Date().toISOString(), uptimeMs:Math.round(performance.now()), build:build(), system:system(), environment:environment(),
    backend:backend(Telemetry.adapterInfo()), graphics:graphics(), context:context(), resources:resources(), stability:stability(null),
    events:Telemetry.enabled ? Telemetry.events() : [], previousSession:previous()};
}

// What the quality controller and the panel are showing, plus the bounded data. now: performance.now().
function collect(now, diagnosisLanguage) {
  const s = Telemetry.state, sums = Telemetry.summaries(now), info = Telemetry.adapterInfo();
  // Only the passes sampled in the configuration that is drawing now: a pass of another one is not shown beside them.
  const passes = [];
  for (const pass of s.passList) {
    const timed = s.config.passes.get(pass.label);
    if (timed) passes.push({label:pass.label, role:pass.role, config:s.config.id, gpuMs:round(timed.last), gpuAgeMs:Math.round(now - timed.at),
      gpuSamples:timed.total, draws:pass.lastDraws, triangles:pass.lastTriangles});
  }
  const roles = {main:{draws:0, triangles:0}, reflection:{draws:0, triangles:0}, shadow:{draws:0, triangles:0}};
  for (const pass of s.passList) { roles[pass.role].draws += pass.lastDraws; roles[pass.role].triangles += pass.lastTriangles; }
  const report = {
    schema:SCHEMA, generatedAt:new Date().toISOString(), uptimeMs:Math.round(now), windowSeconds:WINDOW_MS / 1000,
    diagnosis:null, build:build(), system:system(), environment:environment(), backend:backend(info), graphics:graphics(), context:context(),
    frame:{paused:s.paused || document.hidden, intervalMs:timing(sums.interval), presentMs:timing(sums.present),
      rafFps:fps(sums.interval.mean), presentFps:fps(sums.present.mean)},
    cpu:{callbackMs:timing(sums.callback), simulationMs:timing(sums.simulation), submitMs:timing(sums.submit), longTasks:longTasks(s, now)},
    gpu:{supported:info.features.timestampQuery, wholeFrameMs:info.features.timestampQuery ? timing(sums.gpu) : null,
      sampleAgeMs:s.gpuAt ? Math.round(now - s.gpuAt) : null, requests:s.gpuRequests, samples:s.gpuSamples,
      passes, passesAdditive:false},
    configurations:configurations(s, now), trend:s.trend.slice(),
    geometry:{drawsSubmitted:s.last.draws, trianglesSubmitted:s.last.triangles, passes:s.last.passes, byRole:roles},
    resources:resources(), breakdown:lastBreakdown(),
    streaming:{coast:coastWork(), modelsAwaitingUse:preparedModelCount(), failures:null, bytesTransferred:null},
    stability:stability(s.deviceLost),
    events:Telemetry.events(), eventsDropped:Math.max(0, s.eventsTotal - s.eventCount),
    previousSession:previous()
  };
  // The conclusion reads every figure above and leads the report.
  report.diagnosis = diagnose(report, diagnosisLanguage);
  return report;
}

// Main-thread tasks over 50 ms in the window, where the browser reports them (Chromium); null elsewhere.
function longTasks(s, now) {
  if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return null;
  const since = Telemetry.windowStart(now), ring = s.longTasks, {start, end} = s.excluded;
  let count = 0, totalMs = 0, maxMs = 0;
  for (let i = 0; i < ring.size; i++) {
    const at = ring.slot(i);
    if (ring.times[at] < since || ring.times[at] >= start && ring.times[at] <= end) continue;
    count++; totalMs += ring.values[at]; maxMs = Math.max(maxMs, ring.values[at]);
  }
  return {count, totalMs:round(totalMs), maxMs:round(maxMs)};
}

// The cheap figures of the collapsed chip: two sorts, no pass list, no events.
function chip(now) {
  const s = Telemetry.state, since = Telemetry.windowStart(now), frames = summarize(s.interval, since), gpu = summarize(s.config.gpu, since);
  return {rafFps:fps(frames.mean), p95:frames.p95, gpuMs:gpu.count ? gpu.p50 : null, gpuSupported:Telemetry.gpuSupported};
}

// The compact snapshot kept across a device loss: the page reloads into safe mode once, which empties every ring.
function saveLast() {
  const report = collect(performance.now()), {intervalMs} = report.frame;
  writeSession(LAST_KEY, JSON.stringify({savedAtUptimeMs:report.uptimeMs, build:report.build.id, graphics:report.graphics,
    frame:{rafFps:report.frame.rafFps, ...intervalMs}, gpu:report.gpu.wholeFrameMs, geometry:report.geometry,
    events:report.events.slice(-12)}));
}
let remembered;
function previous() {
  remembered ??= parseJSON(readSession(LAST_KEY));
  return remembered;
}
function forgetPrevious() { remembered = null; removeSession(LAST_KEY); }

// The JSON file the report button saves; the clipboard gets the same text.
const reportText = () => JSON.stringify(collect(performance.now()), null, 2);

export { baseline, chip, collect, forgetPrevious, previous, reportText, saveLast };
