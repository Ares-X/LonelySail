// Sail the last leg of published route 08 under normal helm and halyard input.
// Clock, retained sardine and timed mail are fixtures. Use the voyage controls for every action.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {renderBuild} = require('./build-game.cjs');

const shots = process.env.CAMP_QA_DIR;
const entry = '?test&scene=08&seed=154';
const offline = pathToFileURL(path.resolve(process.env.CAMP_TEST_FILE || qaGamePath())).href;

async function openSite() {
  const files = renderBuild(true,{diagnostics:true});
  const types = {'.html':'text/html', '.js':'text/javascript', '.png':'image/png', '.webp':'image/webp', '.glb':'model/gltf-binary', '.woff2':'font/woff2'};
  const server = http.createServer((req,res) => {
    const file = new URL(req.url,'http://localhost').pathname.slice(1) || 'index.html';
    const content = files.get(file);
    if (content === undefined) return res.writeHead(404).end();
    res.writeHead(200, {'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(content);
  });
  await new Promise((resolve,reject) => server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:`http://127.0.0.1:${server.address().port}`, server};
}

function countContexts() {
  const gpu = new Set(), audio = new Set();
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type,...options) {
    const context = get.call(this,type,...options);
    if (context && type==='webgpu') gpu.add(context);
    return context;
  };
  window.AudioContext = new Proxy(window.AudioContext, {construct(target,args,newTarget) {
    const instance = Reflect.construct(target,args,newTarget);
    audio.add(instance);
    return instance;
  }});
  window.campContextCounts = () => [gpu.size,audio.size];
}

function countCampModelReads() {
  const campBlobs=new WeakSet();
  const readBlob=Response.prototype.blob;
  const readBytes=Blob.prototype.arrayBuffer;
  let reads=0;
  Response.prototype.blob=async function() {
    const url=this.url;
    const blob=await readBlob.call(this);
    if (url.includes('stone-fire-pit.') || url.startsWith('data:model/gltf-binary;')) {
      const loader=document.querySelector('script[data-models]');
      const campFile=JSON.parse(loader.dataset.models)['assets/camp/stone-fire-pit.glb'];
      if (url===new URL(campFile,document.baseURI).href) campBlobs.add(blob);
    }
    return blob;
  };
  Blob.prototype.arrayBuffer=function() {
    if (campBlobs.has(this)) reads++;
    return readBytes.call(this);
  };
  window.campModelReads=()=>reads;
}

function tick(page, seconds) {
  return page.evaluate(duration => {
    for(let i=0;i<Math.round(duration*20);i++) sailQA.step(.05,0);
    sailQA.step(.001);
  },seconds);
}

async function capture(page, name) {
  await page.evaluate(() => {sailQA.render(); if(sailQA.runtimeHalted) throw Error('The graphics device failed');});
  if (shots) await page.screenshot({path:path.join(shots,name+'.png'),scale:'css'});
}

// A manual voyage can leave the compositor idle between game frames. Use the
// visible hit target, and present newly shown camp controls before touching them.
async function pressControl(page, selector, touchSession, gesture='tap') {
  const hit=await page.waitForFunction(selector=>{
    const button=document.querySelector(selector);
    if (!button || button.disabled) return false;
    button.scrollIntoView({block:'nearest',inline:'nearest'});
    const r=button.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
    if (!r.width || !r.height || !button.contains(document.elementFromPoint(x,y))) return false;
    const hit={x,y,awayX:r.left>40 ? r.left-30 : r.right+30,campButton:button.matches('#shore-controls button'),received:[],events:[]};
    const record=event=>{
      const point=event.changedTouches?.[0] || event;
      hit.events.push({type:event.type,target:event.target.id || event.target.tagName,
        x:Math.round(point.clientX),y:Math.round(point.clientY),time:Math.round(event.timeStamp)});
      if (hit.events.length>12) hit.events.shift();
      if (event.isTrusted && button.contains(event.target)) hit.received.push(event.type);
    };
    const types=['pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel','click'];
    for (const type of types) document.addEventListener(type,record,{capture:true,passive:true});
    hit.stop=()=>{for (const type of types) document.removeEventListener(type,record,true);};
    return hit;
  },selector,{polling:100});
  try {
    const {x,y,awayX,campButton}=await hit.evaluate(({x,y,awayX,campButton})=>({x,y,awayX,campButton}));
    let accepted=['click'];
    if (touchSession) {
      if (campButton) {
        await touchSession.send('Page.captureScreenshot',{fromSurface:true,captureBeyondViewport:false,
          clip:{x:Math.floor(x),y:Math.floor(y),width:1,height:1,scale:1}});
      }
      await touchSession.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});
      if (gesture==='drag-out') await touchSession.send('Input.dispatchTouchEvent',{
        type:'touchMove',touchPoints:[{x:awayX,y,id:1}]});
      const cancelled=gesture==='cancel';
      await touchSession.send('Input.dispatchTouchEvent',{type:cancelled?'touchCancel':'touchEnd',touchPoints:[]});
      if (campButton) {
        accepted=cancelled ? ['touchcancel'] : gesture==='drag-out' ? ['touchend','touchcancel'] : ['touchend','click'];
      }
    } else {
      // Returning aboard reflows the HUD. Resolve the live button after
      // layout settles, then verify that it received a trusted click below.
      await page.locator(selector).click();
    }
    await page.waitForFunction(({hit,accepted})=>accepted.some(type=>hit.received.includes(type)),{hit,accepted},{polling:100});
  } catch (cause) {
    const observation=await hit.evaluate((hit,selector)=>{
      const box=document.querySelector(selector)?.getBoundingClientRect(), view=visualViewport;
      return {x:hit.x,y:hit.y,events:hit.events,box:box?.toJSON(),dpr:devicePixelRatio,
        viewport:{width:view.width,height:view.height,scale:view.scale,left:view.offsetLeft,top:view.offsetTop}};
    },selector);
    throw new Error('Input did not activate '+selector+': '+JSON.stringify(observation),{cause});
  } finally {
    await hit.evaluate(hit=>hit.stop());
    await hit.dispose();
  }
}

