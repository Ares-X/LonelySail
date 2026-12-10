// The per-part breakdown of the scene pass (#435). A pass timestamp cannot see inside the scene pass, where the sea, the land and
// boats, the sky, the rigging and the rain and spray are all drawn, so on the player's request this turns each part off in turn
// and times whole frames without it. A part's cost is the frame time it saves: parts share depth and overdraw, so the shares
// need not add up to the scene pass. The canvas is covered while partial frames are drawn, and the resolution level is held
// so the controller does not answer the cheaper frames.
import { canTimeFrames, timeNextFrame } from '../render/gpu.js';
import { sceneParts } from '../render/frame.js';
import { RT, RenderResolution } from '../render/targets.js';
import { tierName } from './telemetry.js';

const PARTS = [['ocean', '海面'], ['land', '陆地、船与港口'], ['sky', '天空、闪电与雾幕'], ['rigging', '索具'], ['effects', '雨、浪花、灯光与漂浮物']];
const ROUNDS = 3, SAMPLES = 8;
let result = null, running = false;

const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
const median = values => { const sorted = values.slice().sort((a, b) => a - b); return sorted.length ? sorted[sorted.length >> 1] : null; };
const round = value => value === null ? null : Math.round(value * 100) / 100;

// Whole-frame and scene-pass GPU milliseconds of SAMPLES frames drawn as the switches stand; without timestamps, frame intervals.
async function sample(into) {
  await nextFrame(); await nextFrame();
  if (canTimeFrames) {
    await timeNextFrame();   // may have been requested before the switch: dropped
    for (let i = 0; i < SAMPLES; i++) {
      const {seconds, passes} = await timeNextFrame();
      if (!(seconds > 0)) continue;
      into.frame.push(seconds * 1000);
      const scene = passes.filter(pass => pass.label === 'scene' || pass.label === 'scene late').reduce((sum, pass) => sum + pass.seconds, 0);
      into.scene.push(scene * 1000);
    }
  } else {
    let last = await nextFrame();
    for (let i = 0; i < SAMPLES; i++) { const now = await nextFrame(); into.frame.push(now - last); last = now; }
  }
}

// onProgress(done, total). Resolves with the result, which the report also carries from then on.
async function measureBreakdown(onProgress) {
  if (running) return result;
  running = true;
  const cover = document.createElement('div');
  cover.className = 'breakdown-cover';
  cover.textContent = '正在逐项测量画面各部分的耗时，画面暂时遮住……';
  document.body.append(cover);
  RenderResolution.held = true;
  const states = [null, ...PARTS.map(([id]) => id)], runs = new Map(states.map(id => [id, {frame:[], scene:[]}]));
  const config = `${tierName() ?? 'N/A'} · ${RT.ms ? '×4' : '×1'} · ${RT.w}×${RT.h}`;
  try {
    let done = 0;
    for (let round = 0; round < ROUNDS; round++) {
      for (const id of states) {
        if (id) sceneParts[id] = false;
        await sample(runs.get(id));
        if (id) sceneParts[id] = true;
        onProgress?.(++done, ROUNDS * states.length);
      }
    }
  } finally {
    for (const [id] of PARTS) sceneParts[id] = true;
    RenderResolution.held = false;
    cover.remove();
    running = false;
  }
  const whole = runs.get(null), base = median(whole.frame), baseScene = canTimeFrames ? median(whole.scene) : null;
  result = {measuredAt:new Date().toISOString(), method:canTimeFrames ? 'gpu timestamps' : 'frame interval', configuration:config,
    samplesPerPart:ROUNDS * SAMPLES, frameMs:round(base), scenePassMs:round(baseScene),
    parts:PARTS.map(([id, label]) => {
      const without = median(runs.get(id).frame);
      return {id, label, savedMs:round(base - without), share:base ? round((base - without) / base) : null};
    }).sort((a, b) => b.savedMs - a.savedMs)};
  return result;
}

const lastBreakdown = () => result;

export { lastBreakdown, measureBreakdown };
