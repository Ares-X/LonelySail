// The engine telemetry collector (#435). It exists only while the player has the diagnostic switch on: start() allocates
// the rings and hooks the submit counters in gpu.js, stop() drops both, so a session without the switch has no samples,
// no extra GPU queries and no per-frame work. The frame loop calls timeFrame() and frame(); everything else is read
// on demand by report.js.
import { adapter, device } from '../render/context.js';
import { canTimeFrames, observeGpu, timeNextFrame } from '../render/gpu.js';
import { RT, RenderResolution, renderProfiles, tierPipelines } from '../render/targets.js';
import { bootRoot } from '../startup/cover-state.js';
import { Ring, summarize } from './stats.js';
import { probeEnvironment } from './system.js';

const WINDOW_MS = 30000;
// 240 frames a second for the whole window; the GPU is sampled at ~5 Hz, so a few hundred cover it.
const FRAME_CAPACITY = 7200, EVENT_CAPACITY = 64;
const GPU_SAMPLE_INTERVAL_MS = 200, LARGE_TEXTURE_BYTES = 4 << 20;
// One trend point every TREND_MS for the last TREND_CAPACITY of them (five minutes): whether the GPU slows as the session goes on.
const TREND_MS = 10000, TREND_CAPACITY = 30, LONG_TASK_CAPACITY = 256;

const tierName = () => RT.profile === renderProfiles.high ? 'high' : RT.profile === renderProfiles.medium ? 'medium' : RT.profile === renderProfiles.low ? 'low' : null;
const SWITCH_CAPACITY = 16;
// A render configuration is a quality tier, multisampled or not, and an internal size. Its timings are kept apart from every other's,
// so a pass that exists only in one is never shown beside the numbers of another. The newest CONFIG_CAPACITY are kept.
const CONFIG_CAPACITY = 6, CONFIG_FRAMES = 1024, CONFIG_GPU = 256, PASS_SAMPLES = 64;
const roleOf = label => /reflection|倒影|sky probe/i.test(label) ? 'reflection' : /shadow|日影|树影/i.test(label) ? 'shadow' : 'main';

// What gpu.js tells us it submitted. Counts are submissions from our own draw paths, not rasterised work.
function createSink(state) {
  return {
    pass(label, descriptor, samples) {
      const key = label ?? '(未命名)';
      const config = configuration(state);
      if (state.gpuPending && !state.timedConfig) state.timedConfig = config;
      if (!config.graph.has(key)) config.graph.set(key, describePass(descriptor, samples));
      let pass = state.passes.get(key);
      if (!pass) {
        state.passes.set(key, pass = {label:key, role:roleOf(key), draws:0, triangles:0, lastDraws:0, lastTriangles:0});
        state.passList.push(pass);
      }
      state.current = pass;
      state.counts.passes++;
    },
    draw(count, instances, topology) {
      const triangles = (topology === 'triangle-strip' ? Math.max(0, count - 2) : Math.floor(count / 3)) * instances;
      state.counts.draws++;
      state.counts.triangles += triangles;
      state.current.draws++;
      state.current.triangles += triangles;
    },
    texture(label, size, format, bytes) {
      if (bytes >= LARGE_TEXTURE_BYTES) Telemetry.event('texture', `${label ?? '(未命名)'} ${size.join('×')} ${format} 估算 ${(bytes / 1048576).toFixed(1)} MiB`);
    }
  };
}