async function touchAt(page, session, selector, action) {
  const box = await page.locator(selector).boundingBox();
  assert.ok(box, 'Missing touch control '+selector);
  const point = {x:box.x+box.width*.5,y:box.y+box.height*.5,id:1};
  await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
  try {await action(point,box);}
  finally {await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
}

async function hold(page, session, key, seconds) {
  if (session) {
    const selector = `[data-steer="Key${key.toUpperCase()}"]`;
    await touchAt(page,session,selector,()=>tick(page,seconds));
  } else {
    await page.keyboard.down(key);
    try {await tick(page,seconds);} finally {await page.keyboard.up(key);}
  }
}

async function approach(page, session) {
  await waitForVoyageFrame(page);
  const start = await page.evaluate(() => ({ship:sailQA.Boat.ship.id,x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),sailed:sailQA.S.dist}));
  await pressControl(page,'#deck-tools-toggle',session);
  await pressControl(page,'#anchor-drop',session);
  assert.equal(await page.evaluate(()=>sailQA.Anchorage.point),null,'The approaching ship is too fast to anchor');
  if (session) await pressControl(page,'#rig-toggle',session);
  // Steer for the berth as a player would: turn towards it, drop the sail on the way in,
  // and give a touch of sail only if she stops short.
  const read=()=>page.evaluate(()=>{
    const {Boat,Weather,Globe,Anchorage,S}=sailQA, water=sailQA.PineCampSite.landingWater;
    const x=Globe.dx(water.x-Weather.absX()-Math.sin(Boat.heading)*Anchorage.bow), z=water.z-Weather.absZ()-Math.cos(Boat.heading)*Anchorage.bow;
    const off=Math.atan2(x,z)-Boat.heading;
    return {range:Math.hypot(x,z),off:Math.atan2(Math.sin(off),Math.cos(off)),speed:Math.hypot(Boat.u,Boat.v),
      grounded:Boat.ground>0,sailed:S.dist,area:Boat.area};
  });
  let leg=await read(), grounded=leg.grounded;
  for (let i=0;i<240 && !(leg.range<4 && leg.speed<=.72 && leg.area<=.08);i++) {
    if (leg.range<31 && leg.area>.08) await hold(page,session,'s',.5);
    else if (Math.abs(leg.off)>.12 && leg.range>4) await hold(page,session,leg.off<0 ? 'd' : 'a',.3);
    else if (leg.range>4 && leg.speed<.35 && leg.area<.02) await hold(page,session,'w',.2);
    else await tick(page,.3);
    leg=await read(); grounded ||= leg.grounded;
  }
  leg={...leg,grounded};
  assert.ok(!leg.grounded && leg.range<4 && leg.speed<=.72 && leg.sailed-start.sailed>40,JSON.stringify({start,leg}));
  if (session) await pressControl(page,'#rig-toggle',session);
  else {
    // At the actual sandy berth, change only the direction and height of
    // the swell. Advice and a real attempt must agree before the next step.
    const original=await page.evaluate(()=>{
      const {Waves,Islands,PineCampSite,Anchorage}=sailQA;
      const water=PineCampSite.landingWater, island=Islands.landmarks.find(i=>i.kind==='pines');
      const saved={windAng:Waves.windAng,Hs:Waves.Hs};
      Waves.windAng=Math.atan2(island.x-water.x,island.z-water.z);
      Waves.Hs=1.6;Anchorage.sync();
      return saved;
    });
    assert.match(await page.locator('#shore-approach').innerText(),/浪高 1\.6 米，低于 1\.45 米才能登岸/);
    await pressControl(page,'#deck-tools-toggle');
    await pressControl(page,'#anchor-drop');
    assert.equal(await page.evaluate(()=>sailQA.Anchorage.point),null);
    assert.match(await page.locator('#toast').textContent(),/浪高 1\.6 米，低于 1\.45 米才能在这里抛锚/);
    // A separate watch aboard keeps the landing and rest restrictions.
    await pressControl(page,'#shore-drop');
    assert.ok(await page.evaluate(()=>!!sailQA.Anchorage.point && !sailQA.CampShore.canLand()));
    assert.match(await page.locator('#shore-approach').innerText(),/浪高 1\.6 米，低于 1\.45 米才能登岸/);
    await pressControl(page,'#anchor-rest');
    assert.match(await page.locator('#toast').textContent(),/风浪太大/);
    await pressControl(page,'#anchor-raise');
    await page.evaluate(saved=>{Object.assign(sailQA.Waves,saved);sailQA.Anchorage.sync();},original);
    assert.match(await page.locator('#shore-approach').innerText(),/抛锚，停稳后登岸/);
  }
  await pressControl(page,'#deck-tools-toggle',session);
  await pressControl(page,'#anchor-drop',session);
  const anchor = await page.evaluate(()=>sailQA.Anchorage.point);
  assert.ok(anchor?.kind==='sand' && anchor.depth>8 && anchor.depth<11,JSON.stringify(anchor));
  return {start,anchor,sailed:leg.sailed-start.sailed};
}

