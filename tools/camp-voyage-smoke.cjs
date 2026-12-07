// Sail the last leg of published route 08 under normal helm and halyard input.
// Only the simulation clock and the previously retained sardine are fixtures.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const http = require('node:http');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');

const shots = process.env.CAMP_QA_DIR;
const entry = '?test&scene=08&seed=154';
const offline = pathToFileURL(path.resolve(process.env.CAMP_TEST_FILE || path.join(__dirname,'../lonelysail.html'))).href;

async function openSite() {
  const files = renderBuild(true);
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
  const gl = new Set(), audio = new Set();
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type,...options) {
    const context = get.call(this,type,...options);
    if (context && type==='webgl2') gl.add(context);
    return context;
  };
  window.AudioContext = new Proxy(window.AudioContext, {construct(target,args,newTarget) {
    const instance = Reflect.construct(target,args,newTarget);
    audio.add(instance);
    return instance;
  }});
  window.campContextCounts = () => [gl.size,audio.size];
}

function tick(page, seconds) {
  return page.evaluate(duration => {
    for(let i=0;i<Math.round(duration*20);i++) GAME.step(.05,0);
    GAME.step(.001);
  },seconds);
}

async function capture(page, name) {
  await page.evaluate(() => {GAME.render(); if(gl.getError()!==gl.NO_ERROR) throw Error('WebGL draw failed');});
  if (shots) await page.screenshot({path:path.join(shots,name+'.png'),scale:'css'});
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
  const press = session?'tap':'click';
  const start = await page.evaluate(() => ({ship:Boat.ship.id,x:Weather.absX(),z:Weather.absZ(),sailed:S.dist}));
  await page.locator('#deck-tools-toggle')[press]();
  await page.locator('#anchor-drop')[press]();
  assert.equal(await page.evaluate(()=>Anchorage.point),null,'The approaching ship is too fast to anchor');
  if (session) await page.locator('#rig-toggle').tap();
  await hold(page,session,'d',8.25);
  await tick(page,7.75);
  await hold(page,session,'s',5.5);
  // Sail down; allow hydrodynamic drag to carry the boat into the sandy berth.
  const leg = await page.evaluate(() => {
    let range,speed,grounded=false;
    for(let i=0;i<1400;i++) {
      const x=Weather.absX()+Math.sin(Boat.heading)*Anchorage.bow;
      const z=Weather.absZ()+Math.cos(Boat.heading)*Anchorage.bow;
      range=Math.hypot(Globe.dx(x+275107.4),z-53682.6);
      speed=Math.hypot(Boat.u,Boat.v);
      grounded ||= Boat.ground>0;
      if(range<4 && speed<=.72 && Boat.area<=.08) break;
      GAME.step(.05,0);
    }
    GAME.step(.001);
    return {range,speed,grounded,sailed:S.dist,area:Boat.area};
  });
  assert.ok(!leg.grounded && leg.range<4 && leg.speed<=.72 && leg.sailed-start.sailed>40,JSON.stringify({start,leg}));
  if (session) await page.locator('#rig-toggle').tap();
  await page.locator('#deck-tools-toggle')[press]();
  await page.locator('#anchor-drop')[press]();
  const anchor = await page.evaluate(()=>Anchorage.point);
  assert.ok(anchor?.kind==='sand' && anchor.depth>8 && anchor.depth<11,JSON.stringify(anchor));
  return {start,anchor,sailed:leg.sailed-start.sailed};
}

async function retainedFish(page) {
  await page.evaluate(async()=>{
    await Ledger.ready;
    const species=Fishing.species.find(f=>f.id==='sardine');
    const fish={species,length:18,weight:.18};
    await FishMarket.recordCatch(FishMarket.receiptPrefix+'camp-voyage-sardine',fish,
      {at:Date.now(),length:18,weight:.18,ground:fishingGroundAt(voyagePosition()).id},true);
  });
  assert.equal(await page.evaluate(()=>Ledger.state.fishMarket.hold.sardine.count),1);
}

