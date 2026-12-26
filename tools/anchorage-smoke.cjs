/* Use the in-game cockpit to drop, sleep, fish and raise. The test clock makes the
   swing, world wrap and mission timing deterministic without changing input. */
'use strict';
const {qaGameURL} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const {defaultBrowserArgs, runBrowserSmoke} = require('./browser.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const game=qaGameURL(process.argv[2]);
const scene='?test&scene=fishing-ledge&seed=154';

async function boot(page,query=scene) {
  await page.goto(game+query);
  await page.waitForFunction(()=>window.sailQA?.rendererReady,undefined,{timeout:90000});
  await page.evaluate(()=>sailQA.render());
}
async function drop(page,touch=false) {
  const act=touch?'tap':'click';
  await page.locator('#deck-tools-toggle')[act]();
  await page.locator('#anchor-drop')[act]();
}
function state() {
  return {point:sailQA.Anchorage.point,x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),h:sailQA.Boat.heading,
    area:sailQA.Boat.area,ship:sailQA.Boat.ship.id,sim:sailQA.S.simT,air:sailQA.S.wt,clock:sailQA.Weather.hour,
    target:sailQA.Weather.hourTgt,cargo:sailQA.Freight.current()?.elapsed,toast:sailQA.byId('toast').textContent};
}
async function continueAtAnchor(page) {
  await boot(page,scene+'&voyage=free');
  await drop(page);
  const saved=await page.evaluate(async()=>{
    await sailQA.VoyageSurvival.checkpoint(true);
    return sailQA.Anchorage.point;
  });
  assert.ok(saved);
  // Continue in another history entry, as when leaving via the start page.
  await boot(page,'?test&seed=154');
  await Promise.all([page.waitForEvent('load'),page.locator('#free-mode').click()]);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  await page.evaluate(()=>sailQA.render());
  await page.locator('#anchor-raise').waitFor({timeout:10000});
  await page.evaluate(()=>{sailQA.warm(1);sailQA.render();});
  const restored=await page.evaluate(state);
  assert.deepEqual(restored.point,saved);
  assert.equal(restored.area,0);
  assert.ok(await page.evaluate(()=>sailQA.Ledger.state.navigation.position.anchorage));
  await page.locator('#anchor-raise').click();
  await page.waitForFunction(()=>!sailQA.Ledger.state.navigation.position?.anchorage);
}
async function upwindDeparture(page) {
  for (const preset of ['standard','casual','pro']) for (const side of ['a','d']) {
    await boot(page,scene+'&voyage=free');
    await page.selectOption('#assist-preset',preset,{force:true});
    await page.evaluate(()=>{sailQA.Boat.heading=sailQA.Waves.windAng+Math.PI;});
    await drop(page);
    await page.evaluate(()=>{sailQA.warm(.4); sailQA.render();});
    await page.locator('#anchor-raise').click();
    await page.keyboard.down(side);
    const result=await page.evaluate(()=>{
      const {Boat:b,Waves:w}=sailQA;
      let backed=false;
      for (let i=0;i<1200;i++){
        sailQA.step(1/60);
        backed ||= !!b.aback && b.area>.3;
        if (Math.abs(sailQA.angWrap(b.heading-w.windAng-Math.PI))>1.2) break;
      }
      return {backed,area:b.area,speed:b.u,angle:sailQA.angWrap(b.heading-w.windAng-Math.PI)};
    });
    await page.keyboard.up(side);
    if (preset==='pro') assert.equal(result.area,0);
    else {
      assert.ok(result.backed && result.speed>0 && (side==='a'?1:-1)*result.angle>.6,
        JSON.stringify({preset,side,...result}));
    }
  }
}

