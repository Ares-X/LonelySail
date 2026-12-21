/* Exercise a new captain's first sale and ship purchase, sea grades, and wreck settlement. */
'use strict';
const {qaGameURL} = require('./qa-build.cjs');

const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {installCrestHelm}=require('./crest-helm.cjs');
const {launchBrowser} = require('./browser.cjs');

const url=qaGameURL(process.argv[2]);

async function boot(page,query='?test') {
  await page.goto(url+query);
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded);
  await page.evaluate(()=>sailQA.render());
}

async function capture(page,name) {
  const directory=process.env.SURVIVAL_PHOTOS;
  if (!directory) return;
  await fs.mkdir(directory,{recursive:true});
  await page.evaluate(()=>sailQA.render());
  await page.screenshot({path:path.join(directory,name+'.png')});
}

async function office(page) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
}

async function takeCargo(page,kind) {
  const accept=page.locator('[data-office-key=accept-'+kind+']');
  if (!await accept.isVisible()) await page.locator('.freight-counter summary').click();
  await accept.click();
  await page.waitForFunction(expected=>sailQA.Ledger.state.freight.cargo?.kind===expected,kind);
}

// Chrome lets Escape close only one dialog between user activations; leave by the close button.
async function closePanels(page) {
  await page.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>{
    const close=d.querySelector('.panel-close'); if (close) close.click(); else d.close();
  }));
}

async function toPort(page,id) {
  await closePanels(page);
  await page.locator('#chart-open').click();
  await page.locator('#passage-start').click();
  await installCrestHelm(page);
  // The cape lies across the bay (#732): allow the urgent mail's full hour, in ten-second batches.
  const batches=6*await page.evaluate(()=>sailQA.Freight.mailMinutes);
  for (let batch=0;batch<batches;batch++) {
    if (await page.evaluate(target=>{
      for (let i=0;i<300;i++) {
        sailQA.step(1/30,0);
        if (sailQA.harbourAt()?.id===target) return true;
        crestHelm();
      }
      return false;
    },id)) return;
  }
  throw Error('The voyage did not reach '+id);
}

async function regionForecast(page) {
  const reports=await page.evaluate(()=>{
    const area=id=>sailQA.SeaRegions.places.find(place=>place.id===id);
    const rlyeh=sailQA.Islands.landmarks.find(place=>place.kind==='rlyeh');
    return [sailQA.HARBOURS[0],sailQA.HARBOURS[1],sailQA.glassLagoon,area('cloud-mirror'),area('rose-swell'),
      area('squall-passage'),area('polar-drift'),sailQA.inkSeaMark,rlyeh].map(({x,z})=>{
      const {level,label}=sailQA.SeaRisk.at(x,z);
      const samples=Array.from({length:512},(_,i)=>sailQA.SeaRisk.forecast(x,z,i*360+180));
      return {level,label,chance:sailQA.SeaRisk.chance(x,z),hits:samples.filter(Boolean).length,
        deterministic:samples.every((value,i)=>value===sailQA.SeaRisk.forecast(x,z,i*360+180))};
    });
  });
  assert.deepEqual(reports.map(({level})=>level),[1,1,1,1,2,3,3,3,4]);
  assert.deepEqual(reports.map(({chance})=>chance),[0,0,0,0,.05,.25,.25,.25,.5]);
  assert.ok(reports.every(report=>report.deterministic && report.label));
  assert.ok(reports.slice(0,4).every(report=>report.hits===0));
  assert.ok(reports[4].hits>0 && reports[4].hits<reports[5].hits && reports[5].hits<reports[8].hits,
    JSON.stringify(reports));

  const shelter=await page.evaluate(()=>{
    const candidate=sailQA.SeaRegions.places.find(place=>place.id==='squall-passage');
    const times=Array.from({length:96},(_,i)=>i*360+180).filter(time=>sailQA.SeaRisk.forecast(candidate.x,candidate.z,time)>.7);
    return times.map(time=>{
      Object.assign(sailQA.Boat,{x:0,z:0});
      sailQA.Waves.originX=sailQA.glassLagoon.x; sailQA.Waves.originZ=sailQA.glassLagoon.z;
      sailQA.S.wt=time;
      sailQA.Weather.sampleNatural(); sailQA.Weather.advancePreview(0);
      return sailQA.Weather.compute(sailQA.Weather.F).lightning;
    });
  });
  assert.ok(shelter.length>0);
  assert.ok(shelter.every(value=>value===0),JSON.stringify(shelter));
  console.log('Weather windows with an extreme front at the sampled point:',reports.map(report=>report.hits));
}

