// Exercise the shared-context dock through both shipped entry formats. Run headless only.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {renderBuild} = require('./build-game.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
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

// Manual-frame voyages drive the real coastal survey, mesh upload and scenery callbacks
// even when a software renderer gives the browser almost no idle opportunities.
function observeIdleWork() {
  const jobs=new Map();
  let completed=0;
  const request=window.requestIdleCallback.bind(window), cancel=window.cancelIdleCallback.bind(window);
  window.requestIdleCallback=(work,options)=>{
    const run=deadline=>{jobs.delete(id); work(deadline); completed++;};
    const id=request(run,options);
    jobs.set(id,run);
    return id;
  };
  window.cancelIdleCallback=id=>{jobs.delete(id); cancel(id);};
  window.advanceCoastWork=()=>{
    const end=performance.now()+16;
    const deadline={didTimeout:false,timeRemaining:()=>Math.max(0,end-performance.now())};
    while (jobs.size && deadline.timeRemaining()>0) {
      const [id,work]=jobs.entries().next().value;
      window.cancelIdleCallback(id);
      work(deadline);
    }
    return completed;
  };
}

async function settle() {
  const pending=()=>sailQA.pendingCoastalTiles.size || sailQA.pendingScenery.size || sailQA.pendingGroves.size;
  sailQA.render();
  let lastWork=-1, lastProgress=performance.now();
  do {
    const completed=window.advanceCoastWork();
    if (lastWork!==completed) {
      lastWork=completed;
      lastProgress=performance.now();
    }
    if (!pending() && sailQA.coastMaterials.ready) {
      // Drawing the finished silhouette can request a closer level of detail.
      sailQA.render();
      if (!pending()) return;
      lastProgress=performance.now();
    }
    await new Promise(resolve=>setTimeout(resolve,0));
  } while (performance.now()-lastProgress<40000);
  throw Error('Coast streaming did not settle: '+JSON.stringify({
    tiles:sailQA.pendingCoastalTiles.size, scenery:sailQA.pendingScenery.size, groves:sailQA.pendingGroves.size,
    materials:sailQA.coastMaterials.ready, contexts:[...gameContexts].map(gl=>[gl.canvas.id,gl.isContextLost()]),
    callbacks:lastWork, boot:document.documentElement.dataset.boot, error:document.querySelector('#err').textContent
  }));
}