async function anchorLanguage(page,point) {
  const card=page.locator('#anchor-watch'), holding=page.locator('#anchor-holding');
  const water=await page.evaluate(()=>[sailQA.Tide.level,sailQA.Tide.lowest(25)]);
  const [depth,low]=water.map(tide=>(point.depth+tide).toFixed(1));
  assert.equal(await holding.textContent(),`锚泊中 · 水深 ${depth} 米，低潮 ${low} 米 · 砂砾底`);
  async function choose(language) {
    await page.keyboard.press('h');
    await page.locator('#help button[data-manual="settings"]').click();
    const before=await page.evaluate(state);
    await page.locator('#game-language').selectOption(language);
    const after=await page.evaluate(state);
    for (const key of ['point','clock','sim','cargo']) assert.deepEqual(after[key],before[key],key);
    assert.equal(await card.getAttribute('lang'),language==='en'?'en':'zh-Hans');
    assert.equal(await holding.textContent(),language==='en'?`At anchor · ${depth} m deep, ${low} m at low tide · Sand and gravel`:`锚泊中 · 水深 ${depth} 米，低潮 ${low} 米 · 砂砾底`);
    await page.keyboard.press('Escape');
  }
  await choose('en');
  assert.equal(await card.getAttribute('aria-label'),'Anchorage');
  assert.equal(await card.getByRole('button',{name:'Weigh anchor'}).isVisible(),true);
  await card.getByRole('button',{name:'Rest until dawn'}).click();
  const dialog=page.getByRole('dialog',{name:'Rest until dawn'}), message=dialog.locator('#decision-message');
  assert.equal(await dialog.getAttribute('lang'),'en');
  assert.match(await message.textContent(),/wake aboard, still at anchor/);
  assert.match(await message.textContent(),/Resting doesn’t count toward freight deadlines/);
  assert.equal(await dialog.getByRole('button',{name:'Rest',exact:true}).isVisible(),true);
  await dialog.evaluate(node=>node.addEventListener('close',()=>{node.dataset.anchorSmokeClosed='';},{once:true}));
  await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('#decision[data-anchor-smoke-closed]').waitFor({state:'attached'});
  assert.equal(await page.locator('#decision').getAttribute('lang'),null);
  await choose('zh');
  assert.equal(await card.getAttribute('aria-label'),'锚泊');
}