// What a pass attaches, as the frame graph of one configuration records it once per pass label.
function describePass({colorAttachments, depthStencilAttachment}, samples) {
  return {colour:colorAttachments.map(a => ({samples, loadOp:a.loadOp, storeOp:a.storeOp, resolve:!!a.resolveTarget})),
    depth:depthStencilAttachment ? {samples, loadOp:depthStencilAttachment.depthLoadOp, storeOp:depthStencilAttachment.depthStoreOp} : null};
}
function createConfiguration(tier, multisampled, width, height) {
  return {id:`${tier ?? 'N/A'} · ${multisampled ? '×4' : '×1'} · ${width}×${height}`, tier, multisampled, width, height, since:performance.now(),
    interval:new Ring(CONFIG_FRAMES), gpu:new Ring(CONFIG_GPU), gpuTotal:0, passes:new Map(), graph:new Map()};
}
// The configuration the targets are in now. No allocation unless it is one not seen before.
function configuration(s) {
  const tier = tierName(), multisampled = !!RT.ms, c = s.config;
  if (c && c.tier === tier && c.multisampled === multisampled && c.width === RT.w && c.height === RT.h) return c;
  let found = s.configs.find(k => k.tier === tier && k.multisampled === multisampled && k.width === RT.w && k.height === RT.h);
  if (!found) {
    if (s.configs.length >= CONFIG_CAPACITY) s.configs.shift();
    s.configs.push(found = createConfiguration(tier, multisampled, RT.w, RT.h));
  }
  return s.config = found;
}

function createState() {
  const state = {
    startedAt: performance.now(), generation: 0,
    interval: new Ring(FRAME_CAPACITY),   // ms between visible animation-frame callbacks
    present: new Ring(FRAME_CAPACITY),    // ms between frames actually drawn
    simulation: new Ring(FRAME_CAPACITY), // ms of simulation CPU
    submit: new Ring(FRAME_CAPACITY),     // ms the render() call took on the CPU (command recording and submit)
    callback: new Ring(FRAME_CAPACITY),   // ms the whole animation-frame callback took on the CPU
    switches: [],                          // the newest SWITCH_CAPACITY quality-tier or size changes
    configs: [], config: null, timedConfig: null,   // per-configuration timings (configuration())
    passes: new Map(), passList: [], current: null,
    counts: {draws:0, triangles:0, passes:0}, last: {draws:0, triangles:0, passes:0},
    lastFrameAt: 0, lastPresentAt: 0, paused: false,
    gpuPending: false, nextGpuAt: 0, gpuAt: 0, gpuRequests: 0, gpuSamples: 0,
    eventTimes: new Float64Array(EVENT_CAPACITY), eventKinds: new Array(EVENT_CAPACITY), eventTexts: new Array(EVENT_CAPACITY),
    eventHead: 0, eventCount: 0, eventsTotal: 0, deviceLost: 0,
    longTasks: new Ring(LONG_TASK_CAPACITY),   // main-thread tasks over 50 ms (Chromium only), ms
    trend: [], trendAt: 0,
    excluded: {start:0, end:0}, excluding: false,   // the latest diagnosis run, whose partial frames are not sampled
    level: -1, width: 0, height: 0, tier: null
  };
  state.sink = createSink(state);
  return state;
}

let watcher = null;
function watchPage() {
  const visibility = () => Telemetry.event('visibility', document.hidden ? '页面进入后台' : '页面回到前台');
  const failed = event => Telemetry.event('error', String(event.message ?? event.reason?.message ?? event.reason ?? '').slice(0, 200));
  const boot = new MutationObserver(() => Telemetry.event('boot', `boot=${bootRoot.dataset.boot}${bootRoot.hasAttribute('data-scene-presented') ? ' 首帧已呈现' : ''}`));
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('error', failed);
  window.addEventListener('unhandledrejection', failed);
  boot.observe(bootRoot, {attributeFilter:['data-boot', 'data-scene-presented']});
  // Main-thread stalls the frame figures cannot name: script, layout, garbage collection. Safari and Firefox have no long tasks.
  const tasks = PerformanceObserver.supportedEntryTypes.includes('longtask') ? new PerformanceObserver(list => {
    for (const entry of list.getEntries()) Telemetry.state.longTasks.push(entry.startTime, entry.duration);
  }) : null;
  tasks?.observe({type:'longtask'});
  return () => {
    tasks?.disconnect();
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('error', failed);
    window.removeEventListener('unhandledrejection', failed);
    boot.disconnect();
  };
}

