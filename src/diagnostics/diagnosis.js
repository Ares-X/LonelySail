// Why a frame is slow, in words, from the figures of one telemetry report (#435). A pure function of the report object: no
// DOM, no GPU, so tools/telemetry-diagnosis.test.mjs feeds it saved reports. Every sentence names the figures it rests on; a
// judgement that needs a figure the report lacks says what is missing instead of guessing.
const TARGET_MS = 1000 / 60;
const fmt = value => value === null || value === undefined ? 'N/A' : value >= 10 ? value.toFixed(1) : value.toFixed(2);
const pct = value => `${Math.round(value * 100)}%`;
const mp = pixels => `${(pixels / 1e6).toFixed(2)} 百万像素`;

function kindOf(pixelShare) {
  if (pixelShare === null) return '';
  if (pixelShare >= .65) return '主要随像素数增长（像素着色与填充），降分辨率有效';
  if (pixelShare <= .35) return '主要是固定开销（顶点、三角形与绘制次数），降分辨率几乎不减少';
  return '固定开销与像素开销各占一部分';
}

// What the frame waits on. gpu: GPU time over the frame budget; cpu: the frame callback takes most of the interval;
// pacing: the GPU fits but frames are presented at a fraction of the callback rate; none: at the refresh rate.
function bottleneck(r) {
  const interval = r.frame.intervalMs, callback = r.cpu.callbackMs, gpu = r.gpu.wholeFrameMs;
  if (r.frame.paused || interval.count < 60) return {kind:'unknown', text:`样本不足（${interval.count} 帧${r.frame.paused ? '，页面暂停或在后台' : ''}），请航行 30 秒后再复制报告。`};
  const fps = r.frame.presentFps ?? r.frame.rafFps;
  if (gpu && gpu.p50 > TARGET_MS * .9) {
    return {kind:'gpu', text:`GPU 瓶颈：GPU 每帧中位数 ${fmt(gpu.p50)} ms（p95 ${fmt(gpu.p95)}），${gpu.p50 > TARGET_MS ? '超过' : '已接近'} 60 帧的 ${fmt(TARGET_MS)} ms 预算；CPU 帧回调只用 ${fmt(callback.p50)} ms。实际出帧 ${fmt(fps)} 帧/秒。`};
  }
  if (callback.p50 > interval.p50 * .6 && callback.p50 > 8) {
    return {kind:'cpu', text:`CPU 瓶颈：帧回调中位数 ${fmt(callback.p50)} ms（模拟 ${fmt(r.cpu.simulationMs.p50)} ms，提交 ${fmt(r.cpu.submitMs.p50)} ms），占帧间隔 ${fmt(interval.p50)} ms 的大半${gpu ? `；GPU 只需 ${fmt(gpu.p50)} ms` : ''}。`};
  }
  if (!gpu && interval.p50 > TARGET_MS * 1.1 && callback.p50 < interval.p50 * .5) {
    return {kind:'gpu', text:`推断为 GPU 瓶颈：此浏览器不给 GPU 计时，帧间隔 ${fmt(interval.p50)} ms 而 CPU 帧回调只有 ${fmt(callback.p50)} ms。`};
  }
  if (r.frame.presentFps && r.frame.rafFps && r.frame.presentFps < r.frame.rafFps * .75 && !r.graphics.eco) {
    return {kind:'pacing', text:`帧调度：浏览器每秒回调 ${fmt(r.frame.rafFps)} 次，只绘出 ${fmt(r.frame.presentFps)} 帧${gpu ? `，GPU ${fmt(gpu.p50)} ms 本可容纳更多` : ''}。`};
  }
  return {kind:'none', text:`没有明显瓶颈：${fmt(fps)} 帧/秒，帧间隔中位数 ${fmt(interval.p50)} ms${gpu ? `，GPU ${fmt(gpu.p50)} ms` : ''}。`};
}