// A light northbound drift through the gravel apron at the cape. Check the
// warning against actual keel contact, then repeat and use the offered anchor.
async function driftingAngler(page) {
  for (const dropAnchor of [false,true]) {
    await boot(page,'?test&voyage=free&seed=1');
    await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    if(!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
    await page.evaluate(()=>{
      const {Waves,Weather,S,Islands}=sailQA;
      Waves.A.fill(0);Waves.Q.fill(0);Waves.shape.fill(0);Waves.surge=null;
      Waves.Hs=Waves.windSeaHeight=Waves.setBound=0;
      Waves.setSea=()=>{Waves.windAng=0; Weather.cur.wind=4;S.gust.k=1;S.gust.dir=0;};
      Waves.setSea();Waves.stormEncounter=()=>null;
      const cape=Islands.landmarks.find(i=>i.kind==='lighthouse');
      sailQA.returnToVoyage({...sailQA.voyagePosition(),x:cape.x,z:cape.z-116,
        heading:0,u:.55,v:0,area:0,autoTrim:true});
      Islands.timer=0; Islands.update(0); sailQA.step(.02); sailQA.render();
    });
    await page.keyboard.press('f');
    const lead=await page.evaluate(drop=>{
      let warned=null;
      for(let t=0;t<75;t+=.25){
        for(let i=0;i<15;i++)sailQA.step(1/60,i===14?.25:0);
        if (!document.getElementById('shoal-watch').hidden) warned??=t;
        if (drop && warned!==null && !document.getElementById('fish-anchor').hidden) return t;
        if (sailQA.Boat.shoal) return warned===null ? null : t-warned;
      }
      return null;
    },dropAnchor);
    assert.notEqual(lead,null);
    if(dropAnchor){
      await page.locator('#fish-anchor').click();
      assert.ok(await page.evaluate(()=>!!sailQA.Anchorage.point && sailQA.Fishing.phase==='off'));
    }else{
      assert.ok(lead>=20,'seconds of drift warning: '+lead);
      await page.keyboard.press('f');
      await page.evaluate(()=>sailQA.Chart.select(sailQA.HARBOURS.find(port=>port.id==='home')));
      await page.keyboard.down('z');
      const {elapsed,clearing}=await page.evaluate(()=>{
        let clearing;
        for(let i=1;i<=1200;i++){
          sailQA.step(.1,0);
          if(!sailQA.Boat.shoal)return {elapsed:i/10,clearing};
          if(!clearing && sailQA.Boat.shoal.clear>0){
            sailQA.Chart.updateRoute();
            clearing=sailQA.byId('route').textContent;
          }
        }
        return {elapsed:null,clearing};
      });
      await page.keyboard.up('z');
      assert.ok(elapsed && elapsed<=120,'push-off seconds: '+elapsed);
      assert.match(clearing,/已离滩/);
      await page.evaluate(()=>{sailQA.step(.05);sailQA.Chart.updateRoute();});
      assert.equal(await page.evaluate(()=>sailQA.Chart.pilotage().offing),true);
      assert.doesNotMatch(await page.locator('#route').innerText(),/正在撑篙/);
      await page.keyboard.press('g');await page.locator('#passage-start').click();
      await page.evaluate(()=>{sailQA.step(.05);sailQA.Chart.updateRoute();});
      assert.match(await page.locator('#route').innerText(),/正在撑篙/);
      console.log('Shoal warning and push-off (s)',lead,elapsed);
    }
  }
}

async function desktop(page) {
  await boot(page);
  await page.evaluate(()=>sailQA.Ledger.change(account=>{
    account.freight.cargo={id:'anchorage-smoke',owner:sailQA.Freight.owner,kind:'mail',origin:'home',destination:'cape',
      x:sailQA.Weather.absX(),z:sailQA.Weather.absZ(),elapsed:0,condition:1};
  }));
  // Open on a broad reach so the departure check measures sailing with
  // the swell, independent of the fishing viewpoint's compass course.
  await page.evaluate(()=>{sailQA.Boat.heading=sailQA.Waves.windAng+Math.PI/4;});
  await drop(page);
  const saved=await page.evaluate(state);
  assert.equal(saved.point.kind,'sand');
  assert.ok(saved.point.depth>2 && saved.point.depth<18);
  assert.equal(await page.locator('#anchor-watch').isVisible(),true);
  await anchorLanguage(page,saved.point);
  const controls=await page.evaluate(()=>{
    sailQA.manualPace.fast=true;
    const before=sailQA.S.simT;
    sailQA.advanceFrame(.12);
    return {pace:sailQA.manualPace.available(),delta:sailQA.S.simT-before,trial:sailQA.SailTrial.start()};
  });
  assert.equal(controls.pace,false);
  assert.ok(Math.abs(controls.delta-.12)<1e-8);
  assert.match(controls.trial,/先起锚/);
  await page.evaluate(()=>sailQA.PassagePilot.start(null));
  assert.equal(await page.evaluate(()=>sailQA.PassagePilot.target),null);
  await page.keyboard.down('w');
  await page.evaluate(()=>sailQA.warm(.6));
  await page.keyboard.up('w');
  assert.equal(await page.evaluate(()=>sailQA.Boat.area),0,'the sail must stay furled at anchor');

  // Keep normal waves and yaw while preventing the dug-in anchor from drifting.
  const moving=await page.evaluate(()=>{
    const {Boat,Anchorage,Globe,Waves,Weather}=sailQA;
    const a=Anchorage.point, bow=Anchorage.bow, reach=a.radius-bow;
    // Begin with the bow 5 cm inside the slack circle, drifting across it.
    // A stationary drop can leave the rode unloaded for the full 15 seconds.
    const fx=Math.sin(Boat.heading),fz=Math.cos(Boat.heading),side=reach-.05;
    Boat.x=Globe.dx(a.x-Waves.originX)-fx*bow-fz*side;
    Boat.z=a.z-Waves.originZ-fz*bow+fx*side;
    Boat.u=0; Boat.v=-.4;
    const x=Weather.absX(),z=Weather.absZ(),heading=Boat.heading;
    let span=0,peak=0,turn=0,yMin=Boat.y,yMax=Boat.y;
    for(let i=0;i<300;i++){
      sailQA.step(.05,0);
      const dx=Globe.dx(Weather.absX()-a.x),dz=Weather.absZ()-a.z;
      peak=Math.max(peak,Math.hypot(dx,dz));
      span=Math.max(span,Math.hypot(dx+Math.sin(Boat.heading)*bow,dz+Math.cos(Boat.heading)*bow));
      yMin=Math.min(yMin,Boat.y); yMax=Math.max(yMax,Boat.y);
      turn=Math.max(turn,Math.abs(sailQA.angWrap(Boat.heading-heading)));
    }
    return {peak, span, reach, limit:a.radius, heave:yMax-yMin, turn,
      separation:Math.hypot(Globe.dx(Weather.absX()-x),Weather.absZ()-z)};
  });
  assert.ok(moving.span>moving.reach && moving.span<moving.reach+.5,JSON.stringify(moving));
  assert.ok(moving.peak<moving.limit+.5 && moving.heave>.02 && moving.turn>.03 && moving.separation>.1,JSON.stringify(moving));

  // A dialog holds it just like existing harbour and manual modals.
  await page.locator('#anchor-rest').click();
  assert.match(await page.locator('#decision-message').textContent(),/在船上醒来，船仍停在锚位/);
  const beforeDialog=await page.evaluate(()=>sailQA.S.simT);
  await page.evaluate(()=>sailQA.step(.1));
  assert.equal(await page.evaluate(()=>sailQA.S.simT),beforeDialog);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  assert.notEqual((await page.evaluate(state)).clock,6.1);

  const beforeRest=await page.evaluate(state);
  await page.locator('#anchor-rest').click();
  await page.locator('#decision-accept').click();
  await page.waitForFunction(()=>sailQA.Weather.hour===6.1);
  const dawn=await page.evaluate(state);
  assert.equal(dawn.target,null);
  assert.equal(dawn.sim,beforeRest.sim);
  assert.ok(beforeRest.cargo>0 && dawn.cargo===beforeRest.cargo);
  assert.ok(dawn.air>beforeRest.air && dawn.x===beforeRest.x && dawn.z===beforeRest.z);

  await page.keyboard.press('f');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
  await page.locator('#fish-sound').click();
  await page.evaluate(()=>sailQA.warm(.75));
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'sound');
  assert.ok(await page.evaluate(()=>!!sailQA.Anchorage.point));
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'off');

  const voyage=await page.evaluate(async()=>{
    sailQA.render(); sailQA.step(.02);
    await sailQA.VoyageLog.flush(true);
    return {id:sailQA.VoyageLog.id,started:sailQA.VoyageLog.started};
  });
  assert.ok(voyage.id && voyage.started);
  // A wave can put the ship outside its validated swing at the instant the
  // page checkpoints. Reopening must use the last valid pose at this berth.
  const excursion=await page.evaluate(()=>{
    sailQA.Anchorage.save();
    const safe=history.state.loneSailAnchorage.position;
    sailQA.Boat.x+=sailQA.Anchorage.point.radius*3;
    const displaced=sailQA.Weather.absX();
    const kept=sailQA.Anchorage.save() && history.state.loneSailAnchorage.position;
    return {safe,displaced,kept};
  });
  assert.ok(Math.abs(excursion.displaced-excursion.safe.x)>saved.point.radius+1);
  assert.deepEqual(excursion.kept,excursion.safe);
  await page.reload();
  await page.waitForFunction(()=>window.sailQA?.rendererReady,undefined,{timeout:90000});
  const resumed=await page.evaluate(state);
  assert.deepEqual(resumed.point,saved.point);
  assert.equal(resumed.ship,saved.ship);
  const logbook=await page.evaluate(async()=>{
    await sailQA.Ledger.ready;
    sailQA.render(); sailQA.step(.02);
    await sailQA.VoyageLog.flush(true);
    return {id:sailQA.VoyageLog.id,started:sailQA.VoyageLog.started,rows:sailQA.Ledger.state.logbook.voyages.length};
  });
  assert.deepEqual(logbook,{...voyage,rows:1},'Reloading at anchor must continue the same voyage journal');
  assert.ok(Math.abs(resumed.clock-6.1)<.08);
  assert.ok(Math.hypot(resumed.x-dawn.x,resumed.z-dawn.z)<1);
  if (process.env.ANCHORAGE_SHOT) {
    await page.evaluate(()=>sailQA.render());
    await page.screenshot({path:process.env.ANCHORAGE_SHOT});
  }
  await page.locator('#anchor-raise').click();
  assert.equal(await page.evaluate(()=>sailQA.Anchorage.point),null);
  assert.equal(await page.evaluate(()=>history.state?.loneSailAnchorage),undefined);
  const beforeHoist=await page.evaluate(()=>sailQA.Boat.u);
  await page.keyboard.down('w');
  await page.evaluate(()=>sailQA.warm(.8));
  await page.keyboard.up('w');
  const departure=await page.evaluate(()=>({area:sailQA.Boat.area,u:sailQA.Boat.u}));
  assert.ok(departure.area>.15 && departure.u>.05 && departure.u>beforeHoist,JSON.stringify({beforeHoist,departure}));
  console.log('Bay, bounded swing, anchorage UI, rest, sounding, refresh and raising:',moving,beforeHoist,departure);
}
async function fishingRode(page) {
  await boot(page);
  await drop(page);
  assert.ok(await page.evaluate(()=>!!sailQA.Anchorage.point));
  await page.keyboard.press('f');
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
  const rode=await page.evaluate(()=>{
    const {Anchorage,Boat,Waves,Weather,Globe}=sailQA;
    const point=Anchorage.point, reach=point.radius-Anchorage.bow;
    // Place the existing anchor's fairlead inside its slack radius, then let the hull swing.
    Boat.x=Globe.dx(point.x-Waves.originX)-Math.sin(Boat.heading)*Anchorage.bow;
    Boat.z=point.z-Waves.originZ-Math.cos(Boat.heading)*Anchorage.bow;
    Boat.u=.4; Boat.v=0;
    const line=()=>Math.hypot(Globe.dx(Weather.absX()-point.x)+Math.sin(Boat.heading)*Anchorage.bow,
      Weather.absZ()-point.z+Math.cos(Boat.heading)*Anchorage.bow);
    const initial=line();
    sailQA.warm(.3);
    const slack=line();
    const offset=reach-.05-Anchorage.bow;
    Boat.x=Globe.dx(point.x-Waves.originX)+Math.sin(Boat.heading)*offset;
    Boat.z=point.z-Waves.originZ+Math.cos(Boat.heading)*offset;
    Boat.u=.7; Boat.v=0;
    let peak=line();
    for(let i=0;i<300;i++) {
      sailQA.step(.05,0);
      peak=Math.max(peak,line());
    }
    return {initial,slack,peak,reach,pointUnchanged:point===Anchorage.point,area:Boat.area};
  });
  console.log('Fishing at anchor',JSON.stringify(rode));
  assert.ok(rode.pointUnchanged && rode.area===0 && rode.slack>rode.initial+.03 &&
    rode.slack<rode.reach && rode.peak>rode.reach && rode.peak<rode.reach+.5,JSON.stringify(rode));
  await page.keyboard.press('Escape');
}