async function retainedFish(page) {
  await page.evaluate(async()=>{
    await sailQA.Ledger.ready;
    const species=sailQA.Fishing.species.find(f=>f.id==='sardine');
    const fish={species,length:18,weight:.18};
    await sailQA.FishMarket.recordCatch(sailQA.FishMarket.receiptPrefix+'camp-voyage-sardine',fish,
      {at:Date.now(),length:18,weight:.18,ground:sailQA.fishingGroundAt(sailQA.voyagePosition()).id},true);
  });
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.fishMarket.hold.sardine.count),1);
}

async function waitForProps(page,expected='ready') {
  // One scene submission starts loading the props. Decoding then finishes asynchronously.
  await page.evaluate(()=>sailQA.render());
  await page.waitForFunction(expected=>{
    const state=sailQA.harbourRenderer.camp.assetState;
    if (state==='fallback' && expected==='ready') throw Error('The camp model could not be decoded');
    return state===expected;
  },expected,{polling:100});
}

async function move(page,session,key,seconds,advance=tick) {
  if (!session) {
    await page.keyboard.down(key);
    try {await advance(page,seconds);} finally {await page.keyboard.up(key);}
    return;
  }
  const [x,y]={w:[0,-1],s:[0,1],a:[-1,0],d:[1,0]}[key];
  await touchAt(page,session,'#shore-move',async(point,bounds)=>{
    const radius=Math.min(bounds.width,bounds.height)*.47;
    const tip={...point,x:point.x+x*radius,y:point.y+y*radius};
    await session.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[tip]});
    await advance(page,seconds);
  });
}

async function restoreAtAnchor(page) {
  const voyage=await page.evaluate(()=>{
    const journal={id:sailQA.VoyageLog.id,started:sailQA.VoyageLog.started};
    return journal;
  });
  assert.ok(voyage.id && voyage.started);
  // Crashing the browser's GPU process loses the device; the first loss reloads the page in its safe graphics mode.
  const gpuProcess=await page.context().browser().newBrowserCDPSession();
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded',timeout:60000}),gpuProcess.send('Browser.crashGpuProcess')]);
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>!!sailQA.Anchorage.point,null,{polling:100});
  assert.ok(await page.evaluate(()=>sailQA.graphicsRecoveryMode && !sailQA.CampShore.active && !sailQA.harbourRenderer.camp.active));
  const restored=await page.evaluate(async()=>{
    await sailQA.Ledger.ready;
    sailQA.render(); sailQA.step(.02);
    await sailQA.VoyageLog.flush(true);
    return {id:sailQA.VoyageLog.id,started:sailQA.VoyageLog.started,rows:sailQA.Ledger.state.logbook.voyages.length};
  });
  assert.deepEqual(restored,{...voyage,rows:1},'Recovering graphics ashore must continue the same voyage journal');
}

function locationOnSite(page) {
  return page.evaluate(()=>sailQA.PineCampSite.local(sailQA.CampShore.player.x,sailQA.CampShore.player.z));
}

async function walkingAxes(page,session) {
  const p=await locationOnSite(page);
  await move(page,session,'w',.4);
  const q=await locationOnSite(page);
  await move(page,session,'d',.4);
  const r=await locationOnSite(page);
  const axis=(a,b)=>{
    const u=b.u-a.u, v=b.v-a.v, length=Math.hypot(u,v);
    assert.ok(length>.18,'The player must move under the real movement control');
    return {u:u/length,v:v/length, speed:length/.4};
  };
  return {forward:axis(p,q),right:axis(q,r)};
}

async function walkTo(page,session,axes,u,v,advance=tick) {
  for(let i=0;i<20;i++) {
    const p=await locationOnSite(page), du=u-p.u,dv=v-p.v;
    if(Math.hypot(du,dv)<.45) return p;
    const forward=du*axes.forward.u+dv*axes.forward.v;
    const right=du*axes.right.u+dv*axes.right.v;
    const longitudinal=Math.abs(forward)>Math.abs(right);
    const distance=longitudinal?forward:right;
    const key=longitudinal?(distance>0?'w':'s'):(distance>0?'d':'a');
    await move(page,session,key,Math.min(2,Math.abs(distance)/(longitudinal?axes.forward.speed:axes.right.speed)),advance);
  }
  assert.fail(`Could not walk to ${u},${v} from ${JSON.stringify(await locationOnSite(page))}`);
}

function fireState(page) {
  return page.evaluate(()=>{
    const {fire,light,elapsed}=sailQA.CampLife.sample();
    return {fire,light,elapsed};
  });
}

