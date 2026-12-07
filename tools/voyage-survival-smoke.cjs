/* Exercise a new captain's first sale and ship purchase, sea grades, and wreck settlement. */
'use strict';

const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');

const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href;

async function boot(page,query='?test') {
  await page.goto(url+query);
  await page.waitForFunction(()=>window.GAME && Ledger.loaded);
  await page.evaluate(()=>GAME.render());
}

async function capture(page,name) {
  const directory=process.env.SURVIVAL_PHOTOS;
  if (!directory) return;
  await fs.mkdir(directory,{recursive:true});
  await page.evaluate(()=>GAME.render());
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
  await page.waitForFunction(expected=>Ledger.state.freight.cargo?.kind===expected,kind);
}

async function toCape(page) {
  await page.keyboard.press('Escape');
  await page.locator('#chart-open').click();
  await page.locator('#passage-start').click();
  for (let batch=0;batch<30;batch++) {
    if (await page.evaluate(()=>{
      for (let i=0;i<300;i++) {
        GAME.step(1/30,0);
        if (PortOffice.atPort()?.id==='cape') return true;
      }
      return false;
    })) return;
  }
  throw Error('The inaugural lens shipment did not reach Cape Harbour');
}

async function regionForecast(page) {
  const reports=await page.evaluate(()=>{
    const area=id=>SeaRegions.places.find(place=>place.id===id);
    const rlyeh=Islands.landmarks.find(place=>place.kind==='rlyeh');
    return [HARBOURS[0],HARBOURS[1],glassLagoon,area('cloud-mirror'),area('rose-swell'),
      area('squall-passage'),area('polar-drift'),inkSeaMark,rlyeh].map(({x,z})=>{
      const {level,label}=SeaRisk.at(x,z);
      const samples=Array.from({length:512},(_,i)=>SeaRisk.forecast(x,z,i*360+180));
      return {level,label,chance:SeaRisk.chance(x,z),hits:samples.filter(Boolean).length,
        deterministic:samples.every((value,i)=>value===SeaRisk.forecast(x,z,i*360+180))};
    });
  });
  assert.deepEqual(reports.map(({level})=>level),[1,1,1,1,2,3,3,3,4]);
  assert.deepEqual(reports.map(({chance})=>chance),[0,0,0,0,.05,.25,.25,.25,.5]);
  assert.ok(reports.every(report=>report.deterministic && report.label));
  assert.ok(reports.slice(0,4).every(report=>report.hits===0));
  assert.ok(reports[4].hits>0 && reports[4].hits<reports[5].hits && reports[5].hits<reports[8].hits,
    JSON.stringify(reports));

  const shelter=await page.evaluate(()=>{
    const candidate=SeaRegions.places.find(place=>place.id==='squall-passage');
    const times=Array.from({length:96},(_,i)=>i*360+180).filter(time=>SeaRisk.forecast(candidate.x,candidate.z,time)>.7);
    return times.map(time=>{
      Object.assign(Boat,{x:0,z:0});
      Waves.originX=glassLagoon.x; Waves.originZ=glassLagoon.z;
      S.wt=time;
      Weather.sampleNatural(); Weather.advancePreview(0);
      return Weather.compute(Weather.F).lightning;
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
  await page.evaluate(()=>PortOffice.mark(SeaRegions.places.find(place=>place.id==='squall-passage')));
  const route=await forecast.innerText();
  assert.match(route,/危险|深渊/);
  assert.match(route,/III|Ⅲ|远洋|黑珍珠/);
  await capture(page,'chart-risk');
  await page.keyboard.press('Escape');
}

async function checkPhysicalWave(page) {
  const wave=await page.evaluate(()=>{
    const sea=SeaRegions.places.find(place=>place.id==='squall-passage');
    Object.assign(Boat,{x:0,z:0,heading:0,u:0,v:0});
    Waves.originX=sea.x; Waves.originZ=sea.z;
    const times=Array.from({length:96},(_,i)=>i*360+180);
    S.wt=times.find(time=>SeaRisk.forecast(sea.x,sea.z,time)>.8);
    Weather.sampleNatural();
    // The boat was moved directly offshore. Allow the departure weather to give way
    // to the local front, as it would over a normal voyage here.
    Weather.advancePreview(600);
    const warned=new Map();
    for (let tick=0;tick<50*30;tick++) {
      const time=tick/30;
      Waves.update(time);
      const crest=SeaRisk.encounter();
      if (!crest) continue;
      if (!crest.impact && !warned.has(crest.id)) warned.set(crest.id,crest.seconds);
      if (!crest.impact || !warned.has(crest.id)) continue;
      const impact={...crest}, surface=Waves.stormHeight(Boat.x,Boat.z);
      Waves.originX+=256; Boat.x-=256;
      Waves.update(time);
      const rebased=SeaRisk.encounter();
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
  assert.match(await danxia.innerText(),/190/);
  await page.keyboard.press('Escape');

  await office(page);
  await takeCargo(page,'glass');
  await toCape(page);
  await page.evaluate(()=>GAME.warm(.7));
  await page.locator('#quay-deliver').waitFor();
  await page.keyboard.press('j');
  await page.waitForFunction(()=>Ledger.state.freight.completed===1);
  const before=await page.evaluate(()=>Ledger.state.coins);
  assert.ok(before>=190,'One careful lens delivery affords 丹霞');

  await page.keyboard.press('b');
  await danxia.click();
  await page.waitForFunction(()=>Boat.ship.id==='junk' && Ledger.state.fleet.owned.junk);
  assert.equal(await page.evaluate(()=>Ledger.state.coins),before-190);
  if (await page.locator('#fleet').evaluate(panel=>panel.open)) await page.keyboard.press('Escape');
  await page.keyboard.press('b');
  if (process.env.SURVIVAL_PHOTOS) {
    await page.waitForFunction(()=>document.querySelectorAll('#fleet canvas[data-drawn]').length===FLEET.length);
  }
  await capture(page,'fleet-at-cape');
  await page.keyboard.press('Escape');

  await office(page);
  assert.ok(await page.locator('[data-office-key=accept-offshore]').isEnabled());
  assert.ok(await page.locator('[data-office-key=accept-survey]').isDisabled());
  await takeCargo(page,'glass');
  await page.keyboard.press('Escape');
  if (!await page.evaluate(()=>underway)) await page.locator('#launch').click();
  await page.waitForFunction(()=>underway && VoyageSurvival.epoch===Ledger.state.navigation.epoch);
  await page.evaluate(()=>{
    PassagePilot.stop();
    const sea=SeaRegions.places.find(place=>place.id==='squall-passage');
    Waves.originX=sea.x; Waves.originZ=sea.z;
    Object.assign(Boat,{x:0,z:0,heading:0,area:1,u:2,v:0});
  });
  await page.keyboard.press('b');
  assert.ok(await page.locator('button[data-ship=sloop]').isDisabled(),'A ship can only be changed while docked');
  await page.keyboard.press('Escape');
  return before-190;
}

async function warningAndCasualty(page,other,balance) {
  await page.bringToFront();
  const journal=await page.evaluate(async()=>{
    GAME.render(); GAME.step(.04);
    await VoyageLog.flush(true);
    return VoyageLog.id;
  });
  assert.ok(journal,'The departing captain has a voyage journal');
  const warning=await page.evaluate(()=>{
    const original=SeaRisk.encounter;
    const crest={id:'voyage-smoke-warning',height:4,bearing:Math.PI/2,seconds:5,impact:false};
    SeaRisk.encounter=()=>crest;
    try {
      manualPace.fast=true;
      for(let i=0;i<3;i++) advanceFrame(.04);
      const started=S.simT;
      advanceFrame(.1);
      return {elapsed:S.simT-started,danger:VoyageSurvival.danger,underway,paused:modalPaused()};
    } finally { SeaRisk.encounter=original; }
  });
  assert.ok(warning.underway && warning.danger>0 && Math.abs(warning.elapsed-.1)<1e-6,
    'A warned player sails at real time even with fast cruising selected: '+JSON.stringify(warning));
  await capture(page,'incoming-wave');

  const accident=await page.evaluate(()=>{
    const original=SeaRisk.encounter;
    try {
      let crest;
      SeaRisk.encounter=()=>crest;
      for (let i=0;i<18 && VoyageSurvival.phase==='aboard';i++) {
        Object.assign(Boat,{heading:0,area:1,u:3,v:0});
        crest={id:'voyage-smoke-broadside-'+i,height:8,bearing:Math.PI/2,seconds:5,impact:false};
        for(let warm=0;warm<170;warm++) GAME.step(.02,0);
        Object.assign(Boat,{heading:0,area:1,u:3,v:0});
        crest={...crest,seconds:0,impact:true};
        GAME.step(.02,0);
      }
      return {phase:VoyageSurvival.phase,heading:Boat.heading,seaworthiness:Boat.ship.seaworthiness,
        speed:Boat.u,paused:modalPaused(),underway,seen:[...VoyageSurvival.seen],flood:VoyageSurvival.flood};
    } finally { SeaRisk.encounter=original; }
  });
  assert.match(accident.phase,/overboard|wrecked/,'Repeated heavy beam strikes should put the crew in the water: '+JSON.stringify(accident));
  await page.evaluate(()=>{
    for(let i=0;i<650 && !byId('wreck-report').open;i++) GAME.step(.03,0);
  });
  await page.locator('#wreck-return').waitFor();
  await other.waitForFunction(()=>!Ledger.state.fleet.owned.junk && Ledger.state.freight.cargo===null);
  assert.equal(await other.evaluate(()=>Ledger.state.coins),balance);
  assert.equal(await other.evaluate(()=>Ledger.state.freight.completed),1);
  const casualty=await other.evaluate(()=>Ledger.state.navigation.casualty.id);
  const eventsFor=(target,id)=>target.evaluate(key=>Ledger.state.logbook.voyages
    .find(record=>record.id===key)?.events.map(event=>event.id),id);
  const closedEvents=await eventsFor(other,journal);
  assert.deepEqual(closedEvents.filter(id=>id.startsWith('wreck:')),['wreck:'+casualty]);
  assert.equal(closedEvents.at(-1),'wreck:'+casualty,'The wreck closes the old journal');
  await capture(page,'wreck-summary');

  await boot(page);
  if (await page.locator('#wreck-return').isVisible()) await page.locator('#wreck-return').click();
  await page.waitForFunction(()=>Boat.ship.id==='sloop' && PortOffice.atPort()?.id==='cape');
  const record=await page.evaluate(()=>({active:Boat.ship.id,junk:!!Ledger.state.fleet.owned.junk,
    coins:Ledger.state.coins,cargo:Ledger.state.freight.cargo,completed:Ledger.state.freight.completed}));
  assert.deepEqual(record,{active:'sloop',junk:false,coins:balance,cargo:null,completed:1});
  await page.locator('#launch').click();
  await page.waitForFunction(()=>underway);
  const nextJournal=await page.evaluate(async()=>{
    GAME.render(); GAME.step(.1);
    await VoyageLog.flush(true);
    return VoyageLog.id;
  });
  assert.ok(nextJournal && nextJournal!==journal,'The replacement ship starts a distinct voyage');
  await other.waitForFunction(key=>Ledger.state.logbook.voyages.some(record=>record.id===key),nextJournal);
  assert.deepEqual(await eventsFor(other,journal),closedEvents,'Launching again leaves the wrecked voyage closed');
  const nextEvents=await eventsFor(other,nextJournal);
  assert.equal(nextEvents[0],'departure');
  assert.equal(nextEvents.filter(id=>id==='departure').length,1);
}

async function swimAndClimb(context,touch) {
  const page=await context.newPage();
  await boot(page);
  let observer,manifest;
  if (!touch) {
    manifest=await page.evaluate(async()=>{
      await Freight.start('mail');
      const species=Fishing.species.find(fish=>fish.id==='scad');
      await FishMarket.recordCatch(FishMarket.receiptPrefix+'swimmer-test',{species,weight:.5},null,true);
      return {id:Ledger.state.freight.cargo.id,fish:Ledger.state.fishMarket.hold.scad,epoch:Ledger.state.navigation.epoch};
    });
    assert.equal(manifest.fish.count,1);
  }
  const launch=page.locator('#launch');
  if (touch) await launch.tap(); else await launch.click();
  const initial=await page.evaluate(()=>{
    PassagePilot.departureHeading=null;
    Object.assign(Boat,{heading:0,u:0,v:0,roll:0});
    VoyageSurvival.fall(Math.PI/2);
    VoyageSurvival.swimmer.x+=1.7;
    VoyageSurvival.refresh();
    return {x:VoyageSurvival.swimmer.x,climb:VoyageSurvival.canClimb(),rescue:VoyageSurvival.rescueId};
  });
  assert.equal(initial.climb,false,'The swimmer starts too far from the gunwale to climb.');
  if (!touch) {
    await page.waitForFunction(id=>Ledger.state.navigation.position?.swimmer?.id===id,initial.rescue);
    observer=await context.newPage();
    await boot(observer);
    await observer.waitForFunction(id=>VoyageSurvival.swimmer?.id===id && VoyageSurvival.phase==='overboard',initial.rescue);
    // Model a suspended tab which has not processed the rescue broadcast.
    // Its own subsequent IndexedDB transactions still read the current account.
    await observer.evaluate(()=>{ Ledger.channel.onmessage=null; });
    await page.bringToFront();
  }
  const march=()=>page.evaluate(()=>{
    const before=S.simT;
    const held=[...VoyageSurvival.swimKeys.values()];
    for(let i=0;i<35;i++) GAME.step(1/30,0);
    GAME.step(1/30);
    return {x:VoyageSurvival.swimmer.x,climb:VoyageSurvival.canClimb(),underway,
      paused:modalPaused(),advanced:S.simT-before,held};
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
  await page.waitForFunction(()=>VoyageSurvival.phase==='aboard' && !VoyageSurvival.swimmer);
  assert.equal(await page.evaluate(()=>Boat.ship.id),'sloop');
  if (!touch) {
    await page.waitForFunction(epoch=>Ledger.state.navigation.epoch===epoch+1 && !Ledger.state.navigation.position.swimmer,manifest.epoch);
    const late=await observer.evaluate(async()=>{
      const id=VoyageSurvival.swimmer?.id;
      for(let i=0;i<650 && VoyageSurvival.phase==='overboard';i++) GAME.step(.03,0);
      const expired=VoyageSurvival.phase==='wrecked';
      await VoyageSurvival.settling;
      return {id,expired};
    });
    assert.deepEqual(late,{id:initial.rescue,expired:true},'The delayed tab actually reached its original drowning deadline');
    for(const tab of [page,observer]){
      await tab.waitForFunction(()=>VoyageSurvival.phase==='aboard' && !VoyageSurvival.swimmer && !VoyageSurvival.pending);
      await tab.evaluate(async()=>{await VoyageLog.flush(true); await Ledger.reload();});
      assert.deepEqual(await tab.evaluate(()=>[Boat.ship.id,Ledger.state.freight.cargo?.id,Ledger.state.fishMarket.hold.scad,
        Ledger.state.navigation.epoch,Ledger.state.navigation.cargoLoss,Ledger.state.navigation.casualty,
        Ledger.state.logbook.voyages.flatMap(record=>record.events).filter(event=>event.id.startsWith('wreck:'))]),
        ['sloop',manifest.id,manifest.fish,manifest.epoch+1,0,null,[]]);
    }
    await observer.close();
    await page.evaluate(()=>{
      VoyageSurvival.fall(Math.PI/2);
      for(let i=0;i<650 && !byId('wreck-report').open;i++) GAME.step(.03,0);
    });
    assert.equal(await page.locator('#wreck-title').innerText(),'溺亡');
    await page.locator('#wreck-return').click();
    await page.waitForFunction(()=>VoyageSurvival.phase==='aboard' && !underway && PortOffice.atPort()?.id==='home');
  }
  await page.close();
}

async function practiceIsolation(browser) {
  const context=await browser.newContext();
  try {
    const page=await context.newPage();
    await boot(page);
    const original=await page.evaluate(async()=>{
      await Ledger.change(draft=>{draft.coins+=7;});
      return {db:Ledger.db.name,coins:Ledger.state.coins,active:Ledger.state.fleet.active};
    });
    assert.deepEqual(original,{db:'lone-sail.harbour',coins:127,active:'sloop'});
    await boot(page,'?test&scene=04');
    assert.deepEqual(await page.evaluate(()=>[isVoyagePreview(),Ledger.db.name,Ledger.state.coins]),
      [false,original.db,original.coins],'An ordinary authored sea belongs to the current captain');
    await boot(page,'?test&practice&scene=04');
    assert.deepEqual(await page.evaluate(()=>[isVoyagePreview(),Ledger.db.name,Ledger.state.coins]),
      [true,'lone-sail.preview.harbour',120]);
    await page.evaluate(async()=>{await Ledger.change(draft=>{draft.coins=33;});});
    await page.keyboard.press('b');
    await page.locator('#fleet [data-ship="black-pearl"]').click();
    await page.waitForFunction(()=>Boat.ship.id==='black-pearl' && !byId('fleet').open);
    await boot(page);
    assert.deepEqual(await page.evaluate(()=>({db:Ledger.db.name,coins:Ledger.state.coins,active:Boat.ship.id})),original);
    assert.deepEqual(await page.evaluate(()=>Ledger.state.fleet.owned),{sloop:true},'Trying a ship cannot add it to the real fleet');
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
        UI.board(FLEET.find(hull=>hull.id===ship));
        Object.assign(Boat,{heading:0,area,u:speed,roll:0,rv:0});
        const calls=[];
        VoyageSurvival.damageHold=(loss,severity)=>calls.push({loss,severity});
        const crest={id:'identical-crest',height:6,bearing,seconds:0,impact:true};
        VoyageSurvival.observe({...crest,id:'late-crest'},.02);
        if (VoyageSurvival.phase!=='aboard') throw Error('An unannounced crest immediately caused a casualty');
        calls.length=0; VoyageSurvival.flood=0;
        VoyageSurvival.observe({...crest,seconds:5,impact:false},4);
        VoyageSurvival.observe(crest,.02);
        VoyageSurvival.observe(crest,.02);
        return {phase:VoyageSurvival.phase,flood:VoyageSurvival.flood,calls};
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
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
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
    await offshore.waitForFunction(()=>underway && bootRoot.dataset.boot==='ready');
    // The regional shelter probe samples a settled natural front after a thundery departure.
    await offshore.evaluate(()=>Weather.advancePreview(600));
    await regionForecast(offshore);
    await checkPhysicalWave(offshore);
    await offshore.close();

    const context=await browser.newContext({viewport});
    const page=await context.newPage();
    const other=await context.newPage();
    for (const tab of [page,other]) tab.on('pageerror',error=>errors.push(error.message));
    await boot(page);
    await boot(other);
    assert.deepEqual(await page.evaluate(()=>[Ledger.state.coins,Boat.ship.id,PortOffice.atPort()?.id]),[120,'sloop','home']);
    const balance=await earnAndBuy(page);
    await warningAndCasualty(page,other,balance);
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