async function waterAndHeavyHull(page) {
  await boot(page,'?test');
  await grantFixtureHull(page,'black-pearl');
  await page.keyboard.press('b');
  await page.locator('#fleet [data-ship="black-pearl"]').click();
  await waitForFixtureHull(page,'black-pearl');
  await boot(page);
  await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.Boat.ship.id==='black-pearl');
  const checks=await page.evaluate(()=>{
    const sites=Array.from({length:13},(_,i)=>({x:sailQA.glassLagoon.x-50,z:sailQA.glassLagoon.z-40+5*i}));
    const bay=sites.map(point=>sailQA.Anchorage.survey(point,sailQA.FLEET[4],720)).find(result=>typeof result==='object');
    const rock=sailQA.Islands.landmarks.find(i=>i.kind==='lighthouse');
    const shallow=sailQA.Anchorage.survey({x:rock.x,z:rock.z},sailQA.FLEET[0],0);
    const deep=sailQA.Anchorage.survey({x:sailQA.DEPARTURE.x-17400,z:sailQA.DEPARTURE.z-3800},sailQA.FLEET[0],0);
    const fits=sailQA.FLEET.map(ship=>typeof sailQA.Anchorage.survey(bay,ship,720)==='object');
    return {bay,shallow,deep,fits};
  });
  assert.equal(typeof checks.bay,'object',JSON.stringify(checks));
  assert.match(checks.shallow,/^(anchorTooShallow|anchorRock)$/);
  assert.equal(checks.deep,'anchorTooDeep');
  assert.ok(checks.fits.every(Boolean),JSON.stringify(checks));
  const moveToBay=()=>page.evaluate(bay=>{
    const position={...sailQA.voyagePosition(),ship:'black-pearl',heading:0,u:0,v:0,area:0,
      x:bay.x+sailQA.Globe.width,z:bay.z-.38*sailQA.FLEET[4].length,
      distance:sailQA.S.dist,airTime:sailQA.S.wt,weather:sailQA.Weather.ovr,fast:false};
    sailQA.returnToVoyage(position);
    // Simulate the coast shifting across the chart's longitude seam.
    sailQA.Waves.originX+=sailQA.Globe.width;
    sailQA.Islands.timer=0; sailQA.Islands.update(0);
  },checks.bay);
  await moveToBay();
  await drop(page,true);
  const heavy=await page.evaluate(state);
  assert.equal(heavy.ship,'black-pearl');
  assert.ok(heavy.point,heavy.toast);
  await page.evaluate(()=>{
    sailQA.warm(.25);
    sailQA.Waves.originX-=768; sailQA.Boat.x+=768;
    sailQA.step(.05);
    sailQA.UI.previewWeather(2); sailQA.warm(15);
  });
  const rough=await page.evaluate(state);
  assert.deepEqual(rough.point,heavy.point);
  await page.locator('#anchor-rest').tap();
  assert.match(await page.locator('#toast').textContent(),/风浪太大/);
  await page.locator('#anchor-raise').tap();
  await moveToBay();
  await drop(page,true);
  assert.match(await page.locator('#toast').textContent(),/才能在这里抛锚|风暴正在过境/);
  assert.equal(await page.evaluate(()=>sailQA.Anchorage.point),null);
  const invalid=await page.evaluate(()=>{
    history.replaceState({...history.state,loneSailAnchorage:{x:sailQA.Weather.absX(),z:sailQA.Globe.zMax+10,
      cargoKg:720,position:{...sailQA.voyagePosition(),distance:sailQA.S.dist,airTime:sailQA.S.wt,weather:sailQA.Weather.ovr}}},'');
    return !sailQA.Anchorage.read() && !history.state.loneSailAnchorage;
  });
  assert.equal(invalid,true);
  console.log('Shallow water, deep water, heavy-hull survey, floating origin and touch storm controls passed');
}

