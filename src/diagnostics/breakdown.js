// The full diagnosis run of the performance panel (#435). A pass timestamp cannot see inside the scene pass, where the sea, the
// land and boats, the sky, the rigging and the rain and spray are all drawn, so on the player's request this turns each part
// off in turn and times whole frames without it, at the current scene-buffer size and again at half its pixels. A part's cost
// is the frame time it saves; the two sizes split every cost into a fixed share (vertices, draws, per-frame work) and a share
// that follows the pixel count. Parts share depth and overdraw, so their savings need not add up to the scene pass. The canvas
// is covered while partial frames are drawn, and the resolution level is held so the controller does not answer them.
import { canTimeFrames, timeNextFrame } from '../render/gpu.js';
import { sceneParts } from '../render/frame.js';
import { RT, RenderResolution } from '../render/targets.js';
import { probeEnvironment } from './system.js';
import { Telemetry, tierName } from './telemetry.js';
import { diagnosticWord } from '../i18n/diagnostic-words.js';

const PARTS = ['ocean','land','sky','rigging','effects','mist'];
const SIZES = [['full', 1], ['half', Math.SQRT1_2]];
const ROUNDS = 3, SAMPLES = 8;
let result = null, running = false;

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const median = values => { const sorted = values.slice().sort((a, b) => a - b); return sorted.length ? sorted[sorted.length >> 1] : null; };
const round = value => value === null || !Number.isFinite(value) ? null : Math.round(value * 100) / 100;

// SAMPLES frames drawn as the switches stand: whole-frame milliseconds, and each pass's (summed when a label repeats).
// Without timestamps, frame intervals.
async function sample(into) {
  await nextFrame(); await nextFrame();
  if (canTimeFrames) {
    await timeNextFrame();   // may have been requested before the switch: dropped
    for (let i = 0; i < SAMPLES; i++) {
      const {seconds, passes} = await timeNextFrame();
      if (!(seconds > 0)) continue;
      into.frame.push(seconds * 1000);
      const sums = new Map();
      for (const pass of passes) if (pass.seconds >= 0) sums.set(pass.label, (sums.get(pass.label) ?? 0) + pass.seconds * 1000);
      for (const [label, ms] of sums) (into.passes[label] ??= []).push(ms);
    }
  } else {
    let last = await nextFrame();
    for (let i = 0; i < SAMPLES; i++) { const now = await nextFrame(); into.frame.push(now - last); last = now; }
  }
}

// Waits until the scene buffers have been reallocated at the requested scale and frames are drawing again.
async function settleSize(scale) {
  RenderResolution.measureScale = scale;
  for (let i = 0; i < 120; i++) {
    await nextFrame();
    if (!RT.confirming && RT.w) break;
  }
  for (let i = 0; i < 4; i++) await nextFrame();
}

const sceneMs = passes => ['scene', 'scene late'].reduce((sum, label) => sum + (median(passes[label] ?? []) ?? 0), 0);

// onProgress(done, total). Resolves with the result, which the report carries from then on.
async function measureBreakdown(onProgress) {
  if (running) return result;
  running = true;
  const cover = document.createElement('div');
  cover.className = 'breakdown-cover';
  cover.lang = 'en';
  cover.textContent = 'Running full diagnosis. The view is covered while the game measures each component at two resolutions. This takes about 50 seconds.';
  document.body.append(cover);
  RenderResolution.held = true;
  Telemetry.event('diagnosis', diagnosticWord('diagnosisStart',{width:RT.w,height:RT.h}));
  const states = [null, ...PARTS];
  const runs = Object.fromEntries(SIZES.map(([size]) => [size, new Map(states.map(id => [id, {frame:[], passes:{}}]))]));
  const pixels = {}, sizes = {};
  const environment = probeEnvironment();
  try {
    let done = 0;
    for (const [size, scale] of SIZES) {
      await settleSize(scale);
      sizes[size] = [RT.w, RT.h]; pixels[size] = RT.w * RT.h;
      for (let round = 0; round < ROUNDS; round++) {
        for (const id of states) {
          if (id) sceneParts[id] = false;
          await sample(runs[size].get(id));
          if (id) sceneParts[id] = true;
          onProgress?.(++done, SIZES.length * ROUNDS * states.length);
        }
      }
    }
  } finally {
    for (const id of PARTS) sceneParts[id] = true;
    RenderResolution.measureScale = 1;
    RenderResolution.held = false;
    cover.remove();
    running = false;
  }
  await environment;
  Telemetry.event('diagnosis', diagnosticWord('diagnosisEnd'));
  // Cost = fixed + perMegapixel × megapixels, from the two sizes.
  const megapixels = {full:pixels.full / 1e6, half:pixels.half / 1e6}, span = megapixels.full - megapixels.half;
  const split = (full, half) => {
    if (full === null || half === null || !(span > 0)) return {fixedMs:null, perMegapixelMs:null, pixelShare:null};
    // Timestamp noise can make the line cross zero; a cost is never negative, so it is split within [0, full].
    const perMegapixel = Math.max(0, Math.min(full / megapixels.full, (full - half) / span)), fixed = full - perMegapixel * megapixels.full;
    return {fixedMs:round(fixed), perMegapixelMs:round(perMegapixel), pixelShare:full > 0 ? round(Math.min(1, Math.max(0, perMegapixel * megapixels.full / full))) : null};
  };
  const whole = size => runs[size].get(null);
  const figures = size => {
    const all = whole(size);
    return {width:sizes[size][0], height:sizes[size][1], pixels:pixels[size], frameMs:round(median(all.frame)),
      scenePassMs:canTimeFrames ? round(sceneMs(all.passes)) : null,
      passes:Object.fromEntries(Object.entries(all.passes).map(([label, values]) => [label, round(median(values))]).sort((a, b) => b[1] - a[1]))};
  };
  const full = figures('full'), half = figures('half');
  result = {measuredAt:new Date().toISOString(), method:canTimeFrames ? 'gpu timestamps' : 'frame interval',
    configuration:`${tierName() ?? 'N/A'} · ${RT.ms ? '×4' : '×1'}`, samplesPerState:ROUNDS * SAMPLES, full, half,
    frame:split(full.frameMs, half.frameMs), scenePass:split(full.scenePassMs, half.scenePassMs),
    parts:PARTS.map(id => {
      const saved = size => { const base = median(whole(size).frame), without = median(runs[size].get(id).frame); return base === null || without === null ? null : base - without; };
      const savedFull = saved('full'), savedHalf = saved('half');
      return {id, label:diagnosticWord(id), savedMs:round(savedFull), savedHalfMs:round(savedHalf), share:full.frameMs ? round(savedFull / full.frameMs) : null, ...split(savedFull, savedHalf)};
    }).sort((a, b) => b.savedMs - a.savedMs)};
  return result;
}

const lastBreakdown = () => result;

export { lastBreakdown, measureBreakdown };
