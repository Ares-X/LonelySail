// Injected at the top of <head> of the QA game the hub serves at /game (never in a release build). The hub
// prepends seedGame, installFrameCapture, startFrameCapture and finishFrameCapture from performance-scenes.cjs,
// so a phone measures exactly what performance-baseline.cjs measures on this Mac. A recovery reload stays in the same pass.
(() => {
  const q = new URLSearchParams(location.search), run = q.get('lab'), pass = +q.get('pass'), seconds = +q.get('seconds'), warmup = 3;
  const mark = (phase, detail) => {
    if (run) navigator.sendBeacon?.('/lab/phase', JSON.stringify({run, pass, phase, timeOrigin:performance.timeOrigin, ...detail}));
  };
  mark('started');
  const action = q.get('action');
  if (q.has('labgpu')) installGpuLossProbe({run,pass});
  const passKey = JSON.stringify([run, pass]), reloadKey = 'lab-recovery-reloads';
  if (sessionStorage.getItem('lab-pass') !== passKey) {
    // Fresh work starts clean. The replacement document of this pass keeps the recovery checkpoint.
    sessionStorage.clear();
    sessionStorage.setItem('lab-pass', passKey);
    sessionStorage.setItem('lab-started', '1');
  }
  const recoveryReloads = Number(sessionStorage.getItem(reloadKey) ?? 0);
  const restarting = () => window.sailQA?.graphicsRestarting;
  addEventListener('pagehide', () => {
    if (restarting() && !sailQA.graphicsRecoveryMode) sessionStorage.setItem(reloadKey, String(recoveryReloads+1));
  });
  // Math.random belongs to the new document. Reinstall the seed without clearing the voyage checkpoint.
  seedGame(+q.get('seed'));
  // labshaders: time each WebGL2 program from linkProgram to the first completed status query, without changing the game.
  const shaders = q.has('labshaders') ? [] : null;
  if (shaders) {
    const gl = WebGL2RenderingContext.prototype, sources = new WeakMap(), programs = new WeakMap(), attached = new WeakMap();
    const {shaderSource, attachShader, linkProgram, getProgramParameter} = gl;
    gl.shaderSource = function(shader, source) { sources.set(shader, {length:source.length, firstLine:source.split('\n').find(l => l.trim() && !l.startsWith('#'))?.slice(0, 120)}); return shaderSource.call(this, shader, source); };
    gl.attachShader = function(program, shader) { (attached.get(program) ?? attached.set(program, []).get(program)).push(sources.get(shader)); return attachShader.call(this, program, shader); };
    gl.linkProgram = function(program) {
      const entry = {start:performance.now(), end:null, shaders:attached.get(program) ?? []};
      programs.set(program, entry); shaders.push(entry);
      return linkProgram.call(this, program);
    };
    // Calls that can block on the GPU: keep any over 50 ms (all reads and waits), with the simulation time.
    const slow = shaders.slowCalls = [];
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'generateMipmap', 'readPixels', 'getBufferSubData', 'clientWaitSync', 'finish']) {
      const call = gl[name];
      gl[name] = function(...args) {
        const start = performance.now();
        try { return call.apply(this, args); } finally {
          const ms = performance.now() - start;
          if (ms > 50 || /readPixels|getBufferSubData|clientWaitSync|generateMipmap/.test(name))
            slow.length < 200 && slow.push({call:name, ms:Math.round(ms), startMs:Math.round(start), simT:window.sailQA?.S?.simT ?? null});
        }
      };
    }
    gl.getProgramParameter = function(program, name) {
      const value = getProgramParameter.call(this, program, name), entry = programs.get(program);
      if (entry && entry.end === null && value === true && (name === 0x91B1 || name === this.LINK_STATUS)) entry.end = performance.now();
      return value;
    };
  }
  const shaderReport = () => {
    if (!shaders) return null;
    const now = performance.now(), ms = e => Math.round((e.end ?? now) - e.start);
    const view = e => ({ms:ms(e), startMs:Math.round(e.start), done:e.end !== null, shaders:e.shaders});
    return {programs:shaders.length, finished:shaders.filter(e => e.end !== null).length,
      slowest:shaders.filter(e => e.end !== null).sort((a, b) => ms(b) - ms(a)).slice(0, 10).map(view),
      pending:shaders.filter(e => e.end === null).map(view), slowCalls:shaders.slowCalls};
  };
  installFrameCapture();
  const errors = [];
  const keep = text => { if (errors.length < 40 && !errors.includes(text)) errors.push(String(text).slice(0, 2000)); };
  addEventListener('error', e => keep(e.error?.stack || e.message), true);
  addEventListener('unhandledrejection', e => keep(e.reason?.stack || e.reason?.message || e.reason));
  const consoleError = console.error;
  console.error = (...args) => { keep(args.map(String).join(' ')); consoleError.apply(console, args); };
  // Loss from page load on (webglcontextlost does not bubble, so listen in the capture phase), and a note each
  // time the simulation stops advancing, so a stalled pass says whether it was loss, a halt or a hung frame.
  const losses = [], stalls = [];
  const targetSize = () => window.sailQA?.RT ? [sailQA.RT.w, sailQA.RT.h] : null;
  addEventListener('webglcontextlost', () => losses.push({api:'webgl2', atMs:Math.round(performance.now()), simT:window.sailQA?.S?.simT ?? null, target:targetSize()}), true);
  function watchStalls() {
    let last = null, since = performance.now(), noted = false;
    window.sailQA.device?.lost.then(info => losses.push({api:'webgpu', reason:info.reason, message:info.message, atMs:Math.round(performance.now()), simT:sailQA.S.simT, target:targetSize()}));
    setInterval(() => {
      const now = performance.now(), simT = sailQA.S.simT;
      if (simT !== last) { last = simT; since = now; noted = false; return; }
      if (noted || now - since < 2000) return;
      noted = true;
      stalls.push({simT, atMs:Math.round(now), stalledMs:Math.round(now - since), halted:sailQA.runtimeHalted ?? null, boot:document.documentElement.dataset.boot,
        target:targetSize(), hidden:document.hidden, faultStreak:sailQA.faultStreak ?? null, errorText:document.getElementById('err')?.textContent?.slice(0, 1000) || null});
    }, 500);
  }
  // The lab page reads this each poll, so a pass that never reports still says whether its frames kept coming.
  let lastGpuTick = -Infinity, gpuTick;
  const tick = now => {
    if (window.gpuLossProbe && now - lastGpuTick >= 500) {
      gpuTick = window.gpuLossProbe.snapshot();
      lastGpuTick = now;
    }
    window.labTick = {at:Date.now(), simT:window.sailQA?.S?.simT ?? null, recoveryReloads, gpu:gpuTick};
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  const root = document.documentElement, sleep = ms => new Promise(r => setTimeout(r, ms));
  let reportStatus = null;
  const send = body => {
    if (restarting()) return;
    reportStatus = body.status;
    return fetch('/lab/report', {method:'POST', body:JSON.stringify({run, pass, recoveryReloads, losses, stalls, shaders:shaderReport(), gpu:window.gpuLossProbe?.report(), ...body})});
  };

  // Read the GPU name twice: the WebGPU adapter (often terse, empty on Safari) and WebGL's unmasked renderer.
  function webglRenderer() {
    try {
      const gl = document.createElement('canvas').getContext('webgl2'), ext = gl?.getExtension('WEBGL_debug_renderer_info');
      const value = gl && (ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      return value ?? null;
    } catch (error) { return 'error: ' + error.message; }
  }
  const environment = () => ({
    userAgent:navigator.userAgent, secureContext:isSecureContext, webgpu:!!navigator.gpu, devicePixelRatio:devicePixelRatio,
    viewport:[innerWidth, innerHeight], screen:[screen.width, screen.height], webglRenderer:webglRenderer()
  });
  // The cover's prepared graphics name the backend the game really chose; rendererInfo predates the WebGL2 fallback.
  function graphics() {
    const info = window.sailQA?.device?.adapterInfo, prepared = window.LoneSailCover?.preparedGraphics?.();
    return {actual:prepared?.api ?? window.sailQA?.rendererInfo?.actual ?? null, fallbackReason:prepared?.fallbackReason ?? null,
      adapter:info ? {vendor:info.vendor || null, architecture:info.architecture || null, device:info.device || null, description:info.description || null} : null};
  }

  async function main() {
    for (const started = performance.now(); root.dataset.boot !== 'ready'; await sleep(250)) {
      if (restarting()) return;
      if (root.dataset.boot === 'error' || performance.now() - started > (+q.get('labboot') || 90) * 1000) {
        return send({status:'fail', step:'boot', target:targetSize(), boot:root.dataset.boot ?? null, environment:environment(), graphics:graphics(),
          errorText:document.getElementById('err')?.textContent?.slice(0, 3000) ?? null, errors});
      }
    }
    if (!window.sailQA?.rendererReady) return send({status:'blocked', step:'boot', error:'served game has no QA probes', environment:environment(), errors});
    watchStalls();
    if (action === 'night' && !recoveryReloads) { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; }
    const scene = sailQA.RT;
    const boot = {readyMs:window.__sailPerf.readyMs, pipelineMs:+root.dataset.pipelineMs || null};
    await sleep(warmup * 1000);
    if (restarting()) return;
    startFrameCapture({gpuPasses:false});
    await sleep(seconds * 1000);
    const capture = finishFrameCapture();
    await send({status:'measured', environment:environment(), graphics:graphics(), boot, errors,
      render:{canvas:[scene.w, scene.h], quality:sailQA.RenderResolution.automatic ? 'auto:' + sailQA.RenderResolution.level : 'manual:' + scene.quality},
      capture});
  }
  main().catch(error => send({status:'fail', step:'runner', error:String(error?.stack || error), errors}))
    // Return to the idle lab after the pass ends.
    .finally(() => {
      if (restarting()) return;
      mark('parentReload', {reportStatus});
      parent.location.reload();
    });
})();