async function fireCycle(page,session) {
  await page.waitForFunction(()=>{
    sailQA.step(.05);
    return sailQA.Snd.ready && sailQA.Snd.ctx.state==='running' && sailQA.CampAudio.visit===sailQA.CampLife.sample().visit;
  },null,{polling:100});
  const before=await fireState(page);
  const soundBefore=await page.evaluate(()=>sailQA.CampAudio.stats().woodEvents);
  if (session) {
    for (const gesture of ['drag-out','cancel']) {
      await pressControl(page,'#camp-add-wood',session,gesture);
      assert.equal((await fireState(page)).fire.feedId,before.fire.feedId,gesture+' must not add wood');
    }
  }
  await pressControl(page,'#camp-add-wood',session);
  // Allow the browser's delayed compatibility click as well as immediate native
  // events to arrive before checking that one tap produced exactly one log and sound.
  // eslint-disable-next-line no-restricted-syntax -- a duplicate click would arrive late
  if (session) await new Promise(resolve=>setTimeout(resolve,500));
  await page.evaluate(()=>sailQA.step(.05));
  const cold=await fireState(page);
  assert.equal(cold.fire.state,'out');
  assert.equal(cold.fire.feedId,before.fire.feedId+1);
  assert.equal(cold.fire.addedLogs,before.fire.addedLogs+1);
  assert.deepEqual([cold.fire.flame,cold.fire.heat,cold.light.intensity,cold.light.coalHeat],[0,0,0,0]);
  assert.equal(await page.evaluate(()=>sailQA.CampAudio.stats().woodEvents),soundBefore+1);

  await pressControl(page,'#camp-ignite',session);
  assert.ok(await page.evaluate(()=>campHeard.some(cue=>cue.name==='ignite' && cue.sampled)),
    'Starting the fire plays its own recorded action');
  await tick(page,2);
  const lit=await fireState(page);
  assert.equal(lit.fire.state,'small');
  assert.ok(lit.fire.flame>0 && lit.light.intensity>0 && lit.light.coalHeat>0);

  await pressControl(page,'#camp-bank',session);
  const banked=await fireState(page);
  assert.equal(banked.fire.state,'embers');
  assert.deepEqual([banked.fire.flame,banked.light.intensity],[0,0]);
  assert.ok(banked.fire.embers>0 && banked.light.coalHeat>0);

  await pressControl(page,'#camp-add-wood',session);
  await page.evaluate(()=>sailQA.step(.05));
  await tick(page,2);
  const relit=await fireState(page);
  assert.equal(relit.fire.state,'small');
  assert.equal(relit.fire.feedId,banked.fire.feedId+1);
  assert.ok(relit.fire.flame>0 && relit.light.intensity>0);

  await pressControl(page,'#camp-extinguish',session);
  const out=await fireState(page);
  assert.equal(out.fire.state,'out');
  assert.deepEqual([out.fire.flame,out.fire.embers,out.fire.heat,out.light.intensity,out.light.coalHeat],[0,0,0,0,0]);
  assert.ok(out.fire.smoke>0 && out.light.smoke>0);
  await tick(page,6);
  assert.ok((await fireState(page)).fire.smoke<out.fire.smoke);
  const woodTakes=await page.evaluate(()=>campHeard.filter(cue=>cue.name==='wood' || cue.name==='woodB').slice(-2));
  assert.deepEqual(woodTakes.map(cue=>cue.name).sort(),['wood','woodB'],'Adding logs rotates two recordings');
  assert.ok(woodTakes.every(cue=>cue.sampled));
}

async function cook(page,session) {
  await pressControl(page,'#camp-ignite',session);
  await tick(page,.5);
  const before=await page.evaluate(()=>sailQA.CampLife.sample().fire.feedId);
  await pressControl(page,'#camp-add-wood',session);
  await tick(page,2);
  const hot=await page.evaluate(()=>sailQA.CampLife.sample().fire);
  assert.ok(hot.heat>0 && hot.feedId===before+1);
  await page.locator('#camp-fish').selectOption('sardine');
  await pressControl(page,'#camp-grill',session);
  assert.ok(await page.evaluate(()=>[...sailQA.Snd.grill.sources].every(s=>!s.loop && s.buffer.length>0)),
    'Putting the fish down starts a fresh contact at the fire');
  await page.evaluate(()=>{
    for(let i=0;i<600 && sailQA.CampCooking.round.faces[0]<.40;i++) sailQA.step(.1,0);
    if(sailQA.CampCooking.round.faces[0]<.40) throw Error('First side failed to cook');
    sailQA.step(.05);
  });
  await page.evaluate(()=>{window.firstSide=sailQA.Snd.grill;});
  await pressControl(page,'#camp-turn',session);
  assert.ok(await page.evaluate(()=>sailQA.Snd.grill && sailQA.Snd.grill!==firstSide),
    'Turning the fish brings the wet side into contact');
  await page.waitForFunction(()=>firstSide.sources.size===0);
  await page.evaluate(()=>{
    for(let i=0;i<600 && sailQA.byId('camp-serve').disabled;i++) sailQA.step(.1,0);
  });
  assert.equal(await page.locator('#camp-serve').isEnabled(),true,'Both sides and the core must cook');
  await page.evaluate(()=>{window.secondSide=sailQA.Snd.grill;});
  await pressControl(page,'#camp-serve',session);
  await page.waitForFunction(()=>!sailQA.Ledger.state.fishMarket.hold.sardine && !sailQA.CampCooking.round,null,{polling:100});
  await page.waitForFunction(()=>{sailQA.step(.05); return !sailQA.Snd.grill && !secondSide.sources.size;},null,{polling:100});
  assert.match(await page.locator('#camp-cook-status').innerText(),/沙丁鱼/);
}

