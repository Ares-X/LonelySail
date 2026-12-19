import { diagnosticWord } from '../i18n/diagnostic-words.js';
import { englishSceneLabel } from '../i18n/scene-labels.js';

// Why a frame is slow, in words, from the figures of one telemetry report (#435). A pure function of the report object: no
// DOM, no GPU, so tools/telemetry-diagnosis.test.mjs feeds it saved reports. Every sentence names the figures it rests on; a
// judgement that needs a figure the report lacks says what is missing instead of guessing.
const TARGET_MS = 1000 / 60;
const fmt = value => value === null || value === undefined ? 'N/A' : value >= 10 ? value.toFixed(1) : value.toFixed(2);
const pct = value => `${Math.round(value * 100)}%`;
const mp = pixels => (pixels / 1e6).toFixed(2);
const mpReport = pixels => diagnosticWord('megapixels',{n:mp(pixels)});
const scenePartName = id => diagnosticWord(id,undefined,'en');
const adapterName = a => [a.vendor, a.architecture].filter(Boolean).join(' ');

function kindOf(pixelShare, en) {
  if (pixelShare === null) return '';
  if (pixelShare >= .65) return en ? 'mostly pixel shading and fill; lowering resolution helps' : diagnosticWord('pixelHeavy');
  if (pixelShare <= .35) return en ? 'mostly fixed work; lowering resolution helps little' : diagnosticWord('fixedHeavy');
  return en ? 'a mix of fixed and per-pixel work' : diagnosticWord('mixed');
}

// What the frame waits on. gpu: GPU time over the frame budget; cpu: the frame callback takes most of the interval;
// pacing: the GPU fits but frames are presented at a fraction of the callback rate; none: at the refresh rate.
function bottleneck(r, en) {
  const interval = r.frame.intervalMs, callback = r.cpu.callbackMs, gpu = r.gpu.wholeFrameMs;
  if (r.frame.paused || interval.count < 60) {
    return {kind:'unknown', text:en
      ? `Not enough samples (${interval.count} frames${r.frame.paused ? '; game paused or in background' : ''}). Sail for 30 seconds, then check again.`
      : diagnosticWord('fewSamples',{n:interval.count,paused:r.frame.paused ? diagnosticWord('paused') : ''})};
  }
  const fps = r.frame.presentFps ?? r.frame.rafFps;
  if (gpu && gpu.p50 > TARGET_MS * .9) {
    return {kind:'gpu', text:en
      ? `GPU bottleneck: median GPU time ${fmt(gpu.p50)} ms (p95 ${fmt(gpu.p95)} ms), ${gpu.p50 > TARGET_MS ? 'above' : 'near'} the ${fmt(TARGET_MS)} ms budget for 60 FPS. CPU callbacks take ${fmt(callback.p50)} ms. Presented: ${fmt(fps)} FPS.`
      : diagnosticWord('gpuBound',{gpu:fmt(gpu.p50),peak:fmt(gpu.p95),status:gpu.p50 > TARGET_MS ? diagnosticWord('aboveBudget') : diagnosticWord('nearBudget'),budget:fmt(TARGET_MS),cpu:fmt(callback.p50),fps:fmt(fps)})};
  }
  if (callback.p50 > interval.p50 * .6 && callback.p50 > 8) {
    return {kind:'cpu', text:en
      ? `CPU bottleneck: median callback ${fmt(callback.p50)} ms (${fmt(r.cpu.simulationMs.p50)} ms simulation, ${fmt(r.cpu.submitMs.p50)} ms draw submission) accounts for most of the ${fmt(interval.p50)} ms frame interval${gpu ? `; GPU time is ${fmt(gpu.p50)} ms` : ''}.`
      : diagnosticWord('cpuBound',{cpu:fmt(callback.p50),simulation:fmt(r.cpu.simulationMs.p50),submission:fmt(r.cpu.submitMs.p50),interval:fmt(interval.p50),gpu:gpu ? diagnosticWord('gpuSpent',{time:fmt(gpu.p50)}) : ''})};
  }
  if (!gpu && interval.p50 > TARGET_MS * 1.1 && callback.p50 < interval.p50 * .5) {
    return {kind:'gpu', text:en
      ? `Likely GPU bottleneck: no GPU timing is available. Frames are ${fmt(interval.p50)} ms apart while CPU callbacks take only ${fmt(callback.p50)} ms.`
      : diagnosticWord('probablyGpu',{interval:fmt(interval.p50),cpu:fmt(callback.p50)})};
  }
  if (r.frame.presentFps && r.frame.rafFps && r.frame.presentFps < r.frame.rafFps * .75 && !r.graphics.eco) {
    return {kind:'pacing', text:en
      ? `Frame pacing: ${fmt(r.frame.rafFps)} callbacks/s, but only ${fmt(r.frame.presentFps)} FPS presented${gpu ? `; GPU time of ${fmt(gpu.p50)} ms leaves room for more` : ''}.`
      : diagnosticWord('pacing',{callbacks:fmt(r.frame.rafFps),fps:fmt(r.frame.presentFps),gpu:gpu ? diagnosticWord('gpuHeadroom',{time:fmt(gpu.p50)}) : ''})};
  }
  return {kind:'none', text:en
    ? `No clear bottleneck: ${fmt(fps)} FPS, median frame interval ${fmt(interval.p50)} ms${gpu ? `, GPU time ${fmt(gpu.p50)} ms` : ''}.`
    : diagnosticWord('noBottleneck',{fps:fmt(fps),interval:fmt(interval.p50),gpu:gpu ? `，GPU ${fmt(gpu.p50)} ms` : ''})};
}

