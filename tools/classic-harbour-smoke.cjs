// Exercise the shared-context dock through both shipped entry formats. Run headless only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');
const bundleRenderers = require('./bundle-three.cjs');
const {captureSeed, seedGame, frameHomeLanding} = require('./performance-scenes.cjs');

function observeContexts(denyFloat) {
  if (denyFloat) {
    const api = WebGL2RenderingContext.prototype;
    const getExtension = api.getExtension;
    api.getExtension = function(name) {
      return name === 'EXT_color_buffer_float' ? null : getExtension.call(this,name);
    };
  }
  const original = HTMLCanvasElement.prototype.getContext;
  window.gameContexts = new Set();
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const context = original.call(this, type, ...args);
    if (context && ['webgl', 'webgl2', 'webgpu'].includes(type)) gameContexts.add(context);
    return context;
  };
}

async function settle() {
  // Keep the sun, boat and camera fixed while asynchronous coast meshes and atlases settle.
  const end = performance.now() + 40000;
  do {
    GAME.render();
    if (coastMaterials?.ready && !pendingCoastalTiles.size && !pendingScenery.size && !pendingGroves.size) return;
    await new Promise(resolve => setTimeout(resolve, 30));
  } while (performance.now() < end);
  throw Error('Coast streaming did not settle');
}