async function fillHearth(page,session) {
  const button=page.locator('#camp-add-wood');
  const previous=await fireState(page);
  if (session) await pressControl(page,'#camp-add-wood',session);
  else await button.press('Enter');
  await page.evaluate(()=>sailQA.step(.05));
  assert.equal(await button.isDisabled(),true,'A full hearth disables the wood control');
  const full=await fireState(page);
  assert.equal(full.fire.feedId,previous.fire.feedId+1,'One activation must add exactly one log');
  const audio=await page.evaluate(()=>sailQA.CampAudio.stats().woodEvents);
  // The action also has to reject stale or duplicate input at the capacity limit.
  assert.equal(await page.evaluate(()=>sailQA.CampLife.act('add')),false);
  await page.evaluate(()=>sailQA.step(.05));
  const rejected=await fireState(page);
  assert.deepEqual([rejected.fire.feedId,rejected.fire.addedLogs],[full.fire.feedId,4]);
  assert.equal(await page.evaluate(()=>sailQA.CampAudio.stats().woodEvents),audio);
}

async function nightAtHearth(page,session,mode) {
  await page.evaluate(async()=>{
    const {Weather,Ledger,Freight}=sailQA;
    await Ledger.change(account=>{
      account.freight.cargo={id:'camp-mail',owner:Freight.owner,kind:'mail',origin:'home',destination:'cape',
        x:Weather.absX(),z:Weather.absZ(),elapsed:1,condition:1};
    });
    Weather.paused=true; Weather.hour=22.1; Weather.hourTgt=null;
    sailQA.step(.05);
  });
  const read=()=>page.evaluate(()=>{
    const {Weather,S,Freight,CampShore,CampLife,Anchorage}=sailQA;
    return {hour:Weather.hour,weather:S.wt,sim:S.simT,cargo:Freight.current().elapsed,anchor:Anchorage.point,
      seated:CampShore.seated,fire:CampLife.sample().fire.state,fuel:CampLife.sample().fire.fuel};
  });
  const night=await read();
  assert.ok(night.seated && night.fire==='roaring' && night.cargo>0,JSON.stringify(night));
  await capture(page,mode+'-rest-night');
  // Wait for the native close event before opening the confirmation again.
  for (const action of ['cancel','accept']) {
    await pressControl(page,'#camp-rest',session);
    const dialog=page.locator('#decision');
    assert.match(await dialog.locator('#decision-message').textContent(),/在岸边的营地醒来，船仍停在锚位/);
    const result=await dialog.evaluateHandle(d=>({closed:new Promise(resolve=>
      d.addEventListener('close',()=>resolve(d.returnValue),{once:true}))}));
    await dialog.locator('button[value="'+action+'"]').click();
    assert.equal(await result.evaluate(r=>r.closed),action);
    await result.dispose();
    if (action==='cancel') assert.deepEqual(await read(),night);
  }
  const skip=page.locator('#camp-skip');
  assert.ok(await skip.isVisible());
  await tick(page,1);
  assert.deepEqual(await read(),night,'Preview must not advance cargo or spend fuel');
  if (session) await skip.tap();
  else await page.evaluate(()=>{for(let i=0;i<120 && document.getElementById('camp-night').open;i++)sailQA.step(.05);});
  assert.ok(await skip.isHidden());
  assert.ok(await page.evaluate(()=>sailQA.CampLife.sample().light.coalHeat>0 && sailQA.CampLife.sample().light.smoke>0));
  const dawn=await read();
  assert.ok(Math.abs(dawn.weather-night.weather-480)<1e-8);
  assert.deepEqual(dawn,{...night,hour:6.1,weather:dawn.weather,fire:'out',fuel:0});
  assert.equal(await page.evaluate(()=>history.state.loneSailAnchorage.fire.state),dawn.fire);
  await page.waitForFunction(()=>sailQA.Ledger.state.navigation.position?.weatherTime===sailQA.S.wt);
  const checkpoint=await page.evaluate(()=>{
    const {navigation,freight}=sailQA.Ledger.state;
    return {sim:navigation.position.waveTime,weather:navigation.position.weatherTime,cargo:freight.cargo.elapsed};
  });
  assert.deepEqual(checkpoint,{sim:dawn.sim,weather:dawn.weather,cargo:dawn.cargo});
  assert.equal(await page.locator('#camp-rest').isVisible(),true);
  assert.equal(await page.locator('#camp-rest').isDisabled(),true);
  assert.match(await page.locator('#camp-fire-status').textContent(),/先点火/);
  await capture(page,mode+'-rest-dawn');
  console.log('Eight hours by the same fire:',JSON.stringify({night,dawn}));
  await page.evaluate(()=>{sailQA.Weather.paused=false;});
}