// Where the GPU frame goes, by pass, from the configuration drawing now.
function passFindings(r, out, en) {
  const config = r.configurations.find(c => c.current), whole = r.gpu.wholeFrameMs?.p50;
  if (!config || !whole) return;
  const passes = config.passes.filter(p => p.p50 !== null);
  const scene = passes.filter(p => p.label === 'scene' || p.label === 'scene late').reduce((sum, p) => sum + p.p50, 0);
  const others = passes.filter(p => p.label !== 'scene' && p.label !== 'scene late' && p.p50 >= Math.max(.5, whole * .1)).sort((a, b) => b.p50 - a.p50);
  const main = r.geometry.byRole.main, apple = r.system.os === 'macOS' || r.backend.adapter.vendor === 'apple';
  const heavy = others.slice(0, 3).map(p => `${en?englishSceneLabel(p.label):p.label} ${fmt(p.p50)} ms`);
  const share = pct(Math.min(1, scene / whole)), triangles = (main.triangles / 1e6).toFixed(2);
  out.push(en
    ? {topic:'GPU passes', text:`Main scene: ${fmt(scene)} ms, about ${share} of the frame (${main.draws} draws and ${triangles} million triangles per frame).` +
      (heavy.length ? ` Other costly passes: ${heavy.join(', ')}.` : ' No other pass took much time.') +
      (apple ? ' Pass timestamps overlap on Apple GPUs; rely on the whole-frame time.' : '')}
    : {topic:diagnosticWord('passesTopic'), text:diagnosticWord('sceneShare',{time:fmt(scene),share:share,draws:main.draws,triangles:triangles}) +
      (heavy.length ? diagnosticWord('otherHeavy',{passes:heavy.join('、')}) : diagnosticWord('otherLight')) +
      (apple ? diagnosticWord('appleOverlap') : '')});
}