function captureBerth() {
  const renderer = classicHarbourRenderer?.renderer;
  const context = renderer?.getContext();
  const stats = {classic:!!renderer?.isWebGLRenderer, shared:context === gl && renderer.domElement === gl.canvas,
    contexts:gameContexts.size, gameCanvas:gameContexts.has(gl) && gl.canvas === document.querySelector('#c'),
    frame:{}, extraNative:0, clearedDuringOwner:0};
  const home = harbourWorks.home.mesh;
  const original = drawHarbourPass, drawArrays = gl.drawArrays, drawElements = gl.drawElements;
  const clear = gl.clear, render = renderer?.render;
  let owner = null, inThree = false, omit = false;

  function record(draw, args) {
    const buffer = gl.getVertexAttrib(0, gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
    if (owner) {
      const mirror = owner === stats.frame.mirror;
      const i = owner.buffers.indexOf(buffer);
      if (i < 0) throw Error('Unexpected material or geometry inside the opaque harbour pass');
      owner.drawOrder.push(i);
      if (inThree) owner.threeDraws++;
      if (buffer !== home.bufs[0]) return draw.apply(gl,args);
      owner.homeDraws++;
      const target = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
      const size = mirror ? [RT.mirrorW, RT.mirrorH] : [RT.w, RT.h];
      const viewport = gl.getParameter(gl.VIEWPORT);
      owner.targetOK &&= target === (mirror ? RT.mirrorFBO : RT.ms || RT.sceneFBO);
      owner.viewportOK &&= viewport[0] === 0 && viewport[1] === 0 && viewport[2] === size[0] && viewport[3] === size[1];
      owner.depthOK &&= gl.isEnabled(gl.DEPTH_TEST) && gl.getParameter(gl.DEPTH_WRITEMASK);
      owner.colorOK &&= gl.getParameter(gl.COLOR_WRITEMASK).every(Boolean);
      const program = gl.getParameter(gl.CURRENT_PROGRAM);
      if (!HAS_FLOAT) {
        const block = gl.getUniformBlockIndex(program,'ColorStorage');
        if (block === gl.INVALID_INDEX) throw Error('Missing active ColorStorage uniform block');
        const binding = gl.getActiveUniformBlockParameter(program,block,gl.UNIFORM_BLOCK_BINDING);
        const buffer = gl.getIndexedParameter(gl.UNIFORM_BUFFER_BINDING,binding);
        const previous = gl.getParameter(gl.COPY_READ_BUFFER_BINDING);
        const values = new Float32Array(4);
        gl.bindBuffer(gl.COPY_READ_BUFFER,buffer);
        gl.getBufferSubData(gl.COPY_READ_BUFFER,0,values);
        gl.bindBuffer(gl.COPY_READ_BUFFER,previous);
        owner.storage = {sRGB:gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER,gl.COLOR_ATTACHMENT0,
          gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING) === gl.SRGB, bound:binding === colorStorageBinding && buffer === colorStorage,
          matches:values.every((v,i)=>v === storageScale[i]), encode:values[0], decode:values[1]};
      }
      owner.lantern = gl.getUniform(program, gl.getUniformLocation(program,'uLanternOn'));
      owner.colour = Array.from(gl.getUniform(program, gl.getUniformLocation(program,'uLanternCol')));
    } else if (buffer === home.bufs[0]) {
      stats.extraNative++;
    }
    return draw.apply(gl, args);
  }

  function readTargets() {
    const canvas = gl.canvas;
    const surface = document.createElement('canvas');
    surface.width = canvas.width;
    surface.height = canvas.height;
    const copy = surface.getContext('2d', {willReadFrequently:true});
    copy.drawImage(canvas, 0, 0);
    const main = copy.getImageData(0, 0, canvas.width, canvas.height).data;
    const previous = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, RT.mirrorFBO);
    const pixels = RT.mirrorW * RT.mirrorH;
    const hdr = HAS_FLOAT;
    const mirror = hdr ? new Float32Array(pixels * 4) : new Uint8Array(pixels * 4);
    gl.readPixels(0, 0, RT.mirrorW, RT.mirrorH, gl.RGBA, hdr ? gl.FLOAT : gl.UNSIGNED_BYTE, mirror);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, previous);
    // The reflection target holds scene-linear RGB in HDR. Compress once to
    // 8-bit for comparison. Alpha remains an independent coverage channel.
    const encoded = hdr ? Uint8Array.from(mirror, (v, i) => i % 4 === 3 ?
      Math.round(255 * Math.min(1, Math.max(0,v))) : Math.round(255 * Math.max(0,v) / (1 + Math.max(0,v)))) : mirror;
    function base64(array) {
      let str = '';
      for (let i = 0; i < array.length; i += 8192) str += String.fromCharCode(...array.subarray(i,i+8192));
      return btoa(str);
    }
    return {main:base64(main), mirror:base64(encoded)};
  }

  try {
    drawHarbourPass = function(P, objects, pass) {
      if (omit) return original(P,objects.filter(object=>object.mesh !== home),pass);
      const key = pass.mirrored ? 'mirror' : 'main';
      if (stats.frame[key]) throw Error('Submitted the harbour scene twice to the same target');
      owner = stats.frame[key] = {homeDraws:0,three:0,threeDraws:0,drawOrder:[],
        buffers:objects.map(o=>o.mesh.bufs[0]),targetOK:true,viewportOK:true,depthOK:true,colorOK:true};
      // Shared geometry may appear at several transforms; compare native-buffer order separately from draw count.
      owner.expected = owner.buffers.map(buffer=>owner.buffers.indexOf(buffer));
      owner.rack = ['keepsake','box'].every(kind=>objects.some(o=>o.mesh===ShoreSalvage.meshes?.get(kind)));
      try { return original(P,objects,pass); } finally { delete owner.buffers; owner = null; }
    };
    gl.drawArrays = function(...args) { return record(drawArrays, args); };
    gl.drawElements = function(...args) { return record(drawElements, args); };
    gl.clear = function(...args) {
      if (owner) stats.clearedDuringOwner++;
      return clear.apply(gl,args);
    };
    if (renderer) renderer.render = function(...args) {
      if (owner) owner.three++;
      inThree = true;
      try { return render.apply(this,args); } finally { inThree = false; }
    };
    GAME.render();
    const shown = readTargets();
    omit = true;
    GAME.render();
    const hidden = readTargets();
    return {stats, shown, hidden, storage:COLOR_FORMAT_NAME, error:gl.getError(), backend:LoneSailRenderer.actual,
      camera:Array.from(Cam.pos), matrix:Array.from(Cam.vp), hour:Weather.hour, time:S.simT, lantern:S.lanternOn,
      size:[RT.w,RT.h,RT.mirrorW,RT.mirrorH]};
  } finally {
    drawHarbourPass = original;
    gl.drawArrays = drawArrays; gl.drawElements = drawElements; gl.clear = clear;
    if (renderer) renderer.render = render;
  }
}