async function ashore(page,session,anchor,mode) {
  await pressControl(page,'#shore-land',session);
  await page.waitForFunction(()=>sailQA.CampShore.active,null,{polling:100});
  await tick(page,1);
  await waitForProps(page);
  await capture(page,mode+'-dawn');
  const landing=await locationOnSite(page);
  assert.ok(Math.hypot(landing.u,landing.v)>4,'Arrive on the beach and walk to the hearth');
  assert.equal(await page.evaluate(()=>sailQA.Snd.actionFoleyReady),true,'Camp sound samples decode');
  assert.equal(await page.evaluate(()=>sailQA.Snd.detailFoleyReady),true,'Camp detail samples decode');
  await page.evaluate(()=>{
    window.campHeard=[];
    const voice=sailQA.CampAudio.voice;
    sailQA.CampAudio.voice=function(name,...args){
      const audio=voice.call(this,name,...args);
      if(audio && !args[0])campHeard.push({name,sampled:audio.source.buffer===sailQA.Snd.foley[sailQA.CAMP_SOUNDS[name].recording]});
      return audio;
    };
  });
  const axes=await walkingAxes(page,session);
  await walkTo(page,session,axes,3.8,-2);
  await walkTo(page,session,axes,1.3,-.8);
  const footsteps=await page.evaluate(()=>campHeard.filter(cue=>/step/i.test(cue.name)));
  const steps=footsteps.map(cue=>cue.name);
  assert.ok(steps.some(name=>name.startsWith('sandStep')) && steps.some(name=>name.startsWith('pineStep')),
    'The beach and the pine floor respond with different footsteps: '+steps.join(', '));
  assert.deepEqual([...new Set(steps.map(name=>name.at(-1)))].sort(),['A','B'],'Walking alternates footsteps');
  assert.ok(footsteps.every(step=>step.sampled),'Walking plays the camp recordings');
  await tick(page,.5);
  assert.equal(await page.evaluate(()=>campHeard.filter(cue=>/step/i.test(cue.name)).length),footsteps.length,
    'Stationary sailors make no footsteps');
  assert.equal(await page.evaluate(()=>sailQA.CampLife.inReach()),true);
  assert.equal(await page.locator('#camp-rest').isVisible(),true);
  assert.equal(await page.locator('#camp-rest').isDisabled(),true);
  await fireCycle(page,session);
  await cook(page,session);
  await fillHearth(page,session);
  await walkTo(page,session,axes,1.3,-3.5);
  await page.evaluate(()=>sailQA.Weather.jumpHour(22));
  await tick(page,12);
  await capture(page,mode+'-night');
  const flame=await page.evaluate(()=>({fire:sailQA.CampLife.sample().fire.state,draws:sailQA.CampFirePass.stats.draws,
    objects:sailQA.harbourRenderer.camp.drawCount,clock:sailQA.Weather.hour}));
  assert.ok(flame.draws>0 && flame.objects>0 && flame.clock>21,JSON.stringify(flame));
  await pressControl(page,'#shore-help',session);
  const paused=await fireState(page);
  await tick(page,.5);
  assert.equal(await page.evaluate(()=>sailQA.S.simT),paused.elapsed,'Shoreside help must pause the voyage clock');
  assert.deepEqual(await fireState(page),paused,'Shoreside help must preserve the shared fire and light sample');
  await page.locator('#help-tabs [data-manual=trial]').click();
  await page.locator('#weather-mode').selectOption({label:'中雨'});
  await page.evaluate(()=>sailQA.Weather.jumpHour(9));
  await tick(page,30);
  const outside=await page.evaluate(()=>({...sailQA.CampLife.sample().listener, rain:sailQA.Weather.cur.rain}));
  assert.ok(outside.roof<.1 && outside.rain>.1,JSON.stringify(outside));
  await walkTo(page,session,axes,-2.1,3.2);
  const inside=await page.evaluate(()=>{
    const sample=sailQA.CampLife.sample();
    return {weather:sample.weather,listener:sample.listener,seaRain:sailQA.Weather.cur.rain,seaWind:sailQA.Weather.cur.wind};
  });
  assert.equal(inside.weather.rain,inside.seaRain);
  assert.equal(inside.weather.wind,inside.seaWind);
  assert.ok(inside.listener.roof>.9 && inside.listener.rain<.12*outside.rain);
  assert.ok(inside.weather.wetCovered<inside.weather.wetOpen && inside.listener.wetness<outside.wetness);
  // Rebase the actual island under a sheltered listener. The drying law and
  // shelter sample must follow simulation time even across this origin change.
  const drying=await page.evaluate(()=>{
    const sample=sailQA.CampLife.sample(), local=sample.weather, origin=sailQA.Waves.originX, rain=sailQA.Weather.cur.rain;
    const open=local.wetOpen, covered=local.wetCovered, fireX=sample.firePoint[0];
    try {
      sailQA.Weather.cur.rain=0; sailQA.Waves.originX+=256; sailQA.CampLife.refresh(12);
      return {open,after:local.wetOpen,covered:local.wetCovered,roof:sample.listener.roof,
        fireDelta:sample.firePoint[0]-fireX,canFeed:sailQA.CampLife.act('add')};
    } finally {
      sailQA.Weather.cur.rain=rain; sailQA.Waves.originX=origin;
      local.wetOpen=open; local.wetCovered=covered; sailQA.CampLife.refresh(0);
    }
  });
  assert.ok(Math.abs(drying.after-drying.open*Math.exp(-12/180))<1e-10);
  assert.ok(drying.covered<drying.after && drying.roof>.99 && !drying.canFeed);
  assert.equal(drying.fireDelta,-256);
  const standing=await locationOnSite(page);
  await pressControl(page,'#shore-seat',session);
  await pressControl(page,'#shore-seat',session);
  assert.deepEqual(await locationOnSite(page),standing,'Standing restores a walkable spot outside the bench');
  await pressControl(page,'#shore-seat',session);
  assert.equal(await page.evaluate(()=>sailQA.CampShore.seated),true);
  await capture(page,mode+'-shelter-rain');
  assert.deepEqual(await page.evaluate(()=>sailQA.Anchorage.point),anchor);
  // Return to morning sailing conditions before weighing. Time and weather run on the same voyage clock ashore.
  await pressControl(page,'#shore-help',session);
  await page.locator('#help-tabs [data-manual=trial]').click();
  await page.locator('#weather-mode').selectOption({label:'晨间薄雾'});
  await tick(page,28);
  for(let i=0;i<22 && await page.evaluate(()=>sailQA.Anchorage.exposed(sailQA.Anchorage.point));i++) await tick(page,8);
  await nightAtHearth(page,session,mode);
  return {landing,flame,roof:inside.listener.roof,rain:inside.seaRain};
}