async function checkChart(page) {
  await page.locator('#chart-open').click();
  const forecast=page.locator('#chart-risk');
  await forecast.waitFor();
  assert.match(await forecast.innerText(),/安全/);
  await page.evaluate(()=>sailQA.PortOffice.mark(sailQA.SeaRegions.places.find(place=>place.id==='squall-passage')));
  const route=await forecast.innerText();
  assert.match(route,/危险|深渊/);
  assert.match(route,/III|Ⅲ|远洋|永夜/);
  await capture(page,'chart-risk');
  await closePanels(page);
}

async function checkPhysicalWave(page) {
  const wave=await page.evaluate(()=>{
    const sea=sailQA.SeaRegions.places.find(place=>place.id==='squall-passage');
    Object.assign(sailQA.Boat,{x:0,z:0,heading:0,u:0,v:0});
    sailQA.Waves.originX=sea.x; sailQA.Waves.originZ=sea.z;
    const times=Array.from({length:96},(_,i)=>i*360+180);
    sailQA.S.wt=times.find(time=>sailQA.SeaRisk.forecast(sea.x,sea.z,time)>.8);
    sailQA.Weather.sampleNatural();
    // The boat was moved directly offshore. Allow the departure weather to give way
    // to the local front, as it would over a normal voyage here.
    sailQA.Weather.advancePreview(600);
    const warned=new Map();
    for (let tick=0;tick<50*30;tick++) {
      const time=tick/30;
      sailQA.Waves.update(time);
      const crest=sailQA.SeaRisk.encounter();
      if (!crest) continue;
      if (!crest.impact && !warned.has(crest.id)) warned.set(crest.id,crest.seconds);
      if (!crest.impact || !warned.has(crest.id)) continue;
      const impact={...crest}, surface=sailQA.Waves.stormHeight(sailQA.Boat.x,sailQA.Boat.z);
      sailQA.Waves.originX+=256; sailQA.Boat.x-=256;
      sailQA.Waves.update(time);
      const rebased=sailQA.SeaRisk.encounter();
      return {impact,surface,firstWarning:warned.get(crest.id),rebased:{...rebased}};
    }
    return null;
  });
  assert.ok(wave,'A storm-generated crest warns before physically reaching the hull');
  assert.ok(wave.firstWarning>4 && wave.surface>1,JSON.stringify(wave));
  assert.equal(wave.impact.id,wave.rebased.id,'Rebasing the scene cannot create a second hit from one crest');
  assert.ok(Math.abs(wave.impact.bearing-wave.rebased.bearing)<1e-4);
}