function captureBerth() {
  const renderer = sailQA.harbourRenderer.renderer;
  const context = renderer.getContext();
  const stats = {isThree:renderer.isWebGLRenderer, shared:context === sailQA.gl && renderer.domElement === sailQA.gl.canvas,
    contexts:gameContexts.size, gameCanvas:gameContexts.has(sailQA.gl) && sailQA.gl.canvas === document.querySelector('#c'),
    frame:{}, outsidePass:0, clearedDuringOwner:0, cast:null};
  const home = sailQA.harbourWorks.home.mesh;
  const original = sailQA.drawHarbourPass, castShadow = sailQA.harbourRenderer.drawShadow;
  const drawArrays = sailQA.gl.drawArrays, drawElements = sailQA.gl.drawElements;
  const clear = sailQA.gl.clear, render = renderer.render;
  let owner = null, cast = null, inThree = false, omit = false, shadowOff = false;

  function record(draw, args) {
    const buffer = sailQA.gl.getVertexAttrib(0, sailQA.gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
    if (owner) {
      const mirror = owner === stats.frame.mirror;
      const i = owner.buffers.indexOf(buffer);
      const program = sailQA.gl.getParameter(sailQA.gl.CURRENT_PROGRAM);
      if (i < 0) {
        if (!inThree || !sailQA.gl.getUniformLocation(program,'sceneStorage'))
          throw Error('Unexpected material or geometry inside the opaque harbour pass');
        owner.cargoDraws++;
        return draw.apply(sailQA.gl,args);
      }
      owner.drawOrder.push(i);
      if (inThree) owner.threeDraws++;
      const pose = sailQA.gl.getUniform(program,sailQA.gl.getUniformLocation(program,'uModel'));
      const recordPose = owner.models[owner.drawOrder.length-1];
      owner.posesOK &&= recordPose.every((value,i)=>Math.abs(pose[i]-value)<1e-5);
      if (buffer !== home.bufs[0]) return draw.apply(sailQA.gl,args);
      owner.homeDraws++;
      const target = sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING);
      const size = mirror ? [sailQA.MirrorView.w, sailQA.MirrorView.h] : [sailQA.RT.w, sailQA.RT.h];
      const viewport = sailQA.gl.getParameter(sailQA.gl.VIEWPORT);
      owner.targetOK &&= target === (mirror ? sailQA.MirrorView.fbo : sailQA.RT.ms || sailQA.RT.sceneFBO);
      owner.viewportOK &&= viewport[0] === 0 && viewport[1] === 0 && viewport[2] === size[0] && viewport[3] === size[1];
      owner.depthOK &&= sailQA.gl.isEnabled(sailQA.gl.DEPTH_TEST) && sailQA.gl.getParameter(sailQA.gl.DEPTH_WRITEMASK);
      owner.colorOK &&= sailQA.gl.getParameter(sailQA.gl.COLOR_WRITEMASK).every(Boolean);
      if (!sailQA.HAS_FLOAT) {
        const block = sailQA.gl.getUniformBlockIndex(program,'ColorStorage');
        if (block === sailQA.gl.INVALID_INDEX) throw Error('Missing active ColorStorage uniform block');
        const binding = sailQA.gl.getActiveUniformBlockParameter(program,block,sailQA.gl.UNIFORM_BLOCK_BINDING);
        const buffer = sailQA.gl.getIndexedParameter(sailQA.gl.UNIFORM_BUFFER_BINDING,binding);
        const previous = sailQA.gl.getParameter(sailQA.gl.COPY_READ_BUFFER_BINDING);
        const values = new Float32Array(4);
        sailQA.gl.bindBuffer(sailQA.gl.COPY_READ_BUFFER,buffer);
        sailQA.gl.getBufferSubData(sailQA.gl.COPY_READ_BUFFER,0,values);
        sailQA.gl.bindBuffer(sailQA.gl.COPY_READ_BUFFER,previous);
        owner.storage = {sRGB:sailQA.gl.getFramebufferAttachmentParameter(sailQA.gl.DRAW_FRAMEBUFFER,sailQA.gl.COLOR_ATTACHMENT0,
          sailQA.gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING) === sailQA.gl.SRGB, bound:binding === sailQA.colorStorageBinding && buffer === sailQA.colorStorage,
          matches:values.every((v,i)=>v === sailQA.storageScale[i]), encode:values[0], decode:values[1]};
      }
      owner.lantern = sailQA.gl.getUniform(program, sailQA.gl.getUniformLocation(program,'uLanternOn'));
      owner.colour = Array.from(sailQA.gl.getUniform(program, sailQA.gl.getUniformLocation(program,'uLanternCol')));
    } else if (cast) {
      // The sun's depth map. Only the pose and the target matter here.
      cast.draws++;
      if (buffer !== home.bufs[0]) return draw.apply(sailQA.gl,args);
      cast.homeDraws++;
      cast.targetOK &&= sailQA.gl.getParameter(sailQA.gl.DRAW_FRAMEBUFFER_BINDING) === sailQA.worksFBO;
      const viewport = sailQA.gl.getParameter(sailQA.gl.VIEWPORT);
      cast.viewportOK &&= viewport[0] === 0 && viewport[1] === 0 && viewport[2] === sailQA.shadowSize && viewport[3] === sailQA.shadowSize;
      cast.depthOK &&= sailQA.gl.isEnabled(sailQA.gl.DEPTH_TEST) && sailQA.gl.getParameter(sailQA.gl.DEPTH_WRITEMASK);
    } else if (buffer === home.bufs[0]) {
      stats.outsidePass++;
    }
    return draw.apply(sailQA.gl, args);
  }

  function readTargets() {
    const canvas = sailQA.gl.canvas;
    const surface = document.createElement('canvas');
    surface.width = canvas.width;
    surface.height = canvas.height;
    const copy = surface.getContext('2d', {willReadFrequently:true});
    copy.drawImage(canvas, 0, 0);
    const main = copy.getImageData(0, 0, canvas.width, canvas.height).data;
    const previous = sailQA.gl.getParameter(sailQA.gl.READ_FRAMEBUFFER_BINDING);
    sailQA.gl.bindFramebuffer(sailQA.gl.READ_FRAMEBUFFER, sailQA.MirrorView.fbo);
    const pixels = sailQA.MirrorView.w * sailQA.MirrorView.h;
    const hdr = sailQA.HAS_FLOAT;
    const mirror = hdr ? new Float32Array(pixels * 4) : new Uint8Array(pixels * 4);
    sailQA.gl.readPixels(0, 0, sailQA.MirrorView.w, sailQA.MirrorView.h, sailQA.gl.RGBA, hdr ? sailQA.gl.FLOAT : sailQA.gl.UNSIGNED_BYTE, mirror);
    sailQA.gl.bindFramebuffer(sailQA.gl.READ_FRAMEBUFFER, previous);
    // The reflection target holds scene-linear RGB in HDR. Compress once to
    // 8-bit for comparison. Alpha remains an independent coverage channel.
    const encoded = hdr ? Uint8Array.from(mirror, (v, i) => i % 4 === 3 ?
      Math.round(255 * Math.min(1, Math.max(0,v))) : Math.round(255 * Math.max(0,v) / (1 + Math.max(0,v)))) : mirror;
    return {main, mirror:encoded};
  }

  function visibleDock(shown, hidden) {
    let count = 0, brightness = 0;
    for (let i=0; i<shown.length; i+=4) {
      if (Math.max(Math.abs(shown[i]-hidden[i]), Math.abs(shown[i+1]-hidden[i+1]),
        Math.abs(shown[i+2]-hidden[i+2])) >= 5) {
        count++;
        brightness += .2126*shown[i] + .7152*shown[i+1] + .0722*shown[i+2];
      }
    }
    return {count, pixels:shown.length/4, luma:count ? brightness/count : 0};
  }

  function castShadowPixels(shown, unshaded) {
    // Pixels the works' own shadow darkens in the final image, and any it lit by mistake.
    let darker = 0, brighter = 0;
    for (let i=0; i<shown.length; i+=4) {
      const luma = k => .2126*k[i] + .7152*k[i+1] + .0722*k[i+2];
      const delta = luma(shown) - luma(unshaded);
      if (delta <= -5) darker++; else if (delta >= 5) brighter++;
    }
    return {darker, brighter, pixels:shown.length/4};
  }

  try {
    sailQA.drawHarbourPass = function(P, objects, pass) {
      if (omit) return original(P,objects.filter(object=>object.mesh !== home),pass);
      const key = pass.mirrored ? 'mirror' : 'main';
      if (stats.frame[key]) throw Error('Submitted the harbour scene twice to the same target');
      owner = stats.frame[key] = {homeDraws:0,three:0,threeDraws:0,cargoDraws:0,drawOrder:[],
        buffers:objects.map(o=>o.mesh.bufs[0]),models:objects.map(o=>o.model),posesOK:true,targetOK:true,viewportOK:true,depthOK:true,colorOK:true};
      // Several transforms can share one attribute buffer.
      owner.expected = owner.buffers.map(buffer=>owner.buffers.indexOf(buffer));
      owner.rack = ['keepsake','box'].every(kind=>objects.some(o=>o.mesh===sailQA.ShoreSalvage.meshes?.get(kind)));
      try { return original(P,objects,pass); } finally { delete owner.buffers; delete owner.models; owner = null; }
    };
    sailQA.gl.drawArrays = function(...args) { return record(drawArrays, args); };
    sailQA.gl.drawElements = function(...args) { return record(drawElements, args); };
    sailQA.gl.clear = function(...args) {
      if (owner) stats.clearedDuringOwner++;
      return clear.apply(sailQA.gl,args);
    };
    sailQA.harbourRenderer.drawShadow = function(options) {
      // An empty cast leaves the layer clear: the frame shows the berth unshaded.
      if (shadowOff) return castShadow.call(this,{...options,objects:[]});
      cast = stats.cast = {draws:0, homeDraws:0, three:0, targetOK:true, viewportOK:true, depthOK:true};
      try { return castShadow.call(this,options); } finally { cast = null; }
    };
    renderer.render = function(...args) {
      if (owner) owner.three++;
      if (cast) cast.three++;
      inThree = true;
      try { return render.apply(this,args); } finally { inThree = false; }
    };
    // The works layer is cached across frames. Each capture casts it afresh.
    const castFrame = () => { sailQA.worksFit.target = null; sailQA.render(); };
    castFrame();
    const shown = readTargets();
    omit = true;
    castFrame();
    const hidden = readTargets();
    // The unshaded frame only feeds the pixel comparison; its passes are not counted again.
    const passes = stats.frame; stats.frame = {};
    omit = false; shadowOff = true;
    castFrame();
    stats.frame = passes;
    const unshaded = readTargets();
    const visible = {main:visibleDock(shown.main,hidden.main),mirror:visibleDock(shown.mirror,hidden.mirror)};
    return {stats, visible, shadow:castShadowPixels(shown.main,unshaded.main), storage:sailQA.COLOR_FORMAT_NAME, error:sailQA.gl.getError(), backend:sailQA.rendererInfo.actual,
      hour:sailQA.Weather.hour, lantern:sailQA.S.lanternOn, sun:sailQA.Sky.sunCol};
  } finally {
    sailQA.drawHarbourPass = original; sailQA.harbourRenderer.drawShadow = castShadow;
    sailQA.gl.drawArrays = drawArrays; sailQA.gl.drawElements = drawElements; sailQA.gl.clear = clear;
    renderer.render = render;
  }
}

