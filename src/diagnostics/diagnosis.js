// Why a frame is slow, in words, from the figures of one telemetry report (#435). A pure function of the report object: no
// DOM, no GPU, so tools/telemetry-diagnosis.test.mjs feeds it saved reports. Every sentence names the figures it rests on; a
// judgement that needs a figure the report lacks says what is missing instead of guessing.
const TARGET_MS = 1000 / 60;
const fmt = value => value === null || value === undefined ? 'N/A' : value >= 10 ? value.toFixed(1) : value.toFixed(2);
const pct = value => `${Math.round(value * 100)}%`;
const mp = pixels => (pixels / 1e6).toFixed(2);
const mpReport = pixels => `${mp(pixels)} 百万像素`;
const partNames = {ocean:'Ocean', land:'Land, boats and ports', sky:'Sky, lightning and haze', rigging:'Rigging',
  effects:'Rain, spray, lights and flotsam', mist:'Sea mist and campfires'};
const scenePartName = id => partNames[id];
const adapterName = a => [a.vendor, a.architecture].filter(Boolean).join(' ');

function kindOf(pixelShare, en) {
  if (pixelShare === null) return '';
  if (pixelShare >= .65) return en ? 'mostly pixel shading and fill; lowering resolution helps' : '主要随像素数增长（像素着色与填充），降分辨率有效';
  if (pixelShare <= .35) return en ? 'mostly fixed work; lowering resolution helps little' : '主要是固定开销（顶点、三角形与绘制次数），降分辨率几乎不减少';
  return en ? 'a mix of fixed and per-pixel work' : '固定开销与像素开销各占一部分';
}

// What the frame waits on. gpu: GPU time over the frame budget; cpu: the frame callback takes most of the interval;
// pacing: the GPU fits but frames are presented at a fraction of the callback rate; none: at the refresh rate.
function bottleneck(r, en) {
  const interval = r.frame.intervalMs, callback = r.cpu.callbackMs, gpu = r.gpu.wholeFrameMs;
  if (r.frame.paused || interval.count < 60) {
    return {kind:'unknown', text:en
      ? `Not enough samples (${interval.count} frames${r.frame.paused ? '; game paused or in background' : ''}). Sail for 30 seconds, then check again.`
      : `样本不足（${interval.count} 帧${r.frame.paused ? '，页面暂停或在后台' : ''}），请航行 30 秒后再复制报告。`};
  }
  const fps = r.frame.presentFps ?? r.frame.rafFps;
  if (gpu && gpu.p50 > TARGET_MS * .9) {
    return {kind:'gpu', text:en
      ? `GPU bottleneck: median GPU time ${fmt(gpu.p50)} ms (p95 ${fmt(gpu.p95)} ms), ${gpu.p50 > TARGET_MS ? 'above' : 'near'} the ${fmt(TARGET_MS)} ms budget for 60 FPS. CPU callbacks take ${fmt(callback.p50)} ms. Presented: ${fmt(fps)} FPS.`
      : `GPU 瓶颈：GPU 每帧中位数 ${fmt(gpu.p50)} ms（p95 ${fmt(gpu.p95)}），${gpu.p50 > TARGET_MS ? '超过' : '已接近'} 60 帧的 ${fmt(TARGET_MS)} ms 预算；CPU 帧回调只用 ${fmt(callback.p50)} ms。实际出帧 ${fmt(fps)} 帧/秒。`};
  }
  if (callback.p50 > interval.p50 * .6 && callback.p50 > 8) {
    return {kind:'cpu', text:en
      ? `CPU bottleneck: median callback ${fmt(callback.p50)} ms (${fmt(r.cpu.simulationMs.p50)} ms simulation, ${fmt(r.cpu.submitMs.p50)} ms draw submission) accounts for most of the ${fmt(interval.p50)} ms frame interval${gpu ? `; GPU time is ${fmt(gpu.p50)} ms` : ''}.`
      : `CPU 瓶颈：帧回调中位数 ${fmt(callback.p50)} ms（模拟 ${fmt(r.cpu.simulationMs.p50)} ms，提交 ${fmt(r.cpu.submitMs.p50)} ms），占帧间隔 ${fmt(interval.p50)} ms 的大半${gpu ? `；GPU 只需 ${fmt(gpu.p50)} ms` : ''}。`};
  }
  if (!gpu && interval.p50 > TARGET_MS * 1.1 && callback.p50 < interval.p50 * .5) {
    return {kind:'gpu', text:en
      ? `Likely GPU bottleneck: no GPU timing is available. Frames are ${fmt(interval.p50)} ms apart while CPU callbacks take only ${fmt(callback.p50)} ms.`
      : `推断为 GPU 瓶颈：此浏览器不给 GPU 计时，帧间隔 ${fmt(interval.p50)} ms 而 CPU 帧回调只有 ${fmt(callback.p50)} ms。`};
  }
  if (r.frame.presentFps && r.frame.rafFps && r.frame.presentFps < r.frame.rafFps * .75 && !r.graphics.eco) {
    return {kind:'pacing', text:en
      ? `Frame pacing: ${fmt(r.frame.rafFps)} callbacks/s, but only ${fmt(r.frame.presentFps)} FPS presented${gpu ? `; GPU time of ${fmt(gpu.p50)} ms leaves room for more` : ''}.`
      : `帧调度：浏览器每秒回调 ${fmt(r.frame.rafFps)} 次，只绘出 ${fmt(r.frame.presentFps)} 帧${gpu ? `，GPU ${fmt(gpu.p50)} ms 本可容纳更多` : ''}。`};
  }
  return {kind:'none', text:en
    ? `No clear bottleneck: ${fmt(fps)} FPS, median frame interval ${fmt(interval.p50)} ms${gpu ? `, GPU time ${fmt(gpu.p50)} ms` : ''}.`
    : `没有明显瓶颈：${fmt(fps)} 帧/秒，帧间隔中位数 ${fmt(interval.p50)} ms${gpu ? `，GPU ${fmt(gpu.p50)} ms` : ''}。`};
}