async function earnAndBuy(page) {
  await page.keyboard.press('b');
  const danxia=page.locator('button[data-ship=junk]');
  assert.ok(await danxia.isDisabled(),'The starting 120 silver cannot buy 丹霞');
  assert.match(await danxia.innerText(),/340/);
  await closePanels(page);

  await office(page);
  await takeCargo(page,'glass');
  await toPort(page,'cape');
  await page.evaluate(()=>sailQA.warm(.7));
  await page.locator('#quay-deliver').waitFor();
  await page.keyboard.press('j');
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===1);
  await office(page);
  await takeCargo(page,'mail');
  await toPort(page,'home');
  await office(page);
  await page.locator('[data-office-key=deliver]').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.freight.completed===2);
  await closePanels(page);
  const before=await page.evaluate(()=>sailQA.Ledger.state.coins);
  assert.ok(before>=240,'Lens + first-light bonus + return mail affords voucher 丹霞: '+before);

  await page.keyboard.press('b');
  assert.match(await danxia.innerText(),/240/);
  await danxia.click();
  await page.waitForFunction(()=>sailQA.Boat.ship.id==='junk' && sailQA.Ledger.state.fleet.owned.junk);
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),before-240);
  await closePanels(page);
  await page.keyboard.press('b');
  if (process.env.SURVIVAL_PHOTOS) {
    await page.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===sailQA.FLEET.length);
  }
  await capture(page,'fleet-at-cape');
  await closePanels(page);

  await office(page);
  assert.ok(await page.locator('[data-office-key=accept-offshore]').isEnabled());
  assert.ok(await page.locator('[data-office-key=accept-survey]').isDisabled());
  await takeCargo(page,'glass');
  await closePanels(page);
  if (!await page.evaluate(()=>sailQA.underway)) await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway && sailQA.VoyageSurvival.epoch===sailQA.Ledger.state.navigation.epoch);
  await page.evaluate(()=>{
    sailQA.PassagePilot.stop();
    const sea=sailQA.SeaRegions.places.find(place=>place.id==='squall-passage');
    sailQA.Waves.originX=sea.x; sailQA.Waves.originZ=sea.z;
    Object.assign(sailQA.Boat,{x:0,z:0,heading:0,area:1,u:2,v:0});
  });
  await page.keyboard.press('b');
  assert.ok(await page.locator('button[data-ship=sloop]').isDisabled(),'A ship can only be changed while docked');
  await closePanels(page);
  return before-240;
}