function verifyDraws(frame, backend, forceSrgb) {
  if (forceSrgb) assert.equal(frame.storage,'SRGB8_ALPHA8');
  const {stats} = frame;
  assert.equal(frame.error, 0, 'The game and target readbacks must finish without GL errors');
  assert.equal(frame.backend, backend);
  assert.equal(stats.gameCanvas, true);
  assert.equal(stats.contexts, 1, 'The harbour may not allocate a second graphics context');
  assert.equal(stats.classic, backend === 'classic');
  if (stats.classic) assert.ok(stats.shared, 'Three must use the exact game canvas and WebGL context');
  assert.equal(stats.extraNative, 0, 'Home pier was submitted a second time outside its owner');
  assert.equal(stats.clearedDuringOwner, 0, 'The dock renderer cleared another scene pass');
  for (const target of ['main','mirror']) {
    const pass = stats.frame[target];
    assert.ok(pass, 'Close berth missing in ' + target);
    assert.ok(pass.rack && pass.expected.length >= 3,'The close berth and its two returned salvage items must join the same scene');
    assert.deepEqual(pass.drawOrder, pass.expected, 'Exactly one actual GL draw per queued object in native order');
    assert.deepEqual([pass.homeDraws,pass.three,pass.threeDraws],
      [1,+stats.classic,stats.classic ? pass.expected.length : 0],'Actual scene submission in ' + target);
    assert.ok(pass.targetOK && pass.viewportOK && pass.depthOK && pass.colorOK, JSON.stringify(pass));
    if (forceSrgb) {
      const storage = pass.storage;
      assert.ok(storage?.sRGB && storage.bound && storage.matches, 'Both port passes need the shared ColorStorage buffer');
      assert.ok(storage.decode > 1 && Math.abs(storage.encode*storage.decode - 1) < 1e-6, JSON.stringify(storage));
    }
    assert.ok(Math.abs(pass.lantern-frame.lantern) < 1e-5, 'Actual harbour shader lost the solar lamp intensity');
    assert.ok(pass.colour.every((channel,i)=>Math.abs(channel-[1,.59,.22][i]) < 1e-5),
      'Home berth must use its warm lamp colour in both passes');
  }
}

function comparePort(native, classic, label) {
  assert.deepEqual([classic.camera,classic.matrix,classic.hour,classic.time,classic.size],
    [native.camera,native.matrix,native.hour,native.time,native.size], label + ' matched simulation and projected camera');
  for (const target of ['main','mirror']) {
    const [a,baseA,b,baseB] = [native.shown,native.hidden,classic.shown,classic.hidden]
      .map(img => Buffer.from(img[target], 'base64'));
    // Compare visible dock contributions, so ocean and sky cannot conceal a
    // missing quay. Ignore changes <5 codes when selecting the geometry mask.
    let union = 0, intersection = 0, colorError = 0;
    for (let i=0; i<a.length; i+=4) {
      const hasDock = (x,y) => Math.max(...[0,1,2].map(c=>Math.abs(x[i+c]-y[i+c]))) >= 5;
      const raw = hasDock(a,baseA), three = hasDock(b,baseB);
      if (!raw && !three) continue;
      union++;
      if (raw && three) intersection++;
      for (let c=0;c<3;c++) colorError += Math.abs(a[i+c]-b[i+c]);
    }
    const coverage = union/(a.length/4), overlap = intersection/union, mae = colorError/(3*union);
    assert.ok(coverage > .003 && overlap > .93 && mae < 2.5, JSON.stringify({label,target,coverage,overlap,mae}));
    console.log(label, target, 'dock pixels', union, 'mask IoU', overlap.toFixed(4), 'RGB MAE', mae.toFixed(3));
  }
}

function failHarbourDraw() {
  const mesh = harbourWorks.home.mesh;
  const buffers = [mesh,...ShoreSalvage.meshes.values()].flatMap(source=>Object.values(source.bufs));
  const render = classicHarbourRenderer.renderer.render, draw = gl.drawArrays;
  let failures = 0, mirror = 0, main = 0;
  const renderer = classicHarbourRenderer.renderer;
  try {
    renderer.render = function() { failures++; throw Error('injected opaque scene failure'); };
    gl.drawArrays = function(...args) {
      if (gl.getParameter(gl.VERTEX_ARRAY_BINDING) === mesh.vao) {
        const target = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
        if (target === RT.mirrorFBO) mirror++;
        if (target === (RT.ms || RT.sceneFBO)) main++;
      }
      return draw.apply(this,args);
    };
    GAME.render();
  } finally { gl.drawArrays = draw; renderer.render = render; }
  const before = S.dist;
  GAME.warm(1); GAME.render();
  return {live:buffers.every(buffer=>gl.isBuffer(buffer)), mirror, main, failures, distance:S.dist-before,
    reason:LoneSailRenderer.fallbackReason, backend:LoneSailRenderer.actual, error:gl.getError(), contexts:gameContexts.size};
}