// Where the GPU frame goes, by pass, from the configuration drawing now.
function passFindings(r, out, en) {
  const config = r.configurations.find(c => c.current), whole = r.gpu.wholeFrameMs?.p50;
  if (!config || !whole) return;
  const passes = config.passes.filter(p => p.p50 !== null);
  const scene = passes.filter(p => p.label === 'scene' || p.label === 'scene late').reduce((sum, p) => sum + p.p50, 0);
  const others = passes.filter(p => p.label !== 'scene' && p.label !== 'scene late' && p.p50 >= Math.max(.5, whole * .1)).sort((a, b) => b.p50 - a.p50);
  const main = r.geometry.byRole.main, apple = r.system.os === 'macOS' || r.backend.adapter.vendor === 'apple';
  const heavy = others.slice(0, 3).map(p => `${p.label} ${fmt(p.p50)} ms`);
  const share = pct(Math.min(1, scene / whole)), triangles = (main.triangles / 1e6).toFixed(2);
  out.push(en
    ? {topic:'GPU passes', text:`Main scene: ${fmt(scene)} ms, about ${share} of the frame (${main.draws} draws and ${triangles} million triangles per frame).` +
      (heavy.length ? ` Other costly passes: ${heavy.join(', ')}.` : ' No other pass took much time.') +
      (apple ? ' Pass timestamps overlap on Apple GPUs; rely on the whole-frame time.' : '')}
    : {topic:'GPU 通道', text:`主场景通道 ${fmt(scene)} ms，约占整帧 ${share}（每帧 ${main.draws} 次绘制、${triangles} 百万三角形）` +
      (heavy.length ? `；其余较重的通道：${heavy.join('、')}。` : '；其余通道都很轻。') +
      (apple ? '（Apple GPU 的通道区间互相重叠，只有整帧时间可信。）' : '')});
}