function resources(page) {
  return page.evaluate(()=>{
    const camp=sailQA.harbourRenderer.camp, fire=sailQA.CampFirePass.stats;
    // Count the passes the camp's props took part in: prepare() answers true when it will be drawn.
    if(camp.drawCount===undefined) {
      const prepare=camp.prepare;
      camp.drawCount=0;
      camp.prepare=function(...args){const drawn=prepare.apply(this,args);if(drawn)this.drawCount++;return drawn;};
    }
    return {active:sailQA.CampShore.active,group:camp.group!==null,state:camp.assetState,life:!!sailQA.CampLife.sample(),
      targets:fire.targets,draws:fire.draws,props:camp.drawCount,voices:sailQA.CampAudio.stats().nodes,contexts:campContextCounts()};
  });
}

async function leave(page,session) {
  await pressControl(page,'#shore-return',session);
  await tick(page,.2);
  await page.evaluate(()=>sailQA.render());
  await page.waitForFunction(()=>!sailQA.CampAudio.stats().nodes,null,{polling:100});
  const stats=await resources(page);
  assert.equal(await page.locator('html[data-ashore]').count(),0,'Returning to the boat closes the shore controls');
  assert.ok(!stats.active && !stats.life && !stats.group && stats.state==='idle' && !stats.targets && !stats.voices,JSON.stringify(stats));
  assert.deepEqual(stats.contexts,[1,1]);
  return stats;
}

async function repeatedVisits(page) {
  // Counts must match the baseline after every visit, so a leak shows on the first.
  for(let n=0;n<4;n++) {
    const ready=await page.evaluate(()=>({ready:!!sailQA.CampShore.canLand(),idle:sailQA.CampShore.idle(),
      speed:Math.hypot(sailQA.Boat.u,sailQA.Boat.v),range:Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-sailQA.Anchorage.point.x),sailQA.Weather.absZ()-sailQA.Anchorage.point.z),
      exposed:sailQA.Anchorage.exposed(sailQA.Anchorage.point),hidden:sailQA.byId('shore-land').hidden}));
    assert.ok(ready.ready && !ready.hidden,JSON.stringify({n,ready}));
    const ground=await page.evaluate(()=>({time:sailQA.S.simT,wet:sailQA.CampLife.lastGround.open,
      departed:sailQA.CampLife.lastGround.time,visit:sailQA.CampLife.visit,rain:sailQA.Weather.cur.rain}));
    await pressControl(page,'#shore-land');
    const hearth=(await fireState(page)).fire;
    if (n===0) assert.deepEqual([hearth.state,hearth.fuel],['out',0]);
    else assert.ok(hearth.state==='small' && hearth.fuel>0 && hearth.fuel<.12,JSON.stringify(hearth));
    const entered=await page.evaluate(()=>({visit:sailQA.CampLife.sample().visit,wet:sailQA.CampLife.sample().weather.wetOpen}));
    const expected=ground.rain+(ground.wet-ground.rain)*Math.exp(-(ground.time-ground.departed)/(ground.rain>ground.wet?25:180));
    assert.equal(entered.visit,ground.visit+1);
    assert.ok(Math.abs(entered.wet-expected)<1e-10,'A returning visitor inherits and ages the actual ground moisture');
    await tick(page,.1);
    // Alternate a fully rendered fire with an immediate exit during GLTF loading.
    if(n%2===0) {
      await waitForProps(page);
      const axes=await walkingAxes(page,null);
      await walkTo(page,null,axes,1.3,-.8);
      if (n===0) await pressControl(page,'#camp-ignite');
      await tick(page,2);
      const active=await page.evaluate(()=>{
        const before=sailQA.CampFirePass.stats.draws;
        sailQA.render();
        const {draws,targets}=sailQA.CampFirePass.stats;
        return {submissions:draws-before,targets};
      });
      assert.ok(active.submissions>0 && active.targets>0,
        `Fire must render before leaving visit ${n+1}: ${JSON.stringify(active)}`);
    }
    await leave(page);
  }
  await tick(page,2);
  await page.evaluate(()=>sailQA.render());
  const settled=await resources(page);
  const now=await page.evaluate(()=>{sailQA.render();return [sailQA.CampFirePass.stats.draws,sailQA.harbourRenderer.camp.drawCount];});
  assert.deepEqual(now,[settled.draws,settled.props],'Released camps make zero offshore render submissions');
}