async function woodlandBerth(page,fast=false) {
  await boot(page,'?test&scene=pine-camp&seed=154');
  // Start just inside the arrival circle. Let the hull coast beyond
  // the chart radius while the anchor stays in the landing area.
  const start=await page.evaluate(fast=>{
    const {Chart,Boat,Waves,markedWaters}=sailQA;
    const mark=markedWaters.find(m=>m.voyageId==='pine-camp');
    Chart.select(mark);
    Boat.x=mark.x-Waves.originX; Boat.z=mark.z+14.85-Waves.originZ;
    Boat.heading=0; Boat.v=0;
    if(fast)Boat.u=.68;
    return {range:Chart.pilotage().nav.range,radius:mark.radius};
  },fast);
  assert.ok(start.range<start.radius);
  await drop(page);
  const drift=await page.evaluate(()=>{
    sailQA.warm(1.6);
    return {range:sailQA.Chart.pilotage().nav.range,landing:sailQA.CampShore.canLand()};
  });
  // The faster approach carries through the mark on a following swell.
  // Being anchored must not bypass the boarding speed check.
  if(fast){
    const speed=await page.evaluate(()=>Math.hypot(sailQA.Boat.u,sailQA.Boat.v));
    assert.ok(drift.range>start.radius && speed>.72 && !drift.landing,JSON.stringify({start,drift,speed}));
    await page.locator('#anchor-raise').click();
    return;
  }
  assert.ok(drift.range>start.radius && drift.landing,JSON.stringify({start,drift}));
  await page.locator('#shore-land').click();
  await page.locator('#shore-return').click();
  await page.evaluate(()=>sailQA.Chart.updateRoute());
  assert.match(await page.locator('#route').textContent(),/已锚泊.*起锚/);
  const away=await page.evaluate(()=>{
    const {Chart,markedWaters}=sailQA, berth=Chart.target;
    Chart.select(markedWaters.find(m=>m!==berth));
    const pilot=Chart.pilotage();
    Chart.select(berth);
    return pilot.anchored;
  });
  assert.equal(away,false);
  await page.locator('#anchor-raise').click();
  await page.evaluate(()=>sailQA.Chart.updateRoute());
  assert.doesNotMatch(await page.locator('#route').textContent(),/已锚泊/);
  console.log('Woodland berth',JSON.stringify({start,drift}));
}

