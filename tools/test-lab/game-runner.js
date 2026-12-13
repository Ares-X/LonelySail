// Injected at the top of <head> of the QA game the hub serves at /game (never in a release build). The hub
// prepends the shared scene and capture functions from performance-scenes.cjs,
// so a phone measures exactly what performance-baseline.cjs measures on this Mac. One page load is one pass.
(() => {
  const q = new URLSearchParams(location.search), run = q.get('lab'), pass = +q.get('pass'), seconds = +q.get('seconds'), warmup = 3;
  const action = q.get('action');
  // Each pass starts clean: a recovery mode (low memory after a loss) is kept in sessionStorage and would carry over.
  sessionStorage.clear();
  sessionStorage.setItem('lab-started', '1');
  seedGame(+q.get('seed'));
  // labcold: compile every WebGL2 shader as if the browser had never seen it. ANGLE and Chrome key their shader caches on
  // the source, so a comment unique to this pass misses them all; the profile's cache directories stay as they are (#611).
  if (q.has('labcold')) {
    const {shaderSource} = WebGL2RenderingContext.prototype, nonce = `${run}-${pass}-${crypto.randomUUID()}`;
    WebGL2RenderingContext.prototype.shaderSource = function(shader, source) { return shaderSource.call(this, shader, `${source}\n// labcold ${nonce}\n`); };
  }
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
  const tick = () => { window.labTick = {at:Date.now(), simT:window.sailQA?.S?.simT ?? null}; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const root = document.documentElement, sleep = ms => new Promise(r => setTimeout(r, ms));
  // labframes: 640-pixel JPEGs of the canvas during a lean start (src/render/startup.js): a second after the scene shows, the last
  // before the full programs dissolve in, and every 100 ms of the dissolve and a second after. The WebGL2 context keeps
  // its drawing buffer for them (in these passes only). The hub saves them beside result.json.
  const frames = q.has('labframes') ? [] : null;
  if (frames) {
    const {getContext} = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function(type, attributes) {
      return getContext.call(this, type, type === 'webgl2' ? {...attributes, preserveDrawingBuffer:true} : attributes);
    };
    const shot = document.createElement('canvas'), started = performance.now();
    const grab = label => {
      const canvas = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      shot.width = 640; shot.height = Math.round(640 * canvas.height / canvas.width);
      shot.getContext('2d').drawImage(canvas, 0, 0, shot.width, shot.height);
      frames.push({label, atMs:Math.round(performance.now() - started), jpeg:shot.toDataURL('image/jpeg', 0.82)});
    };
    let last = 0, dissolving = null;
    const watch = () => {
      const now = performance.now();
      if (root.hasAttribute('data-scene-presented') && frames.length < 60) {
        if (!frames.length) { if (!last) last = now; else if (now - last > 1000) { grab('lean'); last = now; } }
        else if (!root.dataset.dissolveMs) {
          if (now - last > 4000) { if (frames.at(-1).label === 'waiting') frames.pop(); grab('waiting'); last = now; }
        } else if ((dissolving ??= now) && now - dissolving < 3000 && now - last > 100) { grab('dissolve'); last = now; }
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }
  const send = body => fetch('/lab/report', {method:'POST', body:JSON.stringify({run, pass, losses, stalls, shaders:shaderReport(), frames, ...body})});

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
      if (root.dataset.boot === 'error' || performance.now() - started > (+q.get('labboot') || 90) * 1000) {
        return send({status:'fail', step:'boot', target:targetSize(), boot:root.dataset.boot ?? null, environment:environment(), graphics:graphics(),
          errorText:document.getElementById('err')?.textContent?.slice(0, 3000) ?? null, errors});
      }
    }
    if (!window.sailQA?.rendererReady) return send({status:'blocked', step:'boot', error:'served game has no QA probes', environment:environment(), errors});
    if (q.has('labQuality')) applyFixedQuality({quality:+q.get('labQuality'), renderScale:q.has('labResolution') ? 1 : undefined});
    watchStalls();
    if (action === 'night') { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; }
    const scene = sailQA.RT;
    const boot = {readyMs:window.__sailPerf.readyMs, pipelineMs:+root.dataset.pipelineMs || null};
    await sleep(warmup * 1000);
    startFrameCapture({gpuPasses:false});
    await sleep(seconds * 1000);
    const capture = finishFrameCapture(), canvas = document.getElementById('c');
    const profile = Object.keys(sailQA.renderProfiles).find(name => sailQA.renderProfiles[name] === scene.profile);
    // When a lean start's full programs began to dissolve in (src/render/startup.js), if before the measurement ended.
    boot.dissolveMs = +root.dataset.dissolveMs || null;
    await send({status:'measured', environment:environment(), graphics:graphics(), boot, errors,
      render:{canvas:[canvas.width, canvas.height], targets:[scene.w, scene.h], profile,
        quality:sailQA.RenderResolution.automatic ? 'auto:' + sailQA.RenderResolution.level : 'manual:' + scene.quality},
      capture});
  }
  main().catch(error => send({status:'fail', step:'runner', error:String(error?.stack || error), errors}))
    // A fresh lab page per pass: contexts and memory from this game cannot affect the next one.
    .finally(() => { sessionStorage.setItem('lab-started', '1'); parent.location.reload(); });
})();