function verifyDraws(frame, forceSrgb) {
  if (forceSrgb) assert.equal(frame.storage,'SRGB8_ALPHA8');
  const {stats} = frame;
  assert.equal(frame.error, 0, 'The game and target readbacks must finish without GL errors');
  assert.equal(frame.backend,'three-webgl2');
  assert.equal(stats.gameCanvas, true);
  assert.equal(stats.contexts, 1, 'The harbour may not allocate a second graphics context');
  assert.ok(stats.isThree && stats.shared, 'THREE.WebGLRenderer must own the actual game canvas and context');
  assert.equal(stats.outsidePass, 0, 'Home pier was submitted a second time outside its owner or the sun’s depth map');
  assert.equal(stats.clearedDuringOwner, 0, 'The dock renderer cleared another scene pass');
  if (stats.cast) {
    const cast = stats.cast;
    assert.ok(cast.targetOK && cast.viewportOK && cast.depthOK, 'The works must cast depth into their own shadow layer: ' + JSON.stringify(cast));
    // The berth's instances go in first, then the cargo models on it in a second scene render.
    assert.deepEqual([cast.homeDraws,cast.three],[1,2], 'The home berth and its cargo must each cast exactly once through the scene renderer');
    assert.ok(cast.draws>0, 'The home berth must cast through the scene renderer');
  }
  for (const target of ['main','mirror']) {
    const pass = stats.frame[target];
    const visible = frame.visible[target];
    // A missing berth changes no pixels. At night in the half-size mirror the berth
    // covers about 0.29% of it.
    assert.ok(visible.count/visible.pixels > .002 && visible.luma > 0, 
      'Berth made no visible contribution to ' + target + ' at ' + frame.hour + 'h: ' + JSON.stringify(visible));
    assert.ok(pass, 'Close berth missing in ' + target);
    assert.ok(pass.rack && pass.expected.length >= 3,'The close berth and its two returned salvage items must join the same scene');
    assert.ok(pass.cargoDraws>=7,'The textured berth supplies must draw in '+target);
    assert.ok(pass.posesOK,'The shader must receive each visible prop’s own model transform');
    assert.deepEqual(pass.drawOrder, pass.expected, 'Exactly one actual GL draw per queued object in scene order');
    assert.deepEqual([pass.homeDraws,pass.three,pass.threeDraws],
      [1,1,pass.expected.length],'Actual scene submission in ' + target);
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

async function recoverSharedContext(page) {
  let documents = 0;
  page.on('request',r => { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) documents++; });
  const saved = await page.evaluate(async () => {
    await sailQA.Ledger.change(draft => { draft.coins += 7; });
    const renderer = sailQA.harbourRenderer.renderer;
    if (!renderer.isWebGLRenderer || renderer.getContext() !== sailQA.gl) throw Error('Expected active shared Three context');
    window.contextLoss = renderer.getContext().getExtension('WEBGL_lose_context');
    const checkpoint = {...sailQA.voyagePosition(),distance:sailQA.S.dist,coins:sailQA.Ledger.state.coins,revision:sailQA.Ledger.state.revision,origin:performance.timeOrigin};
    contextLoss.loseContext();
    return checkpoint;
  });
  await page.locator('#err button').waitFor();
  assert.deepEqual(await page.evaluate(()=>[sailQA.gl.isContextLost(),sailQA.runtimeHalted,!!history.state?.loneSailPosition]),
    [true,true,true], 'Losing the real drawing context must pause the voyage and save the boat');
  await Promise.all([page.waitForEvent('load'),page.evaluate(()=>contextLoss.restoreContext())]);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded,null,{timeout:90000});
  const restored = await page.evaluate(() => {
    sailQA.render();
    return {...sailQA.voyagePosition(),distance:sailQA.S.dist,actual:sailQA.rendererInfo.actual,origin:performance.timeOrigin,
      consumed:!history.state?.loneSailPosition, shared:sailQA.harbourRenderer.renderer.getContext()===sailQA.gl,
      reduced:sailQA.graphicsRecoveryMode && sailQA.RT.profile===sailQA.renderProfiles.low && Number.isFinite(sailQA.RT.pixelLimit) && !sailQA.RT.ms,
      underway:sailQA.underway,coins:sailQA.Ledger.state.coins,revision:sailQA.Ledger.state.revision,contexts:gameContexts.size,
      healthy:gameContexts.has(sailQA.gl) && !sailQA.gl.isContextLost() && !sailQA.runtimeHalted && sailQA.gl.getError() === 0};
  });
  assert.equal(documents,1,'Physical context restore must cause exactly one fresh game document');
  assert.notEqual(restored.origin,saved.origin);
  assert.deepEqual([restored.actual,restored.shared,restored.reduced,restored.underway,restored.consumed,
    restored.contexts,restored.healthy],['three-webgl2',true,true,true,true,1,true]);
  assert.deepEqual([restored.ship,restored.area,restored.coins,restored.revision],
    [saved.ship,saved.area,saved.coins,saved.revision]);
  assert.ok(Math.hypot(restored.x-saved.x,restored.z-saved.z)<4 && Math.abs(restored.distance-saved.distance)<4);
  assert.ok(Math.abs(Math.atan2(Math.sin(restored.heading-saved.heading),Math.cos(restored.heading-saved.heading))) < .06);
  await page.keyboard.down('d');
  try {
    const steering = await page.evaluate(() => {
      const before=sailQA.S.dist;
      sailQA.warm(1); sailQA.render();
      return sailQA.S.dist>before && Math.abs(sailQA.Boat.rudder)>.1 && !document.querySelector('#err').textContent;
    });
    assert.ok(steering,'The recovered boat must still advance and accept helm input');
  } finally { await page.keyboard.up('d'); }
  await page.evaluate(frameHomeLanding);
  await page.evaluate(settle);
  await readyCargo(page);
  verifyDraws(await page.evaluate(captureBerth),true);
  console.log('Context loss restored the same Three engine in its reduced graphics profile, including the dock and reflection.');
}