// The diagnosis run: fixed and per-pixel cost of the frame, what resolution would reach 60 frames, and the heaviest parts.
function breakdownFindings(r, out, missing, en) {
  const b = r.breakdown;
  if (!b) {
    missing.push(en ? 'Run Full diagnosis (about 50 seconds) to see what each part of the scene costs and what scales with resolution.'
      : '还没有完整诊断：点面板的「完整诊断」（约 50 秒），才能拆出主场景各部分的耗时，以及固定开销与像素开销。');
    return;
  }
  const f = b.frame, pixels = b.full.pixels, topic = en ? 'Scene components' : '主场景各部分';
  if (f.fixedMs !== null) {
    let text = en
      ? `Measured at ${mp(pixels)} and ${mp(b.half.pixels)} MP: ${fmt(b.full.frameMs)} ms per frame, about ${fmt(f.fixedMs)} ms fixed and ${fmt(f.perMegapixelMs)} ms per MP (${pct(f.pixelShare ?? 0)} of frame time scales with pixels).`
      : `按两种分辨率实测（${mpReport(pixels)} 与 ${mpReport(b.half.pixels)}）：整帧 ${fmt(b.full.frameMs)} ms 中，固定开销约 ${fmt(f.fixedMs)} ms，每百万像素约 ${fmt(f.perMegapixelMs)} ms（像素开销占 ${pct(f.pixelShare ?? 0)}）。`;
    if (f.fixedMs >= TARGET_MS * .95) text += en
      ? ` Fixed work alone is at or near the ${fmt(TARGET_MS)} ms budget. Lowering resolution won’t reach 60 FPS; reduce vertices, triangles or draw calls.`
      : `固定开销本身已超过 ${fmt(TARGET_MS)} ms，降分辨率无法达到 60 帧，要减的是顶点、三角形或绘制次数。`;
    else if (f.perMegapixelMs > .5) {
      const reach = (TARGET_MS * .93 - f.fixedMs) / f.perMegapixelMs * 1e6;
      if (reach >= pixels) text += en
        ? ` Estimated 60 FPS up to ${mp(reach)} MP; the current resolution has headroom.`
        : `按此推算，${mpReport(reach)} 以内都能到 60 帧，当前分辨率还有余量。`;
      else text += en
        ? ` Estimated 60 FPS at about ${mp(reach)} MP (now ${mp(pixels)} MP; around ${pct(Math.sqrt(reach / pixels))} of the current width and height).`
        : `按此推算，要到 60 帧需降到约 ${mpReport(reach)}（当前 ${mpReport(pixels)}，即线性缩放约 ${pct(Math.sqrt(reach / pixels))}）。`;
    } else text += en ? ' Frame time changes little with resolution.' : '帧时间几乎不随分辨率变化。';
    out.push({topic:en ? 'Resolution' : '分辨率', text});
  }
  const heavy = b.parts.filter(p => p.savedMs !== null && p.savedMs >= Math.max(.5, (b.full.frameMs ?? 0) * .05));
  if (heavy.length) {
    const parts = heavy.slice(0, 3);
    out.push({topic, text:en
      ? parts.map(p => `${scenePartName(p.id)}: ${fmt(p.savedMs)} ms (${pct(p.share ?? 0)}${p.fixedMs !== null ? `; ${fmt(p.fixedMs)} ms fixed, ${fmt(p.perMegapixelMs)} ms per MP, ${kindOf(p.pixelShare, en)}` : ''})`).join('; ') + '.'
      : parts.map(p => `${p.label} ${fmt(p.savedMs)} ms（${pct(p.share ?? 0)}${p.fixedMs !== null ? `，固定 ${fmt(p.fixedMs)} ms + 每百万像素 ${fmt(p.perMegapixelMs)} ms，${kindOf(p.pixelShare, en)}` : ''}）`).join('；') + '。'});
  } else out.push({topic, text:en ? `Removing any one part saved less than 0.5 ms (frame: ${fmt(b.full.frameMs)} ms). Cost is spread out or within measurement noise.`
    : `关掉任一部分都省不到 0.5 ms（整帧 ${fmt(b.full.frameMs)} ms），开销分散，或在测量噪声以内。`});
  if (b.method !== 'gpu timestamps') out.push({topic, text:en ? 'No GPU timing. These figures use frame intervals, which are limited by the display’s refresh rate.'
    : '此浏览器没有 GPU 计时，上面按帧间隔测得，受刷新率取整影响，只作参考。'});
}

