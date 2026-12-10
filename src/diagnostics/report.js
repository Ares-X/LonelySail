// The figures the panel shows and the local JSON report (#435). The schema is documented in docs/performance.md
// ("实时诊断"). A report carries no save data, no position and no player identity: it is timings, counts, the
// graphics configuration and the browser's own adapter description.
import { canvas } from '../render/context.js';
import { RT, RenderResolution } from '../render/targets.js';
import { preparedModelCount } from '../render/scene/asset-gltf.js';
import { graphicsRecoveryMode } from '../startup/cover-state.js';
import { parseJSON, readSession, removeSession, writeSession } from '../storage/keys.js';
import { coastWork } from '../world/coastlines.js';
import { summarize } from './stats.js';
import { Telemetry, WINDOW_MS, tierName } from './telemetry.js';

const SCHEMA = 'lonelysail-telemetry/1', LAST_KEY = 'lone-sail.telemetry-last';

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
  return {tier:tierName(), automatic:RenderResolution.automatic, level:RenderResolution.level, eco:RenderResolution.eco, safeMode:graphicsRecoveryMode,
    canvas:{width:canvas.width, height:canvas.height}, internal:{width:RT.w, height:RT.h}, devicePixelRatio:window.devicePixelRatio,
    pixelLimit:RT.pixelLimit < Infinity ? RT.pixelLimit : null,
    pipelinesCompiling:Telemetry.compiling(), switches:Telemetry.state.switches.slice()};
}

// What the quality controller and the panel are showing, plus the bounded data. now: performance.now().
function collect(now) {
  const s = Telemetry.state, sums = Telemetry.summaries(now), info = Telemetry.adapterInfo();
  const passes = s.passList.map(pass => ({label:pass.label, role:pass.role, gpuMs:round(pass.gpuMs), gpuAgeMs:pass.gpuAt ? Math.round(now - pass.gpuAt) : null,
    gpuSamples:pass.gpuSamples, draws:pass.lastDraws, triangles:pass.lastTriangles}));
  const roles = {main:{draws:0, triangles:0}, reflection:{draws:0, triangles:0}, shadow:{draws:0, triangles:0}};
  for (const pass of s.passList) { roles[pass.role].draws += pass.lastDraws; roles[pass.role].triangles += pass.lastTriangles; }
  return {
    schema:SCHEMA, generatedAt:new Date().toISOString(), uptimeMs:Math.round(now), windowSeconds:WINDOW_MS / 1000,
    build:build(),
    backend:{api:'webgpu', adapter:{vendor:info.vendor, architecture:info.architecture, device:info.device, description:info.description},
      timestampQuery:info.features.timestampQuery, maxTextureDimension2D:info.maxTextureDimension2D},
    graphics:graphics(),
    frame:{paused:s.paused || document.hidden, intervalMs:timing(sums.interval), presentMs:timing(sums.present),
      rafFps:fps(sums.interval.mean), presentFps:fps(sums.present.mean)},
    cpu:{callbackMs:timing(sums.callback), simulationMs:timing(sums.simulation), submitMs:timing(sums.submit)},
    gpu:{supported:info.features.timestampQuery, wholeFrameMs:info.features.timestampQuery ? timing(sums.gpu) : null,
      sampleAgeMs:s.gpuAt ? Math.round(now - s.gpuAt) : null, requests:s.gpuRequests, samples:s.gpuSamples,
      passes, passesAdditive:false},
    geometry:{drawsSubmitted:s.last.draws, trianglesSubmitted:s.last.triangles, passes:s.last.passes, byRole:roles},
    resources:{estimated:true, since:'diagnostic switched on', textures:{count:s.resources.textures, bytes:s.resources.textureBytes, unknownSize:s.resources.unknownTextures},
      buffers:{count:s.resources.buffers, bytes:s.resources.bufferBytes}, resident:null},
    streaming:{coast:coastWork(), modelsAwaitingUse:preparedModelCount(), failures:null, bytesTransferred:null},
    stability:{deviceLostEvents:s.deviceLost, safeMode:graphicsRecoveryMode},
    events:Telemetry.events(), eventsDropped:Math.max(0, s.eventsTotal - s.eventCount),
    previousSession:previous()
  };
}

// The cheap figures of the collapsed chip: two sorts, no pass list, no events.
function chip(now) {
  const s = Telemetry.state, since = now - WINDOW_MS, frames = summarize(s.interval, since), gpu = summarize(s.gpu, since);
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

export { chip, collect, forgetPrevious, previous, reportText, saveLast };