async function warningAndCasualty(page,other,balance) {
  await page.bringToFront();
  // Start from calm water: whether a natural crest is near depends on the weather so far.
  const journal=await page.evaluate(async()=>{
    const original=sailQA.SeaRisk.encounter;
    sailQA.SeaRisk.encounter=()=>null;
    try { sailQA.render(); sailQA.step(.04); }
    finally { sailQA.SeaRisk.encounter=original; }
    await sailQA.VoyageLog.flush(true);
    return sailQA.VoyageLog.id;
  });
  assert.ok(journal,'The departing captain has a voyage journal');
  assert.equal(await page.locator('#voyage-danger').isVisible(),false,'No warning when no crest is approaching.');
  // Exercise the real keyboard shortcut before the crest appears.
  await page.keyboard.press('u');
  assert.equal(await page.locator('#hud').evaluate(el=>el.classList.contains('hud-hidden')),true);
  const visibility=await page.evaluate(()=>{
    const v=sailQA.VoyageSurvival, old=v.lookout;
    try {
      return [20,10,9.9,0].map(seconds=>{
        v.lookout={id:'rogue:1',seconds,distance:160,bearing:sailQA.Boat.heading};
        v.refresh();
        const band=sailQA.byId('voyage-danger');
        return [!band.hidden,!band.hidden && band.textContent.includes('9 秒'),sailQA.byId('crest-position').hidden];
      });
    } finally { v.lookout=old; v.refresh(); }
  });
  assert.deepEqual(visibility.map(a=>a.slice(0,2)),[[false,false],[false,false],[true,true],[false,false]]);
  assert.ok(visibility[0][2] && visibility[1][2] && visibility[3][2]);
  const warning=await page.evaluate(()=>{
    const original=sailQA.SeaRisk.encounter;
    const crest={id:'voyage-smoke-warning',height:4,bearing:Math.PI/2,seconds:5,impact:false};
    sailQA.SeaRisk.encounter=()=>crest;
    try {
      sailQA.manualPace.fast=true;
      for(let i=0;i<3;i++) sailQA.advanceFrame(.04);
      const started=sailQA.S.simT;
      sailQA.advanceFrame(.1);
      return {elapsed:sailQA.S.simT-started,danger:sailQA.VoyageSurvival.danger,underway:sailQA.underway,paused:sailQA.modalPaused(sailQA.PassagePilot.target)};
    } finally { sailQA.SeaRisk.encounter=original; }
  });
  assert.ok(warning.underway && warning.danger>0 && Math.abs(warning.elapsed-.1)<1e-6,
    'A warned player sails at real time even with fast cruising selected: '+JSON.stringify(warning));
  assert.ok(await page.locator('#voyage-danger').isVisible(),'The imminent crest warning must remain visible in cinematic view.');
  await page.keyboard.press('u');
  assert.ok(await page.locator('#voyage-danger').isVisible(),'The warning must also remain visible with the normal sailing HUD.');
  await page.keyboard.press('f');
  assert.equal(await page.locator('#hud').evaluate(el=>el.classList.contains('fishing-active')),true);
  await page.evaluate(()=>sailQA.VoyageSurvival.refresh());
  assert.ok(await page.locator('#voyage-danger').isVisible(),'Fishing must not hide the imminent crest warning.');
  assert.match(await page.locator('#voyage-danger').textContent(),/退出船钓/);
  await page.keyboard.press('f');
  await page.evaluate(()=>sailQA.VoyageSurvival.refresh());
  assert.doesNotMatch(await page.locator('#voyage-danger').textContent(),/退出船钓/);
  await capture(page,'incoming-wave');
  // A flooding hold can sink the ship, so it shares the urgent band and survives view mode.
  const flooded=await page.evaluate(()=>{
    const S=sailQA.VoyageSurvival, saved=S.flood;
    S.flood=.3; sailQA.byId('hud').classList.add('hud-hidden'); S.refresh();
    const band=sailQA.byId('voyage-danger'), shown={visible:!band.hidden,text:band.textContent,lines:band.dataset.lines,
      gauge:sailQA.byId('voyage-waterline').textContent};
    S.flood=saved; sailQA.byId('hud').classList.remove('hud-hidden'); S.refresh();
    return shown;
  });
  assert.ok(flooded.visible && /船舱进水 30%/.test(flooded.text) && flooded.lines==='2' && !/进水/.test(flooded.gauge),
    'Flooding joins the crest warning in the urgent band: '+JSON.stringify(flooded));

  const accident=await page.evaluate(()=>{
    const original=sailQA.SeaRisk.encounter;
    try {
      let crest;
      sailQA.SeaRisk.encounter=()=>crest;
      for (let i=0;i<18 && sailQA.VoyageSurvival.phase==='aboard';i++) {
        Object.assign(sailQA.Boat,{heading:0,area:1,u:3,v:0});
        crest={id:'voyage-smoke-broadside-'+i,height:8,bearing:Math.PI/2,seconds:5,impact:false};
        for(let warm=0;warm<170;warm++) sailQA.step(.02,0);
        Object.assign(sailQA.Boat,{heading:0,area:1,u:3,v:0});
        crest={...crest,seconds:0,impact:true};
        sailQA.step(.02,0);
      }
      return {phase:sailQA.VoyageSurvival.phase,heading:sailQA.Boat.heading,seaworthiness:sailQA.Boat.ship.seaworthiness,
        speed:sailQA.Boat.u,paused:sailQA.modalPaused(sailQA.PassagePilot.target),underway:sailQA.underway,seen:[...sailQA.VoyageSurvival.seen],flood:sailQA.VoyageSurvival.flood};
    } finally { sailQA.SeaRisk.encounter=original; }
  });
  assert.match(accident.phase,/overboard|wrecked/,'Repeated heavy beam strikes should put the crew in the water: '+JSON.stringify(accident));
  await page.evaluate(()=>{
    for(let i=0;i<650 && !sailQA.byId('wreck-report').open;i++) sailQA.step(.03,0);
  });
  await page.locator('#wreck-return').waitFor();
  await other.waitForFunction(()=>!sailQA.Ledger.state.fleet.owned.junk && sailQA.Ledger.state.freight.cargo===null);
  assert.equal(await other.evaluate(()=>sailQA.Ledger.state.coins),balance);
  assert.equal(await other.evaluate(()=>sailQA.Ledger.state.freight.completed),2);
  assert.equal(await other.evaluate(()=>sailQA.Ledger.state.navigation.wrecks.length),1,'Uninsured wreck pins a chart marker');
  assert.deepEqual(await other.evaluate(()=>sailQA.Ledger.state.fleet.salvage),{},'Uninsured wreck is permanently lost');
  const casualty=await other.evaluate(()=>sailQA.Ledger.state.navigation.casualty.id);
  const eventsFor=(target,id)=>target.evaluate(key=>sailQA.Ledger.state.logbook.voyages
    .find(record=>record.id===key)?.events.map(event=>event.id),id);
  const closedEvents=await eventsFor(other,journal);
  assert.deepEqual(closedEvents.filter(id=>id.startsWith('wreck:')),['wreck:'+casualty]);
  assert.equal(closedEvents.at(-1),'wreck:'+casualty,'The wreck closes the old journal');
  await capture(page,'wreck-summary');

  await boot(page);
  if (await page.locator('#wreck-return').isVisible()) await page.locator('#wreck-return').click();
  await page.waitForFunction(()=>sailQA.Boat.ship.id==='sloop' && sailQA.harbourAt()?.id==='home');
  const record=await page.evaluate(()=>({active:sailQA.Boat.ship.id,junk:!!sailQA.Ledger.state.fleet.owned.junk,
    coins:sailQA.Ledger.state.coins,cargo:sailQA.Ledger.state.freight.cargo,completed:sailQA.Ledger.state.freight.completed,
    wrecks:sailQA.Ledger.state.navigation.wrecks.length}));
  assert.deepEqual(record,{active:'sloop',junk:false,coins:balance,cargo:null,completed:2,wrecks:1});
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  const nextJournal=await page.evaluate(async()=>{
    sailQA.render(); sailQA.step(.1);
    await sailQA.VoyageLog.flush(true);
    return sailQA.VoyageLog.id;
  });
  assert.ok(nextJournal && nextJournal!==journal,'The replacement ship starts a distinct voyage');
  await other.waitForFunction(key=>sailQA.Ledger.state.logbook.voyages.some(record=>record.id===key),nextJournal);
  assert.deepEqual(await eventsFor(other,journal),closedEvents,'Launching again leaves the wrecked voyage closed');
  const nextEvents=await eventsFor(other,nextJournal);
  assert.equal(nextEvents[0],'departure');
  assert.equal(nextEvents.filter(id=>id==='departure').length,1);
}