async function readyCargo(page) {
  await page.waitForFunction(()=>{
    sailQA.render();
    return sailQA.harbourRenderer.cargo.assetState==='ready';
  },null,{timeout:45000});
  const names=await page.evaluate(()=>sailQA.harbourRenderer.cargo.models.children.map(node=>node.name).sort());
  assert.deepEqual(names,['交接木箱','抄网','果箱','橡木桶','缆绳','铁箍橡木桶','绳柄船箱'].sort());
}

async function entry(browser, base, forceSrgb=false) {
  const page = await browser.newPage({viewport:{width:480,height:320},deviceScaleFactor:1});
  const errors = [], requests = [];
  page.on('pageerror', error=>errors.push(error.message));
  page.on('request', request=>requests.push({url:request.url(),type:request.resourceType()}));
  try {
    await page.addInitScript(seedGame, captureSeed);
    await page.addInitScript(observeContexts,forceSrgb);
    await page.addInitScript(observeIdleWork);
    const url = new URL(base);
    url.search = new URLSearchParams({seed:String(captureSeed),test:''});
    await page.goto(url.href,{timeout:120000});
    await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded || document.querySelector('#err button'),null,{timeout:120000});
    assert.ok(await page.evaluate(()=>!!window.sailQA?.rendererReady),await page.locator('#err').innerText());

    // Take the helm before fixing the ship clock for the two lighting measurements.
    await waitForVoyageFrame(page);
    await page.locator('#launch').click();
    assert.ok(await page.evaluate(()=>sailQA.underway && !sailQA.harbourPassage));
    await page.evaluate(()=>sailQA.Ledger.change(draft=>{draft.salvage.returned.home=['keepsake','box'];}));
    await page.evaluate(frameHomeLanding);
    const frames = [];
    for (const hour of [15,1]) {
      await page.evaluate(hour=>{sailQA.Weather.paused=true; sailQA.Weather.hourTgt=null; sailQA.Weather.hour=hour; sailQA.step(1/30);},hour);
      await page.evaluate(settle);
      await readyCargo(page);
      const frame = await page.evaluate(captureBerth);
      verifyDraws(frame,forceSrgb);
      frames.push(frame);
      console.log(url.protocol,frame.storage,hour+'h','visible dock pixels',frame.visible.main.count,
        'reflection pixels',frame.visible.mirror.count,'shadowed pixels',frame.shadow.darker);
    }
    const [day,night] = frames;
    assert.deepEqual([day.hour,night.hour],[15,1]);

    assert.ok(night.lantern > .8 && day.lantern < night.lantern, 'Dock lamps must respond to solar time');
    assert.ok(day.visible.main.luma > night.visible.main.luma, 'The lit daytime berth must differ from the night image');

    const scripts = requests.filter(request=>request.type==='script');
    if (url.protocol==='file:') {
      assert.equal(scripts.length,0,'The offline game must embed its entire program');
      assert.ok(requests.every(request=>!/^https?:/.test(request.url)),'Offline entry made an HTTP request');
    } else {
      assert.deepEqual(scripts.map(request=>new URL(request.url).pathname.replace(/[a-f0-9]{16}/,'HASH')),
        ['/game.HASH.js'],'Online entry must load one game program');
    }

    await page.setViewportSize({width:540,height:350});
    await page.waitForFunction(()=>sailQA.RenderResolution.width===innerWidth && performance.now()>=sailQA.RT.settleUntil);
    const voyage = await page.evaluate(()=>{
      const before=sailQA.S.dist;
      sailQA.warm(4); sailQA.render();
      return {underway:sailQA.underway,advance:sailQA.S.dist-before,width:sailQA.RT.w,height:sailQA.RT.h,backend:sailQA.rendererInfo.actual,
        error:document.querySelector('#err').textContent,gl:sailQA.gl.getError(),contexts:gameContexts.size};
    });
    assert.ok(voyage.underway && voyage.advance>.1 && voyage.width>480 && voyage.height>320,JSON.stringify(voyage));
    assert.deepEqual([voyage.backend,voyage.error,voyage.gl,voyage.contexts],['three-webgl2','',0,1]);
    if (forceSrgb) await recoverSharedContext(page);

    // The opening weather of this seed hides the sun. Clear it before asking
    // the works' shadow to show: one frame with the cast, one with the layer empty.
    await page.evaluate(()=>{sailQA.Weather.setOverride(0); sailQA.warm(40);});
    await page.evaluate(hour=>{sailQA.Weather.paused=true; sailQA.Weather.hourTgt=null; sailQA.Weather.hour=hour; sailQA.step(1/30);},15);
    await page.evaluate(frameHomeLanding);
    await page.evaluate(settle);
    await readyCargo(page);
    const lit = await page.evaluate(captureBerth);
    verifyDraws(lit,forceSrgb);
    assert.ok(Math.max(...lit.sun) > 1, 'The cleared afternoon must have a sun: ' + JSON.stringify(lit.sun));
    assert.ok(lit.stats.cast, 'In sunlight the harbour works must cast into the sun’s shadow layer');
    assert.ok(lit.shadow.darker > 60 && lit.shadow.darker > 3*lit.shadow.brighter,
      'The works’ shadow must darken the berth without lighting anything: ' + JSON.stringify(lit.shadow));
    console.log(url.protocol,forceSrgb ? lit.storage : '','clear 15h','shadowed pixels',lit.shadow.darker,'lit by mistake',lit.shadow.brighter);
    assert.deepEqual(errors,[]);
  } finally { await page.close(); }
}