// Where the GPU frame goes, by pass, from the configuration drawing now.
function passFindings(r, out) {
  const config = r.configurations.find(c => c.current), whole = r.gpu.wholeFrameMs?.p50;
  if (!config || !whole) return;
  const passes = config.passes.filter(p => p.p50 !== null);
  const scene = passes.filter(p => p.label === 'scene' || p.label === 'scene late').reduce((sum, p) => sum + p.p50, 0);
  const others = passes.filter(p => p.label !== 'scene' && p.label !== 'scene late' && p.p50 >= Math.max(.5, whole * .1)).sort((a, b) => b.p50 - a.p50);
  const main = r.geometry.byRole.main;
  out.push({topic:'GPU 通道', text:`主场景通道 ${fmt(scene)} ms，约占整帧 ${pct(Math.min(1, scene / whole))}（每帧 ${main.draws} 次绘制、${(main.triangles / 1e6).toFixed(2)} 百万三角形）` +
    (others.length ? `；其余较重的通道：${others.slice(0, 3).map(p => `${p.label} ${fmt(p.p50)} ms`).join('、')}。` : '；其余通道都很轻。') +
    (r.system.os === 'macOS' || r.backend.adapter.vendor === 'apple' ? '（Apple GPU 的通道区间互相重叠，只有整帧时间可信。）' : '')});
}

// The diagnosis run: fixed and per-pixel cost of the frame, what resolution would reach 60 frames, and the heaviest parts.
function breakdownFindings(r, out, missing) {
  const b = r.breakdown;
  if (!b) { missing.push('还没有完整诊断：点面板的「完整诊断」（约 50 秒），才能拆出主场景各部分的耗时，以及固定开销与像素开销。'); return; }
  const f = b.frame, pixels = b.full.pixels;
  if (f.fixedMs !== null) {
    let text = `按两种分辨率实测（${mp(pixels)} 与 ${mp(b.half.pixels)}）：整帧 ${fmt(b.full.frameMs)} ms 中，固定开销约 ${fmt(f.fixedMs)} ms，每百万像素约 ${fmt(f.perMegapixelMs)} ms（像素开销占 ${pct(f.pixelShare ?? 0)}）。`;
    if (f.fixedMs >= TARGET_MS * .95) text += `固定开销本身已超过 ${fmt(TARGET_MS)} ms，降分辨率无法达到 60 帧，要减的是顶点、三角形或绘制次数。`;
    else if (f.perMegapixelMs > .5) {
      const reach = (TARGET_MS * .93 - f.fixedMs) / f.perMegapixelMs * 1e6;
      text += reach >= pixels ? `按此推算，${mp(reach)} 以内都能到 60 帧，当前分辨率还有余量。` : `按此推算，要到 60 帧需降到约 ${mp(reach)}（当前 ${mp(pixels)}，即线性缩放约 ${pct(Math.sqrt(reach / pixels))}）。`;
    } else text += '帧时间几乎不随分辨率变化。';
    out.push({topic:'分辨率', text});
  }
  const heavy = b.parts.filter(p => p.savedMs !== null && p.savedMs >= Math.max(.5, (b.full.frameMs ?? 0) * .05));
  if (heavy.length) {
    out.push({topic:'主场景各部分', text:heavy.slice(0, 3).map(p => `${p.label} ${fmt(p.savedMs)} ms（${pct(p.share ?? 0)}${p.fixedMs !== null ? `，固定 ${fmt(p.fixedMs)} ms + 每百万像素 ${fmt(p.perMegapixelMs)} ms，${kindOf(p.pixelShare)}` : ''}）`).join('；') + '。'});
  } else out.push({topic:'主场景各部分', text:`关掉任一部分都省不到 0.5 ms（整帧 ${fmt(b.full.frameMs)} ms），开销分散，或在测量噪声以内。`});
  if (b.method !== 'gpu timestamps') out.push({topic:'主场景各部分', text:'此浏览器没有 GPU 计时，上面按帧间隔测得，受刷新率取整影响，只作参考。'});
}