const Telemetry = {
  enabled: false, state: null,
  get gpuSupported() { return canTimeFrames; },
  start() {
    if (this.enabled) return;
    const state = this.state = createState();
    configuration(state);
    this.enabled = true;
    observeGpu(state.sink);
    watcher = watchPage();
    this.event('start', `诊断开启，boot=${bootRoot.dataset.boot}${bootRoot.hasAttribute('data-scene-presented') ? ' 首帧已呈现' : ''}`);
    probeEnvironment();
  },
  stop() {
    if (!this.enabled) return;
    observeGpu(null);
    watcher();
    // A GPU read-back still in flight finds a different state and is dropped.
    this.enabled = false;
    this.state = null;
  },
  // A low-frequency event: kind is a short tag, text a sentence. The ring keeps the newest EVENT_CAPACITY.
  event(kind, text) {
    const s = this.state;
    s.eventTimes[s.eventHead] = performance.now();
    s.eventKinds[s.eventHead] = kind;
    s.eventTexts[s.eventHead] = text;
    s.eventHead = (s.eventHead + 1) % EVENT_CAPACITY;
    s.eventCount = Math.min(EVENT_CAPACITY, s.eventCount + 1);
    s.eventsTotal++;
  },
  deviceLost() {
    this.state.deviceLost++;
    this.event('device-lost', '显卡设备丢失，页面将以低显存模式重载一次');
  },
  events() {
    const s = this.state, out = [];
    for (let i = 0; i < s.eventCount; i++) {
      const at = (s.eventHead - s.eventCount + i + EVENT_CAPACITY) % EVENT_CAPACITY;
      out.push({t:Math.round(s.eventTimes[at]), kind:s.eventKinds[at], text:s.eventTexts[at]});
    }
    return out;
  },
  // Called once per animation frame, before render(), by the loop. Whole-frame GPU time and every pass's time come
  // from one timestamp-query read-back; the quality controller's request for the same frame is shared (gpu.js), and
  // a read-back still in flight means this frame is not timed. Nothing here waits for the GPU.
  timeFrame(now) {
    const s = this.state;
    if (!canTimeFrames || s.gpuPending || now < s.nextGpuAt || RenderResolution.held) return;
    s.gpuPending = true;
    s.nextGpuAt = now + GPU_SAMPLE_INTERVAL_MS;
    s.gpuRequests++;
    timeNextFrame().then(frame => {
      if (this.state !== s) return;
      s.gpuPending = false;
      this.recordGpu(s, frame);
    }, () => { s.gpuPending = false; s.timedConfig = null; });   // the device was lost, or the read-back failed: no sample
  },
  recordGpu(s, {seconds, passes}) {
    const at = performance.now(), config = s.timedConfig ?? s.config;
    s.timedConfig = null;
    s.gpuAt = at;
    s.gpuSamples++;
    // A request made just before a diagnosis run started may time one of its partial frames.
    if (RenderResolution.held || s.excluding) return;
    // Zero or negative: the timestamps were not usable (disjoint). Drop it rather than show it.
    if (!(seconds > 0)) return;
    config.gpu.push(at, seconds * 1000);
    config.gpuTotal++;
    for (const {label, seconds: passSeconds} of passes) {
      if (!(passSeconds >= 0)) continue;
      let pass = config.passes.get(label);
      if (!pass) config.passes.set(label, pass = {label, role:roleOf(label), ring:new Ring(PASS_SAMPLES), total:0, last:0, at:0});
      pass.ring.push(at, passSeconds * 1000);
      pass.total++; pass.last = passSeconds * 1000; pass.at = at;
    }
  },
  // Called once per animation frame after the draw decision. elapsed is seconds since the previous callback (0 while
  // paused or on the first), simulationMs the CPU the simulation took, submitMs the CPU of render(), drew whether a
  // frame was submitted (false on an eco-mode skipped frame).
  frame(now, elapsed, simulationMs, submitMs, callbackMs, drew, paused) {
    const s = this.state;
    s.lastFrameAt = now;
    s.paused = paused;
    // A diagnosis run draws frames with parts switched off and at half size: they describe no real frame, so none is sampled,
    // and the 30-second window reaches back past the run (windowStart).
    if (RenderResolution.held) {
      if (!s.excluding) { s.excluding = true; s.excluded = {start:now, end:now}; }
      s.excluded.end = now;
      s.lastPresentAt = 0;
      for (let i = 0; i < s.passList.length; i++) s.passList[i].draws = s.passList[i].triangles = 0;
      s.counts.draws = s.counts.triangles = s.counts.passes = 0;
      return;
    }
    if (s.excluding) { s.excluding = false; s.trendAt = now; }
    if (elapsed > 0) {
      s.interval.push(now, elapsed * 1000);
      configuration(s).interval.push(now, elapsed * 1000);
      s.simulation.push(now, simulationMs);
      s.callback.push(now, callbackMs);
    } else s.lastPresentAt = 0;
    if (drew) {
      if (s.lastPresentAt) s.present.push(now, now - s.lastPresentAt);
      s.lastPresentAt = now;
      s.submit.push(now, submitMs);
      Object.assign(s.last, s.counts);
      for (let i = 0; i < s.passList.length; i++) { s.passList[i].lastDraws = s.passList[i].draws; s.passList[i].lastTriangles = s.passList[i].triangles; }
    }
    for (let i = 0; i < s.passList.length; i++) s.passList[i].draws = s.passList[i].triangles = 0;
    s.counts.draws = s.counts.triangles = s.counts.passes = 0;
    const tier = tierName();
    // Recorded when the targets are reallocated or the tier changes, not when the controller first asks: a switch
    // waits for its pipelines to compile, and the size it lands on is what the player sees.
    // The diagnosis run's own half-size buffers are not a quality switch: it logs its start and end as events instead.
    if (!RenderResolution.held && (s.width !== RT.w || s.height !== RT.h || s.tier !== tier)) {
      if (s.level !== -1) {
        const change = {t:Math.round(now), fromLevel:s.level, toLevel:RenderResolution.level, fromTier:s.tier, toTier:tier,
          from:`${s.width}×${s.height}`, to:`${RT.w}×${RT.h}`};
        if (s.switches.push(change) > SWITCH_CAPACITY) s.switches.shift();
        this.event('quality', `画质 ${s.tier ?? 'N/A'} L${s.level}→${tier ?? 'N/A'} L${RenderResolution.level}，内部尺寸 ${change.from}→${change.to}`);
      }
      s.level = RenderResolution.level; s.width = RT.w; s.height = RT.h; s.tier = tier;
    }
    if (now - s.trendAt >= TREND_MS) this.trendPoint(s, now);
  },
  // The last TREND_MS summarised: GPU and frame-interval medians, the level and the size, so a GPU that slows with heat or
  // power shows against an unchanged configuration.
  trendPoint(s, now) {
    const since = now - TREND_MS, gpu = summarize(s.config.gpu, since), frames = summarize(s.interval, since);
    if (s.trendAt && frames.count) {
      s.trend.push({t:Math.round(now), gpuP50:gpu.p50 === null ? null : Math.round(gpu.p50 * 100) / 100, intervalP50:Math.round(frames.p50 * 100) / 100,
        level:RenderResolution.level, configuration:s.config.id});
      if (s.trend.length > TREND_CAPACITY) s.trend.shift();
    }
    s.trendAt = now;
  },
  // The start of the last WINDOW_MS of sampled time: moved back by whatever part of it a diagnosis run took.
  windowStart(now) {
    const start = now - WINDOW_MS, {start:from, end:to} = this.state.excluded;
    return to > start ? start - (to - Math.max(from, start)) : start;
  },
  // Pipeline compilations a tier switch has started and not finished (targets.js tierPipelines).
  compiling() { return tierPipelines.done.size - tierPipelines.ready.size; },
  // Summaries of the last 30 seconds. Sorts the rings, so call it at HUD or export rate, not per frame.
  summaries(now) {
    const s = this.state, since = this.windowStart(now);
    return {interval:summarize(s.interval, since), present:summarize(s.present, since), simulation:summarize(s.simulation, since),
      submit:summarize(s.submit, since), callback:summarize(s.callback, since), gpu:summarize(s.config.gpu, since)};
  },
  adapterInfo() {
    const {vendor, architecture, device: model, description} = adapter.info;
    return {vendor, architecture, device:model, description, features:{timestampQuery:canTimeFrames},
      maxTextureDimension2D:device.limits.maxTextureDimension2D};
  }
};

export { Telemetry, WINDOW_MS, tierName };