// The diagnosis run: fixed and per-pixel cost of the frame, what resolution would reach 60 frames, and the heaviest parts.
function breakdownFindings(r, out, missing, en) {
  const b = r.breakdown;
  if (!b) {
    missing.push(en ? 'Run Full diagnosis (about 50 seconds) to see what each part of the scene costs and what scales with resolution.'
      : diagnosticWord('needBreakdown'));
    return;
  }
  const f = b.frame, pixels = b.full.pixels, topic = en ? 'Scene components' : diagnosticWord('sceneTopic');
  if (f.fixedMs !== null) {
    let text = en
      ? `Measured at ${mp(pixels)} and ${mp(b.half.pixels)} MP: ${fmt(b.full.frameMs)} ms per frame, about ${fmt(f.fixedMs)} ms fixed and ${fmt(f.perMegapixelMs)} ms per MP (${pct(f.pixelShare ?? 0)} of frame time scales with pixels).`
      : diagnosticWord('resolutionCosts',{full:mpReport(pixels),half:mpReport(b.half.pixels),time:fmt(b.full.frameMs),fixed:fmt(f.fixedMs),perMp:fmt(f.perMegapixelMs),share:pct(f.pixelShare ?? 0)});
    if (f.fixedMs >= TARGET_MS * .95) text += en
      ? ` Fixed work alone is at or near the ${fmt(TARGET_MS)} ms budget. Lowering resolution won’t reach 60 FPS; reduce vertices, triangles or draw calls.`
      : diagnosticWord('fixedOverBudget',{budget:fmt(TARGET_MS)});
    else if (f.perMegapixelMs > .5) {
      const reach = (TARGET_MS * .93 - f.fixedMs) / f.perMegapixelMs * 1e6;
      if (reach >= pixels) text += en
        ? ` Estimated 60 FPS up to ${mp(reach)} MP; the current resolution has headroom.`
        : diagnosticWord('resolutionRoom',{reach:mpReport(reach)});
      else text += en
        ? ` Estimated 60 FPS at about ${mp(reach)} MP (now ${mp(pixels)} MP; around ${pct(Math.sqrt(reach / pixels))} of the current width and height).`
        : diagnosticWord('resolutionTarget',{reach:mpReport(reach),current:mpReport(pixels),ratio:pct(Math.sqrt(reach / pixels))});
    } else text += en ? ' Frame time changes little with resolution.' : diagnosticWord('resolutionSteady');
    out.push({topic:en ? 'Resolution' : diagnosticWord('resolutionTopic'), text});
  }
  const heavy = b.parts.filter(p => p.savedMs !== null && p.savedMs >= Math.max(.5, (b.full.frameMs ?? 0) * .05));
  if (heavy.length) {
    const parts = heavy.slice(0, 3);
    out.push({topic, text:en
      ? parts.map(p => `${scenePartName(p.id)}: ${fmt(p.savedMs)} ms (${pct(p.share ?? 0)}${p.fixedMs !== null ? `; ${fmt(p.fixedMs)} ms fixed, ${fmt(p.perMegapixelMs)} ms per MP, ${kindOf(p.pixelShare, en)}` : ''})`).join('; ') + '.'
      : parts.map(p => `${p.label} ${fmt(p.savedMs)} ms（${pct(p.share ?? 0)}${p.fixedMs !== null ? diagnosticWord('componentCost',{fixed:fmt(p.fixedMs),perMp:fmt(p.perMegapixelMs),kind:kindOf(p.pixelShare, en)}) : ''}）`).join('；') + '。'});
  } else out.push({topic, text:en ? `Removing any one part saved less than 0.5 ms (frame: ${fmt(b.full.frameMs)} ms). Cost is spread out or within measurement noise.`
    : diagnosticWord('componentSmall',{time:fmt(b.full.frameMs)})});
  if (b.method !== 'gpu timestamps') out.push({topic, text:en ? 'No GPU timing. These figures use frame intervals, which are limited by the display’s refresh rate.'
    : diagnosticWord('noTimingRefresh')});
}

// What around the GPU slows it or limits the controller.
function environmentFindings(r, out, en) {
  const g = r.graphics, e = r.environment, s = r.stability, topic = en ? 'Environment' : diagnosticWord('environmentTopic');
  if (g.safeMode) out.push({topic, text:en
    ? `Safe mode (${s.safeModeCause === 'device lost' ? 'this tab lost the GPU device' : s.safeModeCause === 'address' ? 'graphics=safe in the address' : 'saved for this tab'}). The scene is limited to ${g.pixelLimit} pixels with no multisampling. To leave, restore your usual graphics quality in Settings.`
    : diagnosticWord('safeMode',{cause:s.safeModeCause === 'device lost' ? diagnosticWord('lostInThisTab') : s.safeModeCause === 'address' ? diagnosticWord('safeFromAddress') : diagnosticWord('safeFromSession'),pixels:g.pixelLimit})});
  if (g.automatic && g.level <= 4 && r.gpu.wholeFrameMs?.p50 > TARGET_MS) out.push({topic, text:en
    ? `Automatic quality is already at its lowest level (${g.level}, ${g.tier}), but the GPU is still over budget.`
    : diagnosticWord('qualityFloor',{level:g.level,tier:g.tier})});
  if (g.eco) out.push({topic, text:en ? 'Eco mode targets 30 FPS.' : diagnosticWord('ecoThirty')});
  if (e.battery && !e.battery.charging) out.push({topic, text:en
    ? `Running on battery (${pct(e.battery.level)}). Windows and macOS may slow the GPU on battery; plug in and compare.`
    : diagnosticWord('onBattery',{level:pct(e.battery.level)})});
  if (e.integratedGpu) out.push({topic, text:en ? `Using integrated graphics (${adapterName(r.backend.adapter)}).`
    : diagnosticWord('integrated',{adapter:adapterName(r.backend.adapter)})});
  if (e.secondAdapter) out.push({topic, text:en
    ? `The browser picks ${adapterName(e.secondAdapter)} in low-power mode. This session uses ${adapterName(r.backend.adapter)}.`
    : diagnosticWord('anotherAdapter',{secondary:adapterName(e.secondAdapter),adapter:adapterName(r.backend.adapter)})});
  if (r.backend.capabilities.fallbackAdapter) out.push({topic, text:en
    ? 'The browser is using software graphics, usually because hardware acceleration is off or the driver is blocked.'
    : diagnosticWord('softwareGraphics')});
  if (!e.window.fillsScreen && !e.window.fullscreen) out.push({topic, text:en ? `The ${e.window.width}×${e.window.height} window doesn’t fill the screen.`
    : diagnosticWord('smallWindow',{width:e.window.width,height:e.window.height})});
}