async function recoverSharedContext(page) {
  let documents = 0;
  page.on('request',r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documents++; });
  const saved = await page.evaluate(async () => {
    await Ledger.change(draft => { draft.coins += 7; });
    const renderer = classicHarbourRenderer.renderer;
    if (!renderer.isWebGLRenderer || renderer.getContext() !== gl) throw Error('Expected active shared Three context');
    window.classicContextLoss = renderer.getContext().getExtension('WEBGL_lose_context');
    const checkpoint = {...voyagePosition(),distance:S.dist,coins:Ledger.state.coins,revision:Ledger.state.revision,origin:performance.timeOrigin};
    classicContextLoss.loseContext();
    return checkpoint;
  });
  await page.locator('#err button').waitFor();
  assert.deepEqual(await page.evaluate(()=>[gl.isContextLost(),runtimeHalted,!!history.state?.loneSailPosition]),
    [true,true,true], 'Losing the real drawing context must pause the voyage and save the boat');
  await Promise.all([page.waitForEvent('load'),page.evaluate(()=>classicContextLoss.restoreContext())]);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded,null,{timeout:90000});
  const restored = await page.evaluate(() => {
    GAME.render();
    return {...voyagePosition(),distance:S.dist,requested:LoneSailRenderer.requested,actual:LoneSailRenderer.actual,
      reason:LoneSailRenderer.fallbackReason,origin:performance.timeOrigin,consumed:!history.state?.loneSailPosition,
      underway,coins:Ledger.state.coins,revision:Ledger.state.revision,contexts:gameContexts.size,
      healthy:gameContexts.has(gl) && !gl.isContextLost() && !runtimeHalted && gl.getError() === 0};
  });
  assert.equal(documents,1,'Physical context restore must cause exactly one fresh game document');
  assert.notEqual(restored.origin,saved.origin);
  assert.deepEqual([restored.requested,restored.actual,restored.reason,restored.underway,restored.consumed,
    restored.contexts,restored.healthy],['classic','legacy','graphics-safe',true,true,1,true]);
  assert.deepEqual([restored.ship,restored.area,restored.coins,restored.revision],
    [saved.ship,saved.area,saved.coins,saved.revision]);
  assert.ok(Math.hypot(restored.x-saved.x,restored.z-saved.z)<4 && Math.abs(restored.distance-saved.distance)<4);
  assert.ok(Math.abs(Math.atan2(Math.sin(restored.heading-saved.heading),Math.cos(restored.heading-saved.heading))) < .06);
  await page.keyboard.down('d');
  try {
    const steering = await page.evaluate(() => {
      const before=S.dist;
      GAME.warm(1); GAME.render();
      return S.dist>before && Math.abs(Boat.rudder)>.1 && !document.querySelector('#err').textContent;
    });
    assert.ok(steering,'The recovered boat must still advance and accept helm input');
  } finally { await page.keyboard.up('d'); }
  console.log('True WebGL context loss recovered classic voyage on graphics-safe native renderer in one reload.');
}