async function polarWreckJournal(page) {
  const restored=await page.evaluate(()=>{
    const {S, VoyageSurvival, harbourAt}=sailQA;
    // Replay the state recorded after opposite polar exits without sailing two full test laps.
    const circuit={away:true,xRun:80,firstPole:-1,polar:true};
    VoyageSurvival.applyPosition({...VoyageSurvival.position(),circuit});
    const resumed=S.worldCircuit?.polar;
    VoyageSurvival.phase='wrecked';
    VoyageSurvival.resetAtPort('cape');
    return {resumed,berth:harbourAt()?.id,distance:S.dist,cleared:S.worldCircuit===null};
  });
  await page.locator('#launch').click();
  await page.waitForFunction(()=>sailQA.underway);
  const next=await page.evaluate(async()=>{
    const {Boat, HARBOURS, S, VoyageLog, Waves, Ledger, step}=sailQA;
    const home=HARBOURS.find(port=>port.id==='home');
    // Feed just the final wet arrival of the short replacement voyage.
    Object.assign(Waves,{originX:home.x,originZ:home.z});
    Object.assign(Boat,{x:0,z:0,u:0,v:0,area:0});
    S.dist=2412;
    step(.02,0);
    VoyageLog.update(true);
    await VoyageLog.flush(true);
    return Ledger.state.logbook.voyages.find(record=>record.id===VoyageLog.id)?.events.map(event=>event.id);
  });
  assert.ok(next?.includes('departure'),'The new short voyage was recorded');
  assert.ok(!next.some(id=>id.startsWith('world-circuit:')),'An interrupted polar voyage is not completed by the new Cape-to-Home leg');
  assert.deepEqual(restored,{resumed:true,berth:'cape',distance:0,cleared:true});
}