// Stalls, compiles, streaming and slowing over time.
function stabilityFindings(r, out, en) {
  const interval = r.frame.intervalMs, tasks = r.cpu.longTasks;
  if (interval.over100 > 0 || tasks?.count) {
    const compiling = r.graphics.pipelinesCompiling, coast = r.streaming.coast;
    const streaming = coast.tiles + coast.scenery + coast.groves + coast.shoreJobs;
    out.push(en ? {topic:'Stalls', text:`Frames in the last 30 s: ${interval.over100} over 100 ms; ${interval.over40} over 40 ms.` +
      (tasks ? ` Main-thread long tasks: ${tasks.count}, ${fmt(tasks.totalMs)} ms total; longest ${fmt(tasks.maxMs)} ms.` : ' This browser doesn’t report long tasks.') +
      (compiling ? ` Pipelines still compiling: ${compiling}.` : '') + (streaming ? ' Coast assets are still loading.' : '')}
      : {topic:diagnosticWord('stallsTopic'), text:diagnosticWord('slowFrames',{long:interval.over100,short:interval.over40}) +
        (tasks ? diagnosticWord('longTasks',{count:tasks.count,total:fmt(tasks.totalMs),max:fmt(tasks.maxMs)}) : diagnosticWord('noLongTasks')) +
        (compiling ? diagnosticWord('stillCompiling',{count:compiling}) : '') + (streaming ? diagnosticWord('coastLoading') : '') + '。'});
  }
  const trend = (r.trend ?? []).filter(p => p.gpuP50 !== null && p.configuration === r.graphics.configuration);
  if (trend.length >= 3) {
    const first = trend[0].gpuP50, last = trend[trend.length - 1].gpuP50, span = Math.round((trend[trend.length - 1].t - trend[0].t) / 1000);
    if (last > first * 1.25 && last - first > 2) out.push(en
      ? {topic:'Trend', text:`GPU time rose from ${fmt(first)} to ${fmt(last)} ms in ${span} s at the same settings. Heat or power limits may be slowing it down.`}
      : {topic:diagnosticWord('trendTopic'), text:diagnosticWord('slowing',{first:fmt(first),last:fmt(last),span:span})});
  }
}

// Exports still use the original report text. Only the open diagnostics panel asks for English.
function diagnose(r, language = 'zh') {
  const en = language === 'en', out = [], missing = [], main = bottleneck(r, en);
  if (main.kind === 'gpu' || main.kind === 'pacing') passFindings(r, out, en);
  if (main.kind !== 'unknown') breakdownFindings(r, out, missing, en);
  environmentFindings(r, out, en);
  stabilityFindings(r, out, en);
  if (!r.gpu.supported) missing.push(en ? 'No GPU timestamps: GPU time can only be inferred from frame intervals.'
    : diagnosticWord('needGpuTimestamps'));
  return {bottleneck:main.kind, summary:main.text, findings:out, missing};
}

export { diagnose, scenePartName };