async function waitForProps(page) {
  await page.waitForFunction(()=>{
    GAME.render();
    return harbourRenderer.camp.assetState==='ready';
  },undefined,{timeout:25000,polling:100});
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
    const journal={id:VoyageLog.id,started:VoyageLog.started};
    window.campLoss=gl.getExtension('WEBGL_lose_context');
    if(!window.campLoss) throw Error('WEBGL_lose_context is required');
    window.campLoss.loseContext();
    return journal;
  });
  assert.ok(voyage.id && voyage.started);
  await page.waitForFunction(()=>gl.isContextLost() && runtimeHalted);
  await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.evaluate(()=>window.campLoss.restoreContext())]);
  await page.waitForFunction(()=>window.GAME && !!Anchorage.point);
  assert.ok(await page.evaluate(()=>graphicsRecoveryMode && !CampShore.active && !harbourRenderer.camp.active));
  const restored=await page.evaluate(async()=>{
    await Ledger.ready;
    GAME.render(); GAME.step(.02);
    await VoyageLog.flush(true);
    return {id:VoyageLog.id,started:VoyageLog.started,rows:Ledger.state.logbook.voyages.length};
  });
  assert.deepEqual(restored,{...voyage,rows:1},'Recovering graphics ashore must continue the same voyage journal');
}

function locationOnSite(page) {
  return page.evaluate(()=>PineCampSite.local(CampShore.player.x,CampShore.player.z));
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
    const {fire,light,elapsed}=CampLife.sample();
    return {fire,light,elapsed};
  });
}