async function swimAndClimb(context,touch) {
  const page=await context.newPage();
  await boot(page);
  let observer,manifest;
  if (!touch) {
    manifest=await page.evaluate(async()=>{
      await sailQA.Freight.start('mail');
      const species=sailQA.Fishing.species.find(fish=>fish.id==='scad');
      await sailQA.FishMarket.recordCatch(sailQA.FishMarket.receiptPrefix+'swimmer-test',{species,weight:.5},null,true);
      return {id:sailQA.Ledger.state.freight.cargo.id,fish:sailQA.Ledger.state.fishMarket.hold.scad,epoch:sailQA.Ledger.state.navigation.epoch};
    });
    assert.equal(manifest.fish.count,1);
  }
  const launch=page.locator('#launch');
  if (touch) await launch.tap(); else await launch.click();
  const initial=await page.evaluate(()=>{
    sailQA.PassagePilot.departureHeading=null;
    Object.assign(sailQA.Boat,{heading:0,u:0,v:0,roll:0});
    sailQA.VoyageSurvival.fall(Math.PI/2);
    sailQA.VoyageSurvival.swimmer.x+=1.7;
    sailQA.VoyageSurvival.refresh();
    return {x:sailQA.VoyageSurvival.swimmer.x,climb:sailQA.VoyageSurvival.canClimb(),rescue:sailQA.VoyageSurvival.rescueId};
  });
  assert.equal(initial.climb,false,'The swimmer starts too far from the gunwale to climb.');
  if (!touch) {
    await page.waitForFunction(id=>sailQA.Ledger.state.navigation.position?.swimmer?.id===id,initial.rescue);
    observer=await context.newPage();
    await boot(observer);
    await observer.waitForFunction(id=>sailQA.VoyageSurvival.swimmer?.id===id && sailQA.VoyageSurvival.phase==='overboard',initial.rescue);
    // Model a suspended tab which has not processed the rescue broadcast.
    // Its own subsequent IndexedDB transactions still read the current account.
    await observer.evaluate(()=>{ sailQA.Ledger.channel.onmessage=null; });
    await page.bringToFront();
  }
  const march=()=>page.evaluate(()=>{
    const before=sailQA.S.simT;
    const held=[...sailQA.VoyageSurvival.swimKeys.values()];
    for(let i=0;i<35;i++) sailQA.step(1/30,0);
    sailQA.step(1/30);
    return {x:sailQA.VoyageSurvival.swimmer.x,climb:sailQA.VoyageSurvival.canClimb(),underway:sailQA.underway,
      paused:sailQA.modalPaused(sailQA.PassagePilot.target),advanced:sailQA.S.simT-before,held};
  });
  let rescue;
  if (touch) {
    const direction=page.locator('#swim-controls [data-swim=ahead]');
    await direction.waitFor();
    const {x,y,width,height}=await direction.boundingBox();
    const cdp=await context.newCDPSession(page);
    try {
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:x+width/2,y:y+height/2}]});
      rescue=await march();
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    } finally { await cdp.detach(); }
  } else {
    await page.keyboard.down('ArrowUp');
    rescue=await march();
    await page.keyboard.up('ArrowUp');
  }
  assert.ok(rescue.x<initial.x-1 && rescue.climb,JSON.stringify(rescue));
  await capture(page,touch?'swimming-mobile':'swimming-desktop');
  if (touch) await page.locator('#voyage-climb').tap(); else await page.keyboard.press('Space');
  await page.waitForFunction(()=>sailQA.VoyageSurvival.phase==='aboard' && !sailQA.VoyageSurvival.swimmer);
  assert.equal(await page.evaluate(()=>sailQA.Boat.ship.id),'sloop');
  if (!touch) {
    await page.waitForFunction(epoch=>sailQA.Ledger.state.navigation.epoch===epoch+1 && !sailQA.Ledger.state.navigation.position.swimmer,manifest.epoch);
    const late=await observer.evaluate(async()=>{
      const id=sailQA.VoyageSurvival.swimmer?.id;
      for(let i=0;i<650 && sailQA.VoyageSurvival.phase==='overboard';i++) sailQA.step(.03,0);
      const expired=sailQA.VoyageSurvival.phase==='wrecked';
      await sailQA.VoyageSurvival.settling;
      return {id,expired};
    });
    assert.deepEqual(late,{id:initial.rescue,expired:true},'The delayed tab actually reached its original drowning deadline');
    for(const tab of [page,observer]){
      await tab.waitForFunction(()=>sailQA.VoyageSurvival.phase==='aboard' && !sailQA.VoyageSurvival.swimmer && !sailQA.VoyageSurvival.pending);
      await tab.evaluate(async()=>{await sailQA.VoyageLog.flush(true); await sailQA.Ledger.reload();});
      assert.deepEqual(await tab.evaluate(()=>[sailQA.Boat.ship.id,sailQA.Ledger.state.freight.cargo?.id,sailQA.Ledger.state.fishMarket.hold.scad,
        sailQA.Ledger.state.navigation.epoch,sailQA.Ledger.state.navigation.cargoLoss,sailQA.Ledger.state.navigation.casualty,
        sailQA.Ledger.state.logbook.voyages.flatMap(record=>record.events).filter(event=>event.id.startsWith('wreck:'))]),
        ['sloop',manifest.id,manifest.fish,manifest.epoch+1,0,null,[]]);
    }
    await observer.close();
    await page.evaluate(()=>{
      sailQA.VoyageSurvival.fall(Math.PI/2);
      for(let i=0;i<650 && !sailQA.byId('wreck-report').open;i++) sailQA.step(.03,0);
    });
    assert.equal(await page.locator('#wreck-title').innerText(),'溺亡');
    await page.locator('#wreck-return').click();
    await page.waitForFunction(()=>sailQA.VoyageSurvival.phase==='aboard' && !sailQA.underway && sailQA.harbourAt()?.id==='home');
  }
  await page.close();
}