async function leeTrial(browser,site) {
  const page=await browser.newPage({viewport:{width:960,height:600}});
  try {
    await boot(page,'?test&scene=pine-camp&seed=154');
    const before=await page.evaluate(site=>{
      const {Weather,Waves,Boat,Islands,Anchorage,CampShore}=sailQA;
      const island=Islands.landmarks.find(i=>i.kind==='pines'), water=CampShore.camp.landingWater;
      const bearing=Math.atan2(water.x-island.x,water.z-island.z);
      // Hold the offshore forcing constant, including its bearing. Aim the
      // actual wave trains once, before either hull starts moving.
      Weather.windBearing=()=>bearing;
      Weather.paused=true;
      Object.assign(Weather.cur,{wind:6,swell:2.30,chop:.5});
      Weather.compute=()=>Weather.cur;
      Waves.aim(bearing);
      Waves.setSea(6,2.30,.5,Weather.cur.ripple);
      const dx=Math.sin(bearing),dz=Math.cos(bearing);
      let point=water;
      if (site==='open') {
        // The former point 450 m upwind is now on the departure headland.
        point={x:island.x-1450*dx,z:island.z-1450*dz};
        if (Islands.chartDepth(point.x,point.z)>-18) throw Error('Expected open water upwind');
      }
      if (site==='windward') {
        for(let d=85;d<=160;d++) {
          const p={x:island.x-d*dx,z:island.z-d*dz};
          if(typeof Anchorage.survey(p,Boat.ship,0)==='object') { point=p; break; }
        }
        if (point===water) throw Error('No safe windward swing circle');
      }
      Boat.heading=bearing-Math.PI/2;
      Boat.x=point.x-Waves.originX-Math.sin(Boat.heading)*Anchorage.bow;
      Boat.z=point.z-Waves.originZ-Math.cos(Boat.heading)*Anchorage.bow;
      Boat.u=Boat.v=Boat.yawRate=Boat.roll=Boat.rv=Boat.pitch=Boat.pv=Boat.vy=0;
      Waves.update(sailQA.S.simT);
      Boat.y=Waves.height(Boat.x,Boat.z);
      return {bearing,offshore:Waves.Hs,point};
    },site);
    assert.ok(before.offshore>=3.45 && before.offshore<=3.5,JSON.stringify(before));
    // The windward control is the first safe swing circle, on the reef
    // margin. Test the drop there immediately, before drifting off it.
    const approach=await page.evaluate(site=>{
      if (site!=='windward') for(let i=0;i<140;i++) sailQA.step(.05,0);
      return {height:sailQA.Waves.Hs, anchored:!!sailQA.Anchorage.point};
    },site);
    assert.equal(approach.anchored,false);
    if (site==='lee') assert.ok(approach.height<=.6*before.offshore,JSON.stringify(approach));
    else assert.ok(approach.height>=.95*before.offshore,JSON.stringify(approach));
    before.approach=approach.height;
    if (site!=='open') {
      await drop(page);
      const result=await page.evaluate(state);
      if (site==='windward') {
        assert.equal(result.point,null);
        assert.match(result.toast,/低于 1\.45 米才能在这里抛锚/);
        return before;
      }
      assert.ok(result.point,result.toast);
    }
    const sea=await page.evaluate(()=>{
      const {Waves,Boat,step}=sailQA;
      let low=Infinity,high=-Infinity,height=0,wind=0;
      for (let i=0;i<1500;i++) {
        step(.05,0);
        if (i<300) continue;
        const roll=Boat.roll*180/Math.PI;
        low=Math.min(low,roll); high=Math.max(high,roll);
        height+=Waves.Hs; wind+=Math.hypot(...Boat.tw);
      }
      return {height:height/1200,roll:high-low,wind:wind/1200};
    });
    if (site==='lee') {
      await page.evaluate(()=>sailQA.step(.001));
      assert.ok(await page.evaluate(()=>!!sailQA.Anchorage.point && !sailQA.Anchorage.exposed(sailQA.Anchorage.point)));
    }
    return {...before,...sea};
  } finally {await page.close();}
}
async function islandShelter(browser) {
  const open=await leeTrial(browser,'open'), lee=await leeTrial(browser,'lee'), windward=await leeTrial(browser,'windward');
  console.log('Pine roadstead, 60 s mean Hs (m), peak-to-peak roll (degrees), wind (m/s):',JSON.stringify({open,lee,windward}));
  assert.ok(lee.height<=.6*open.height && lee.roll<=12 && lee.wind<open.wind);
}

runBrowserSmoke(async browser=>{
    await islandShelter(browser);
    for (const mobile of [false,true]) {
      const page=await browser.newPage(mobile?{viewport:{width:390,height:844},hasTouch:true,isMobile:true}:{viewport:{width:960,height:600}});
      const errors=[];page.on('pageerror',e=>errors.push(e.message));
      try {
        if (mobile) await waterAndHeavyHull(page);
        else { await driftingAngler(page); await desktop(page); await fishingRode(page); await woodlandBerth(page,true); await woodlandBerth(page); await upwindDeparture(page); await continueAtAnchor(page); }
        assert.deepEqual(errors,[]);
      } finally {await page.close();}
    }
}, {args:process.env.ANCHORAGE_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:defaultBrowserArgs()});