// What around the GPU slows it or limits the controller.
function environmentFindings(r, out) {
  const g = r.graphics, e = r.environment, s = r.stability;
  if (g.safeMode) out.push({topic:'环境', text:`处于安全模式（${s.safeModeCause === 'device lost' ? '本标签页发生过显卡设备丢失' : s.safeModeCause === 'address' ? '网址带 graphics=safe' : '本标签页的会话标记'}），场景缓冲限制在 ${g.pixelLimit} 像素、单采样。手册设置页的「按原画质重新启航」可退出。`});
  if (g.automatic && g.level <= 4 && r.gpu.wholeFrameMs?.p50 > TARGET_MS) out.push({topic:'环境', text:`自动画质已降到最低档（level ${g.level}，${g.tier}），GPU 仍超预算，画质控制器已没有余地。`});
  if (g.eco) out.push({topic:'环境', text:'节能模式开着，帧率目标是 30 帧。'});
  if (e.battery && !e.battery.charging) out.push({topic:'环境', text:`笔记本正在用电池（电量 ${pct(e.battery.level)}）；Windows 和 macOS 在电池上常降低 GPU 频率，接上电源再测可对比。`});
  if (e.integratedGpu) out.push({topic:'环境', text:`用的是集成显卡（${[r.backend.adapter.vendor, r.backend.adapter.architecture].filter(Boolean).join(' ')}）。`});
  if (e.secondAdapter) out.push({topic:'环境', text:`系统还有另一块显卡（低功耗模式下浏览器会选 ${[e.secondAdapter.vendor, e.secondAdapter.architecture].filter(Boolean).join(' ')}），当前用的是 ${[r.backend.adapter.vendor, r.backend.adapter.architecture].filter(Boolean).join(' ')}。`});
  if (r.backend.capabilities.fallbackAdapter) out.push({topic:'环境', text:'浏览器给的是软件模拟的显卡（fallback adapter），通常是硬件加速被关闭或驱动被屏蔽。'});
  if (!e.window.fillsScreen && !e.window.fullscreen) out.push({topic:'环境', text:`窗口 ${e.window.width}×${e.window.height}，没有占满屏幕。`});
}

// Stalls, compiles, streaming and slowing over time.
function stabilityFindings(r, out) {
  const interval = r.frame.intervalMs, tasks = r.cpu.longTasks;
  if (interval.over100 > 0 || tasks?.count) {
    out.push({topic:'卡顿', text:`最近 30 秒有 ${interval.over100} 帧超过 100 ms、${interval.over40} 帧超过 40 ms` +
      (tasks ? `；主线程长任务 ${tasks.count} 次，共 ${fmt(tasks.totalMs)} ms，最长 ${fmt(tasks.maxMs)} ms` : '（此浏览器不报主线程长任务）') +
      (r.graphics.pipelinesCompiling ? `；有 ${r.graphics.pipelinesCompiling} 条管线正在编译` : '') +
      (r.streaming.coast.tiles + r.streaming.coast.scenery + r.streaming.coast.groves + r.streaming.coast.shoreJobs ? '；海岸仍在流式加载' : '') + '。'});
  }
  const trend = (r.trend ?? []).filter(p => p.gpuP50 !== null && p.configuration === r.graphics.configuration);
  if (trend.length >= 3) {
    const first = trend[0].gpuP50, last = trend[trend.length - 1].gpuP50;
    if (last > first * 1.25 && last - first > 2) out.push({topic:'趋势', text:`同一配置下 GPU 时间从 ${fmt(first)} ms 升到 ${fmt(last)} ms（${Math.round((trend[trend.length - 1].t - trend[0].t) / 1000)} 秒内），可能是发热降频或供电限制。`});
  }
}

function diagnose(r) {
  const out = [], missing = [], main = bottleneck(r);
  if (main.kind === 'gpu' || main.kind === 'pacing') passFindings(r, out);
  if (main.kind !== 'unknown') breakdownFindings(r, out, missing);
  environmentFindings(r, out);
  stabilityFindings(r, out);
  if (!r.gpu.supported) missing.push('此浏览器不提供 GPU 计时（timestamp-query），GPU 时间只能从帧间隔推断。');
  return {bottleneck:main.kind, summary:main.text, findings:out, missing};
}

export { diagnose };