async function practiceIsolation(browser) {
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await boot(page);
    const original=await page.evaluate(async()=>{
      await sailQA.Ledger.change(draft=>{draft.coins+=7;});
      return {db:sailQA.Ledger.db.name,coins:sailQA.Ledger.state.coins,active:sailQA.Ledger.state.fleet.active};
    });
    assert.deepEqual(original,{db:'lone-sail.harbour',coins:127,active:'sloop'});
    await boot(page,'?test&scene=04');
    assert.deepEqual(await page.evaluate(()=>[sailQA.isVoyagePreview(),sailQA.Ledger.db.name,sailQA.Ledger.state.coins]),
      [false,original.db,original.coins],'An ordinary authored sea belongs to the current captain');
    await boot(page,'?test&practice&scene=04');
    assert.deepEqual(await page.evaluate(()=>[sailQA.isVoyagePreview(),sailQA.Ledger.db.name,sailQA.Ledger.state.coins]),
      [true,'lone-sail.preview.harbour',120]);
    await page.evaluate(async()=>{await sailQA.Ledger.change(draft=>{draft.coins=33;});});
    await page.keyboard.press('b');
    await page.locator('#fleet [data-ship="black-pearl"]').click();
    await page.waitForFunction(()=>sailQA.Boat.ship.id==='black-pearl' && !sailQA.byId('fleet').open);
    await boot(page);
    assert.deepEqual(await page.evaluate(()=>({db:sailQA.Ledger.db.name,coins:sailQA.Ledger.state.coins,active:sailQA.Boat.ship.id})),original);
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.fleet.owned),{sloop:true},'Trying a ship cannot add it to the real fleet');
    console.log('Normal scene links use the original captain; explicit practice uses an isolated ledger and ship selection.');
  } finally { await context.close(); }
}