async function run(browser,site,mobile) {
  // The desktop resource-lifecycle check can draw fewer backing pixels in CI.
  // Keep at least one device pixel per CSS pixel for Chromium's mobile touch targeting.
  const deviceScaleFactor=!mobile && process.env.CI && !shots ? .5 : 1;
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},deviceScaleFactor,isMobile:mobile,hasTouch:mobile,offline:mobile});
  try {
    await context.addInitScript(countContexts);
    await context.addInitScript(countCampModelReads);
    const page=await context.newPage(), errors=[],unexpected=[], requests=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{
      const url=new URL(req.url());
      if(url.protocol==='http:' || url.protocol==='https:') {
        requests.push(url.pathname);
        if(mobile || url.origin!==site.origin) unexpected.push(url.href);
      } else if(url.protocol==='file:' && url.pathname!==new URL(offline).pathname) unexpected.push(url.href);
    });
    const session=mobile?await context.newCDPSession(page):null;
    const mode=mobile?'touch-offline':'desktop-web';
    const progress=step=>{ if (!mobile && process.env.CI) console.log(`camp-voyage ${mode}: ${step}`); };
    progress('loading voyage');
    await page.goto((mobile?offline:site.origin+'/')+entry,{waitUntil:'commit'});
    await waitForVoyageFrame(page);
    const campRequests=()=>requests.filter(name=>/^\/assets\/camp\/stone-fire-pit\.[a-f0-9]{16}\.glb$/.test(name)).length;
    const campModelReads=()=>page.evaluate(()=>window.campModelReads());
    assert.equal(await campModelReads(),0,'The helm does not wait for camp model decoding');
    const idle=await resources(page);
    assert.ok(!idle.active && !idle.group && !idle.life && !idle.targets && !idle.draws && !idle.props && !idle.voices,JSON.stringify(idle));
    await retainedFish(page);
    const leg=await approach(page,session);
    assert.equal(await campModelReads(),0,'Approaching the island does not decode its camp model');
    progress('approached island');
    const ashoreResult=await ashore(page,session,leg.anchor,mode);
    assert.ok(await campModelReads()>0,'First landing decodes the retained camp model');
    assert.equal(campRequests(),mobile?0:1,'First landing uses the embedded or once-downloaded model');
    const baseline=await leave(page,session);
    if(!mobile) {
      progress('first visit complete; starting repeat visits');
      await repeatedVisits(page);
      progress('repeat visits complete; checking model fallback');
      assert.equal(campRequests(),1,'Repeated visits must reuse the retained model bytes');
      // Simulate a read failure after the voyage has already retained and used the file.
      await page.evaluate(async()=>{
        const file=await window.LoneSailCover.readAssetFile('assets/camp/stone-fire-pit.glb');
        file.arrayBuffer=async function() {
          delete this.arrayBuffer;
          throw new DOMException('Unreadable camp fixture','NotReadableError');
        };
      });
      await pressControl(page,'#shore-land');
      await tick(page,.2);
      await waitForProps(page,'fallback');
      assert.ok(await page.evaluate(()=>sailQA.harbourRenderer.camp.group.children.length>0));
      await capture(page,'desktop-missing-asset');
      const burning=(await fireState(page)).fire;
      await restoreAtAnchor(page);
      await pressControl(page,'#shore-land');
      const resumed=(await fireState(page)).fire;
      assert.equal(resumed.state,'small');
      assert.ok(Math.abs(resumed.fuel-burning.fuel)<.001,'Reload must retain the burning logs');
      await pressControl(page,'#shore-return');
    }
    const restored=await page.evaluate(()=>({ship:sailQA.Boat.ship.id,anchor:sailQA.Anchorage.point}));
    assert.equal(restored.ship,leg.start.ship);
    assert.deepEqual(restored.anchor,leg.anchor);
    await pressControl(page,'#anchor-raise',session);
    assert.equal(await page.evaluate(()=>sailQA.Anchorage.point),null);
    if(mobile) {
      await pressControl(page,'#rig-toggle',session);
      assert.equal(await page.locator('#rig-toggle').getAttribute('aria-expanded'),'true');
      assert.ok(await page.locator('#rig-controls').isVisible());
    }
    // At dawn the wind has shifted. Hoist the full sail before steering.
    await hold(page,session,'w',3.2);
    await hold(page,session,'a',1);
    const sailing=await page.evaluate(()=>({area:sailQA.Boat.area,u:sailQA.Boat.u,rudder:sailQA.Boat.rudder,halted:sailQA.runtimeHalted}));
    assert.ok(sailing.area>.2 && sailing.u>.05 && sailing.rudder>.15 && !sailing.halted,JSON.stringify(sailing));
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    if(!mobile) assert.ok(requests.some(name=>name.endsWith('.glb')),'The online voyage must load the local GLB');
    console.log(JSON.stringify({mode,sailed:leg.sailed,depth:leg.anchor.depth,ashore:ashoreResult,sailing,contexts:baseline.contexts,repeatVisits:mobile?0:4}));
  } finally { await context.close(); }
}

async function main() {
  const group=process.env.SMOKE_GROUP;
  if (group && !['desktop-web','touch-offline'].includes(group)) throw new Error('Unknown camp voyage SMOKE_GROUP: '+group);
  if(shots) await fs.mkdir(shots,{recursive:true});
  const site=await openSite();
  try {
    const browser=await launchBrowser();
    try {
      if (!group || group==='desktop-web') await run(browser,site,false);
      if (!group || group==='touch-offline') await run(browser,site,true);
    } finally { await browser.close(); }
  } finally {await new Promise(resolve=>site.server.close(resolve));}
}

module.exports={approach,tick,walkingAxes,walkTo,entry,offline};
if(require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