async function fireCycle(page,press) {
  await page.waitForFunction(()=>{
    GAME.step(.05);
    return Snd.ready && Snd.ctx.state==='running' && CampAudio.visit===CampLife.sample().visit;
  });
  const before=await fireState(page);
  const soundBefore=await page.evaluate(()=>CampAudio.stats().woodEvents);
  await page.locator('#camp-add-wood')[press]();
  await page.evaluate(()=>GAME.step(.05));
  const cold=await fireState(page);
  assert.equal(cold.fire.state,'out');
  assert.equal(cold.fire.feedId,before.fire.feedId+1);
  assert.equal(cold.fire.addedLogs,before.fire.addedLogs+1);
  assert.deepEqual([cold.fire.flame,cold.fire.heat,cold.light.intensity,cold.light.coalHeat],[0,0,0,0]);
  assert.equal(await page.evaluate(()=>CampAudio.stats().woodEvents),soundBefore+1);

  await page.locator('#camp-ignite')[press]();
  assert.ok(await page.evaluate(()=>campHeard.some(cue=>cue.name==='ignite' && cue.sampled)),
    'Starting the fire plays its own recorded action');
  await tick(page,2);
  const lit=await fireState(page);
  assert.equal(lit.fire.state,'small');
  assert.ok(lit.fire.flame>0 && lit.light.intensity>0 && lit.light.coalHeat>0);

  await page.locator('#camp-bank')[press]();
  const banked=await fireState(page);
  assert.equal(banked.fire.state,'embers');
  assert.deepEqual([banked.fire.flame,banked.light.intensity],[0,0]);
  assert.ok(banked.fire.embers>0 && banked.light.coalHeat>0);

  await page.locator('#camp-add-wood')[press]();
  await page.evaluate(()=>GAME.step(.05));
  await tick(page,2);
  const relit=await fireState(page);
  assert.equal(relit.fire.state,'small');
  assert.equal(relit.fire.feedId,banked.fire.feedId+1);
  assert.ok(relit.fire.flame>0 && relit.light.intensity>0);

  await page.locator('#camp-extinguish')[press]();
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

async function cook(page,press) {
  await page.locator('#camp-ignite')[press]();
  await tick(page,.5);
  const before=await page.evaluate(()=>CampLife.sample().fire.feedId);
  await page.locator('#camp-add-wood')[press]();
  await tick(page,2);
  const hot=await page.evaluate(()=>CampLife.sample().fire);
  assert.ok(hot.heat>0 && hot.feedId===before+1);
  await page.locator('#camp-fish').selectOption('sardine');
  await page.locator('#camp-grill')[press]();
  assert.ok(await page.evaluate(()=>campHeard.some(cue=>cue.name==='grillSet' && cue.sampled)),
    'Placing fish on the grill plays its own recorded action');
  await page.evaluate(()=>{
    for(let i=0;i<600 && CampCooking.round.faces[0]<.40;i++) GAME.step(.1,0);
    if(CampCooking.round.faces[0]<.40) throw Error('First side failed to cook');
    GAME.step(.05);
  });
  assert.ok(await page.evaluate(()=>CampAudio.loops.get('sizzle')?.source.buffer===Snd.foley.campSizzle),
    'Fish on the grill plays the sampled sizzle');
  await page.locator('#camp-turn')[press]();
  assert.ok(await page.evaluate(()=>campHeard.some(cue=>cue.name==='grillTurn' && cue.sampled)),
    'Turning the fish plays a distinct recorded action');
  await page.evaluate(()=>{
    for(let i=0;i<600 && byId('camp-serve').disabled;i++) GAME.step(.1,0);
  });
  assert.equal(await page.locator('#camp-serve').isEnabled(),true,'Both sides and the core must cook');
  await page.locator('#camp-serve')[press]();
  await page.waitForFunction(()=>!Ledger.state.fishMarket.hold.sardine && !CampCooking.round);
  await page.waitForFunction(()=>{GAME.step(.05); return !CampAudio.loops.has('sizzle');});
  assert.match(await page.locator('#camp-cook-status').innerText(),/沙丁鱼/);
}

async function fillHearth(page,press) {
  const button=page.locator('#camp-add-wood');
  await button[press]();
  await page.evaluate(()=>GAME.step(.05));
  assert.equal(await button.isDisabled(),true,'A full hearth disables the wood control');
  const full=await fireState(page);
  const audio=await page.evaluate(()=>CampAudio.stats().woodEvents);
  // The action also has to reject stale or duplicate input at the capacity limit.
  assert.equal(await page.evaluate(()=>CampLife.act('add')),false);
  await page.evaluate(()=>GAME.step(.05));
  const rejected=await fireState(page);
  assert.deepEqual([rejected.fire.feedId,rejected.fire.addedLogs],[full.fire.feedId,4]);
  assert.equal(await page.evaluate(()=>CampAudio.stats().woodEvents),audio);
}

async function ashore(page,session,anchor,mode) {
  const press=session?'tap':'click';
  await page.locator('#shore-land')[press]();
  await page.waitForFunction(()=>CampShore.active);
  await tick(page,1);
  await waitForProps(page);
  await capture(page,mode+'-dawn');
  const landing=await locationOnSite(page);
  assert.ok(Math.hypot(landing.u,landing.v)>4,'Arrive on the beach and walk to the hearth');
  assert.equal(await page.evaluate(()=>Snd.actionFoleyReady),true,'Camp sound samples decode');
  assert.equal(await page.evaluate(()=>Snd.detailFoleyReady),true,'Camp detail samples decode');
  await page.evaluate(()=>{
    window.campHeard=[];
    const voice=CampAudio.voice;
    CampAudio.voice=function(name,...args){
      const audio=voice.call(this,name,...args);
      if(audio && !args[0])campHeard.push({name,sampled:audio.source.buffer===Snd.foley[CAMP_SOUNDS[name].recording]});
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
  assert.equal(await page.evaluate(()=>CampLife.inReach()),true);
  await fireCycle(page,press);
  await cook(page,press);
  await fillHearth(page,press);
  await walkTo(page,session,axes,1.3,-3.5);
  await page.evaluate(()=>Weather.jumpHour(22));
  await tick(page,12);
  await capture(page,mode+'-night');
  const flame=await page.evaluate(()=>({fire:CampLife.sample().fire.state,draws:CampFirePass.stats.draws,
    objects:harbourRenderer.camp.drawCounts.main,clock:Weather.hour}));
  assert.ok(flame.draws>0 && flame.objects>0 && flame.clock>21,JSON.stringify(flame));
  await page.locator('#shore-help')[press]();
  const paused=await fireState(page);
  await tick(page,.5);
  assert.equal(await page.evaluate(()=>S.simT),paused.elapsed,'Shoreside help must pause the voyage clock');
  assert.deepEqual(await fireState(page),paused,'Shoreside help must preserve the shared fire and light sample');
  await page.locator('#weather-mode').selectOption({label:'中雨'});
  await page.evaluate(()=>Weather.jumpHour(9));
  await tick(page,30);
  const outside=await page.evaluate(()=>({...CampLife.sample().listener, rain:Weather.cur.rain}));
  assert.ok(outside.roof<.1 && outside.rain>.1,JSON.stringify(outside));
  await walkTo(page,session,axes,-2.1,3.2);
  const inside=await page.evaluate(()=>{
    const sample=CampLife.sample();
    return {weather:sample.weather,listener:sample.listener,seaRain:Weather.cur.rain,seaWind:Weather.cur.wind};
  });
  assert.equal(inside.weather.rain,inside.seaRain);
  assert.equal(inside.weather.wind,inside.seaWind);
  assert.ok(inside.listener.roof>.9 && inside.listener.rain<.12*outside.rain);
  assert.ok(inside.weather.wetCovered<inside.weather.wetOpen && inside.listener.wetness<outside.wetness);
  // Rebase the actual island under a sheltered listener. The drying law and
  // shelter sample must follow simulation time even across this origin change.
  const drying=await page.evaluate(()=>{
    const sample=CampLife.sample(), local=sample.weather, origin=Waves.originX, rain=Weather.cur.rain;
    const open=local.wetOpen, covered=local.wetCovered, fireX=sample.firePoint[0];
    try {
      Weather.cur.rain=0; Waves.originX+=256; CampLife.refresh(12);
      return {open,after:local.wetOpen,covered:local.wetCovered,roof:sample.listener.roof,
        fireDelta:sample.firePoint[0]-fireX,canFeed:CampLife.act('add')};
    } finally {
      Weather.cur.rain=rain; Waves.originX=origin;
      local.wetOpen=open; local.wetCovered=covered; CampLife.refresh(0);
    }
  });
  assert.ok(Math.abs(drying.after-drying.open*Math.exp(-12/180))<1e-10);
  assert.ok(drying.covered<drying.after && drying.roof>.99 && !drying.canFeed);
  assert.equal(drying.fireDelta,-256);
  await page.locator('#shore-seat')[press]();
  assert.equal(await page.evaluate(()=>CampShore.seated),true);
  await capture(page,mode+'-shelter-rain');
  assert.deepEqual(await page.evaluate(()=>Anchorage.point),anchor);
  // Return to morning sailing conditions before weighing. Time and weather run on the same voyage clock ashore.
  await page.locator('#shore-help')[press]();
  await page.locator('#weather-mode').selectOption({label:'晨间薄雾'});
  await tick(page,28);
  for(let i=0;i<22 && await page.evaluate(()=>Anchorage.exposed(Anchorage.point));i++) await tick(page,8);
  return {landing,flame,roof:inside.listener.roof,rain:inside.seaRain};
}

function resources(page) {
  return page.evaluate(()=>{
    const camp=harbourRenderer.camp, fire=CampFirePass.stats, memory=harbourRenderer.renderer.info.memory;
    return {active:CampShore.active,group:camp.group!==null,state:camp.assetState,life:!!CampLife.sample(),
      targets:fire.targets,programs:fire.programs,draws:fire.draws,props:camp.drawCounts.main+camp.drawCounts.mirror,
      geometry:memory.geometries,textures:memory.textures,voices:CampAudio.stats().nodes,contexts:campContextCounts()};
  });
}

async function leave(page,press) {
  await page.locator('#shore-return')[press]();
  await tick(page,.2);
  await page.evaluate(()=>GAME.render());
  await page.waitForFunction(()=>!CampAudio.stats().nodes);
  const stats=await resources(page);
  assert.ok(!stats.active && !stats.life && !stats.group && stats.state==='idle' && !stats.targets && !stats.programs && !stats.voices,JSON.stringify(stats));
  assert.deepEqual(stats.contexts,[1,1]);
  return stats;
}

async function repeatedVisits(page,baseline) {
  for(let n=0;n<20;n++) {
    const ready=await page.evaluate(()=>({ready:!!CampShore.canLand(),idle:CampShore.idle(),
      speed:Math.hypot(Boat.u,Boat.v),range:Math.hypot(Globe.dx(Weather.absX()-Anchorage.point.x),Weather.absZ()-Anchorage.point.z),
      exposed:Anchorage.exposed(Anchorage.point),hidden:byId('shore-land').hidden}));
    assert.ok(ready.ready && !ready.hidden,JSON.stringify({n,ready}));
    const ground=await page.evaluate(()=>({time:S.simT,wet:CampLife.lastGround.open,
      departed:CampLife.lastGround.time,visit:CampLife.visit,rain:Weather.cur.rain}));
    await page.locator('#shore-land').click();
    const entered=await page.evaluate(()=>({visit:CampLife.sample().visit,wet:CampLife.sample().weather.wetOpen}));
    const expected=ground.rain+(ground.wet-ground.rain)*Math.exp(-(ground.time-ground.departed)/(ground.rain>ground.wet?25:180));
    assert.equal(entered.visit,ground.visit+1);
    assert.ok(Math.abs(entered.wet-expected)<1e-10,'A returning visitor inherits and ages the actual ground moisture');
    await tick(page,.1);
    // Alternate a fully rendered fire with an immediate exit during GLTF loading.
    if(n%2===0) {
      await waitForProps(page);
      const axes=await walkingAxes(page,null);
      await walkTo(page,null,axes,1.3,-.8);
      await page.locator('#camp-ignite').click();
      await tick(page,2);
      const active=await page.evaluate(()=>{
        const before=CampFirePass.stats.draws;
        GAME.render();
        const {draws,targets,programs}=CampFirePass.stats;
        return {submissions:draws-before,targets,programs,error:gl.getError()};
      });
      assert.ok(active.submissions>0 && active.targets>0 && active.programs>0 && !active.error,
        `Fire must render before leaving visit ${n+1}: ${JSON.stringify(active)}`);
    }
    const stats=await leave(page,'click');
    assert.deepEqual([stats.geometry,stats.textures],[baseline.geometry,baseline.textures],`Resource count after visit ${n+1}: ${JSON.stringify(stats)}`);
  }
  await tick(page,2);
  await page.evaluate(()=>GAME.render());
  const settled=await resources(page);
  const now=await page.evaluate(()=>{GAME.render();return [CampFirePass.stats.draws,harbourRenderer.camp.drawCounts.main+harbourRenderer.camp.drawCounts.mirror];});
  assert.deepEqual(now,[settled.draws,settled.props],'Released camps make zero offshore render submissions');
}

async function run(browser,site,mobile) {
  const context=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1280,height:720},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,offline:mobile});
  try {
    await context.addInitScript(countContexts);
    const page=await context.newPage(), errors=[],unexpected=[], requests=[];
    page.setDefaultTimeout(8000);
    page.on('pageerror',error=>errors.push(error.message));
    page.on('request',req=>{
      const url=new URL(req.url());
      if(url.protocol==='http:' || url.protocol==='https:') {
        requests.push(url.pathname);
        if(mobile || url.origin!==site.origin) unexpected.push(url.href);
      } else if(url.protocol==='file:' && url.pathname!==new URL(offline).pathname) unexpected.push(url.href);
    });
    const session=mobile?await context.newCDPSession(page):null;
    const mode=mobile?'touch-offline':'desktop-web', press=mobile?'tap':'click';
    await page.goto((mobile?offline:site.origin+'/')+entry);
    await page.waitForFunction(()=>window.GAME,undefined,{timeout:90000});
    await page.evaluate(()=>GAME.render());
    const idle=await resources(page);
    assert.ok(!idle.active && !idle.group && !idle.life && !idle.targets && !idle.programs && !idle.draws && !idle.props && !idle.voices,JSON.stringify(idle));
    await retainedFish(page);
    const leg=await approach(page,session);
    assert.ok(!requests.some(name=>name.endsWith('.glb')),'Passing the island must not fetch the camp model');
    const ashoreResult=await ashore(page,session,leg.anchor,mode);
    const baseline=await leave(page,press);
    if(!mobile) {
      await repeatedVisits(page,baseline);
      await page.route('**/*.glb',route=>route.fulfill({status:404,body:'missing'}));
      await page.locator('#shore-land').click();
      await tick(page,.2);
      await page.waitForFunction(()=>{GAME.render(); return harbourRenderer.camp.assetState==='fallback';});
      assert.ok(await page.evaluate(()=>harbourRenderer.camp.group.children.length>0 && !gl.getError()));
      await capture(page,'desktop-missing-asset');
      await restoreAtAnchor(page);
    }
    const restored=await page.evaluate(()=>({ship:Boat.ship.id,anchor:Anchorage.point}));
    assert.equal(restored.ship,leg.start.ship);
    assert.deepEqual(restored.anchor,leg.anchor);
    await page.locator('#anchor-raise')[press]();
    assert.equal(await page.evaluate(()=>Anchorage.point),null);
    if(mobile) await page.locator('#rig-toggle').tap();
    await hold(page,session,'w',1.8);
    await hold(page,session,'a',1);
    const sailing=await page.evaluate(()=>({area:Boat.area,u:Boat.u,rudder:Boat.rudder,error:gl.getError()}));
    assert.ok(sailing.area>.2 && sailing.u>.05 && sailing.rudder>.15 && !sailing.error,JSON.stringify(sailing));
    assert.deepEqual(errors,[]);
    assert.deepEqual(unexpected,[]);
    if(!mobile) assert.ok(requests.some(name=>name.endsWith('.glb')),'The online voyage must load the local GLB');
    console.log(JSON.stringify({mode,sailed:leg.sailed,depth:leg.anchor.depth,ashore:ashoreResult,sailing,contexts:baseline.contexts,repeatVisits:mobile?0:20}));
  } finally { await context.close(); }
}

async function main() {
  if(shots) await fs.mkdir(shots,{recursive:true});
  const site=await openSite();
  try {
    const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,args:process.platform==='darwin'?['--use-angle=metal']:[]});
    try {await run(browser,site,false); await run(browser,site,true);} finally {await browser.close();}
  } finally {await new Promise(resolve=>site.server.close(resolve));}
}

module.exports={approach,tick,walkingAxes,walkTo,entry,offline};
if(require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