async function compareSameCrest(browser) {
  const page=await browser.newPage();
  try {
    const results=[];
    for(const [ship,bearing,area,speed] of [['sloop',0,.15,.5],['sloop',Math.PI/2,1,3],['black-pearl',0,.15,.5]]) {
      await boot(page,'?test&practice&scene=04');
      results.push(await page.evaluate(({ship,bearing,area,speed})=>{
        sailQA.UI.board(sailQA.FLEET.find(hull=>hull.id===ship));
        Object.assign(sailQA.Boat,{heading:0,area,u:speed,roll:0,rv:0});
        const calls=[];
        sailQA.VoyageSurvival.damageHold=(loss,severity)=>calls.push({loss,severity});
        const crest={id:'identical-crest',height:6,bearing,seconds:0,impact:true};
        sailQA.VoyageSurvival.observe({...crest,id:'late-crest'},.02);
        if (sailQA.VoyageSurvival.phase!=='aboard') throw Error('An unannounced crest immediately caused a casualty');
        if (ship==='sloop' && bearing===Math.PI/2) {
          calls.length=0;
          const boundary={...crest,id:'boundary',required:10.8};
          sailQA.VoyageSurvival.observe({...boundary,seconds:4.4,impact:false},4.4);
          sailQA.VoyageSurvival.observe(boundary,.02);
          if (sailQA.VoyageSurvival.phase!=='aboard' || !(calls[0]?.loss>0))
            throw Error('A late boundary crest must damage the hull without capsizing it outright');
        }
        calls.length=0; sailQA.VoyageSurvival.flood=0;
        sailQA.VoyageSurvival.observe({...crest,seconds:5,impact:false},4);
        sailQA.VoyageSurvival.observe(crest,.02);
        sailQA.VoyageSurvival.observe(crest,.02);
        return {phase:sailQA.VoyageSurvival.phase,flood:sailQA.VoyageSurvival.flood,calls};
      },{ship,bearing,area,speed}));
    }
    const [bow,beam,pearl]=results;
    assert.equal(bow.phase,'aboard');
    assert.equal(beam.phase,'wrecked');
    assert.equal(pearl.phase,'aboard');
    assert.ok(beam.calls[0]?.loss>bow.calls[0]?.loss && beam.flood>bow.flood,JSON.stringify(results));
    assert.ok((pearl.calls[0]?.loss || 0)<bow.calls[0]?.loss,JSON.stringify(results));
    assert.ok(results.every(result=>result.calls.length<=1),'The same crest strikes once per voyage');
    console.log('Matched 6 m crest, damage by heading and hull:',results.map(result=>result.calls[0]?.loss || 0));
  } finally { await page.close(); }
}

async function main() {
  const browser=await launchBrowser();
  try {
    const errors=[];
    const viewport={width:1080,height:720};
    // The wave probe casts off and saves its offshore position on pagehide.
    // Give the first-time freight captain a separate harbour ledger.
    const offshore=await browser.newPage({viewport});
    offshore.on('pageerror',error=>errors.push(error.message));
    await boot(offshore,'?test&seed=5');
    await checkChart(offshore);
    await offshore.locator('#launch').click();
    await offshore.waitForFunction(()=>sailQA.underway && sailQA.bootRoot.dataset.boot==='ready');
    // The regional shelter probe samples a settled natural front after a thundery departure.
    await offshore.evaluate(()=>sailQA.Weather.advancePreview(600));
    await regionForecast(offshore);
    await checkPhysicalWave(offshore);
    await offshore.close();

    const context=await browser.newContext({viewport});
    const page=await context.newPage();
    const other=await context.newPage();
    for (const tab of [page,other]) tab.on('pageerror',error=>errors.push(error.message));
    await boot(page);
    await boot(other);
    assert.deepEqual(await page.evaluate(()=>[sailQA.Ledger.state.coins,sailQA.Boat.ship.id,sailQA.harbourAt()?.id]),[120,'sloop','home']);
    const balance=await earnAndBuy(page);
    await warningAndCasualty(page,other,balance);
    await polarWreckJournal(page);
    await practiceIsolation(browser);
    await compareSameCrest(browser);
    await swimAndClimb(await browser.newContext({viewport:{width:1080,height:720}}),false);
    await swimAndClimb(await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),true);
    assert.deepEqual(errors,[]);
    console.log('Lens delivered; 丹霞 purchased; beam-sea wreck settled once; 白鹭 returned to Cape Harbour; keyboard and touch swimming and climbing passed.');
  } finally {
    await browser.close();
  }
}

main().catch(error=>{console.error(error); process.exitCode=1;});