// What around the GPU slows it or limits the controller.
function environmentFindings(r, out, en) {
  const g = r.graphics, e = r.environment, s = r.stability, topic = en ? 'Environment' : '环境';
  if (g.safeMode) out.push({topic, text:en
    ? `Safe mode (${s.safeModeCause === 'device lost' ? 'this tab lost the GPU device' : s.safeModeCause === 'address' ? 'graphics=safe in the address' : 'saved for this tab'}). The scene is limited to ${g.pixelLimit} pixels with no multisampling. To leave, restore your usual graphics quality in Settings.`
    : `处于安全模式（${s.safeModeCause === 'device lost' ? '本标签页发生过显卡设备丢失' : s.safeModeCause === 'address' ? '网址带 graphics=safe' : '本标签页的会话标记'}），场景缓冲限制在 ${g.pixelLimit} 像素、单采样。手册设置页的「按原画质重新启航」可退出。`});
  if (g.automatic && g.level <= 4 && r.gpu.wholeFrameMs?.p50 > TARGET_MS) out.push({topic, text:en
    ? `Automatic quality is already at its lowest level (${g.level}, ${g.tier}), but the GPU is still over budget.`
    : `自动画质已降到最低档（level ${g.level}，${g.tier}），GPU 仍超预算，画质控制器已没有余地。`});
  if (g.eco) out.push({topic, text:en ? 'Eco mode targets 30 FPS.' : '节能模式开着，帧率目标是 30 帧。'});
  if (e.battery && !e.battery.charging) out.push({topic, text:en
    ? `Running on battery (${pct(e.battery.level)}). Windows and macOS may slow the GPU on battery; plug in and compare.`
    : `笔记本正在用电池（电量 ${pct(e.battery.level)}）；Windows 和 macOS 在电池上常降低 GPU 频率，接上电源再测可对比。`});
  if (e.integratedGpu) out.push({topic, text:en ? `Using integrated graphics (${adapterName(r.backend.adapter)}).`
    : `用的是集成显卡（${adapterName(r.backend.adapter)}）。`});
  if (e.secondAdapter) out.push({topic, text:en
    ? `The browser picks ${adapterName(e.secondAdapter)} in low-power mode. This session uses ${adapterName(r.backend.adapter)}.`
    : `系统还有另一块显卡（低功耗模式下浏览器会选 ${adapterName(e.secondAdapter)}），当前用的是 ${adapterName(r.backend.adapter)}。`});
  if (r.backend.capabilities.fallbackAdapter) out.push({topic, text:en
    ? 'The browser is using software graphics, usually because hardware acceleration is off or the driver is blocked.'
    : '浏览器给的是软件模拟的显卡（fallback adapter），通常是硬件加速被关闭或驱动被屏蔽。'});
  if (!e.window.fillsScreen && !e.window.fullscreen) out.push({topic, text:en ? `The ${e.window.width}×${e.window.height} window doesn’t fill the screen.`
    : `窗口 ${e.window.width}×${e.window.height}，没有占满屏幕。`});
}

// Stalls, compiles, streaming and slowing over time.
function stabilityFindings(r, out, en) {
  const interval = r.frame.intervalMs, tasks = r.cpu.longTasks;
  if (interval.over100 > 0 || tasks?.count) {
    const compiling = r.graphics.pipelinesCompiling, coast = r.streaming.coast;
    const streaming = coast.tiles + coast.scenery + coast.groves + coast.shoreJobs;
    out.push(en ? {topic:'Stalls', text:`In the last 30 s: ${interval.over100} frames over 100 ms and ${interval.over40} over 40 ms.` +
      (tasks ? ` Main-thread long tasks: ${tasks.count}, ${fmt(tasks.totalMs)} ms total; longest ${fmt(tasks.maxMs)} ms.` : ' This browser doesn’t report long tasks.') +
      (compiling ? ` Pipelines still compiling: ${compiling}.` : '') + (streaming ? ' Coast assets are still loading.' : '')}
      : {topic:'卡顿', text:`最近 30 秒有 ${interval.over100} 帧超过 100 ms、${interval.over40} 帧超过 40 ms` +
        (tasks ? `；主线程长任务 ${tasks.count} 次，共 ${fmt(tasks.totalMs)} ms，最长 ${fmt(tasks.maxMs)} ms` : '（此浏览器不报主线程长任务）') +
        (compiling ? `；有 ${compiling} 条管线正在编译` : '') + (streaming ? '；海岸仍在流式加载' : '') + '。'});
  }
  const trend = (r.trend ?? []).filter(p => p.gpuP50 !== null && p.configuration === r.graphics.configuration);
  if (trend.length >= 3) {
    const first = trend[0].gpuP50, last = trend[trend.length - 1].gpuP50, span = Math.round((trend[trend.length - 1].t - trend[0].t) / 1000);
    if (last > first * 1.25 && last - first > 2) out.push(en
      ? {topic:'Trend', text:`GPU time rose from ${fmt(first)} to ${fmt(last)} ms in ${span} s at the same settings. Heat or power limits may be slowing it down.`}
      : {topic:'趋势', text:`同一配置下 GPU 时间从 ${fmt(first)} ms 升到 ${fmt(last)} ms（${span} 秒内），可能是发热降频或供电限制。`});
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
    : '此浏览器不提供 GPU 计时（timestamp-query），GPU 时间只能从帧间隔推断。');
  return {bottleneck:main.kind, summary:main.text, findings:out, missing};
}

export { diagnose, scenePartName };