async function main() {
  const group=process.env.SMOKE_GROUP;
  if (group && !['web','offline','srgb-recovery'].includes(group)) throw Error('Unknown SMOKE_GROUP: '+group);
  const pages = renderBuild(true,{diagnostics:true});
  const server = http.createServer((request,response) => {
    const name = new URL(request.url,'http://localhost').pathname.slice(1) || 'index.html';
    if (!pages.has(name)) return response.writeHead(404).end();
    const type = name.endsWith('.js') ? 'text/javascript' : name.endsWith('.html') ? 'text/html;charset=utf-8' : 'application/octet-stream';
    response.writeHead(200,{'Content-Type':type}).end(pages.get(name));
  });
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(),'lonely-sail-harbour-'));
  let browser;
  try {
    const [[name,html]] = renderBuild(false,{diagnostics:true});
    const offline = path.join(tmp,name);
    await fs.writeFile(offline,html);
    await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
    const online = 'http://127.0.0.1:' + server.address().port + '/';
    browser = await launchBrowser();
    if (!group || group==='web') await entry(browser,online);
    if (!group || group==='offline') await entry(browser,pathToFileURL(offline).href);
    if (!group || group==='srgb-recovery') await entry(browser,online,true);
    console.log('Harbour scene passed:',group || 'web, offline and srgb-recovery');
  } finally {
    await browser?.close();
    if (server.listening) await new Promise(resolve=>server.close(resolve));
    await fs.rm(tmp,{recursive:true,force:true});
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