async function entry(browser, base, backend, {failImport=false,forceSrgb=false}={}) {
  const page = await browser.newPage({viewport:{width:480,height:320},deviceScaleFactor:1});
  const errors = [], network = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => network.push(r.url()));
  try {
    await page.addInitScript(seedGame, captureSeed);
    await page.addInitScript(observeContexts,forceSrgb);
    if (failImport) await page.route('**/assets/render/three-classic.*.js', route => route.abort('failed'));
    const url = new URL(base);
    url.search = new URLSearchParams({renderer:backend,seed:String(captureSeed),test:''});
    await page.goto(url.href, {timeout:120000});
    await page.waitForFunction(() => window.GAME && Ledger.loaded || document.querySelector('#err button'),null,{timeout:120000});
    assert.ok(await page.evaluate(() => !!window.GAME), await page.locator('#err').innerText());
    const states = [];
    if (!failImport) {
      await page.evaluate(() => Ledger.change(draft => {draft.salvage.returned.home = ['keepsake','box'];}));
      await page.evaluate(frameHomeLanding);
      for (const hour of [15,1]) {
        // Keep solar state fixed; advance exactly one normal step to update lights and wave motion.
        await page.evaluate(hour => {Weather.paused = true; Weather.hourTgt = null; Weather.hour = hour; GAME.step(1/30);},hour);
        await page.evaluate(settle);
        const frame = await page.evaluate(captureBerth);
        verifyDraws(frame,backend,forceSrgb);
        states.push(frame);
        if (hour === 1) assert.ok(frame.lantern > .8, 'Night berth needs lit dock lamps');
      }
    } else {
      const state = await page.evaluate(() => [LoneSailRenderer.actual,LoneSailRenderer.fallbackReason,gameContexts.size]);
      assert.equal(state[0],'legacy');
      assert.match(state[1],/Three WebGLRenderer/);
      assert.equal(state[2],1);
    }
    await page.setViewportSize({width:540,height:350});
    await page.locator('#launch').click();
    const voyage = await page.evaluate(() => {
      const before = S.dist;
      GAME.warm(4); GAME.render();
      return {underway,advance:S.dist-before,width:RT.w,height:RT.h,backend:LoneSailRenderer.actual,
        error:document.querySelector('#err').textContent,gl:gl.getError(),contexts:gameContexts.size};
    });
    assert.ok(voyage.underway && voyage.advance > .1 && voyage.width > 480 && voyage.height > 320,JSON.stringify(voyage));
    assert.deepEqual([voyage.backend,voyage.error,voyage.gl,voyage.contexts], [failImport?'legacy':backend,'',0,1]);
    if (backend === 'classic' && forceSrgb) {
      await recoverSharedContext(page);
    } else if (backend === 'classic' && !failImport && base.startsWith('http')) {
      const loss = await page.evaluate(failHarbourDraw);
      assert.deepEqual([loss.failures,loss.mirror,loss.main,loss.live,loss.backend,loss.error,loss.contexts],
        [1,1,1,true,'legacy',0,1],'Failed scene must replay into the same frame with live native buffers');
      assert.match(loss.reason,/injected opaque scene failure/);
      assert.ok(loss.distance > .1,'Voyage stopped after switching to native harbour drawing');
    }
    if (base.startsWith('file:')) assert.equal(network.filter(url=>/^https?:/.test(url)).length,0,'Offline entry requested a remote resource');
    assert.deepEqual(errors,[]);
    return states;
  } finally { await page.close(); }
}

async function main() {
  const root = path.resolve(__dirname,'..');
  const bundles = bundleRenderers(root);
  const pages = renderBuild(true, bundles);
  const server = http.createServer((request,response) => {
    const name = new URL(request.url,'http://localhost').pathname.slice(1) || 'index.html';
    if (!pages.has(name)) return response.writeHead(404).end();
    const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.html') ? 'text/html;charset=utf-8' : 'application/octet-stream';
    response.writeHead(200,{'Content-Type':type}).end(pages.get(name));
  });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(),'lonely-sail-classic-'));
  let browser;
  try {
    const [[name,html]] = renderBuild(false,bundles);
    const offline = path.join(tmp,name);
    await fs.writeFile(offline,html);
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const online = 'http://127.0.0.1:' + server.address().port + '/';
    browser = await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
      args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
    if (!process.argv.includes('--recovery-color')) {
      for (const base of [online,pathToFileURL(offline).href]) {
        const native = await entry(browser,base,'legacy'), classic = await entry(browser,base,'classic');
        native.forEach((state,i) => comparePort(state,classic[i],new URL(base).protocol + ' ' + state.hour + 'h'));
      }
      await entry(browser,online,'classic',{failImport:true});
      console.log('Online and offline shared-context harbour, reflection, night lamps, resize, voyage, and module failure passed.');
    }
    const srgb = {forceSrgb:true};
    const native = await entry(browser,online,'legacy',srgb), classic = await entry(browser,online,'classic',srgb);
    native.forEach((state,i) => comparePort(state,classic[i],'SRGB8_ALPHA8 ' + state.hour + 'h'));
    console.log('Both sRGB port passes used the live ColorStorage UBO and matched native dock output.');
  } finally {
    await browser?.close();
    if (server.listening) await new Promise(resolve=>server.close(resolve));
    await fs.rm(tmp,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
