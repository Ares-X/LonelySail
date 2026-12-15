// Exercise the hull solver through the same shipyard and freight orders used in play.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const base = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;
const ships = ['sloop', 'junk', 'catamaran', 'corsair', 'black-pearl'];
const seawater = 1025;

async function switchShip(page, id) {
  await grantFixtureHull(page,id);
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#fleet-open').click();
  await page.locator('[data-ship="' + id + '"]').click();
  await waitForFixtureHull(page,id);
}

// Independently integrate the drawn hull sections at the design waterline.
async function drawnDisplacement(page) {
  return page.evaluate(() => {
    const ship=sailQA.Boat.ship, draft=ship.loadDraft+.02, dz=ship.length/160;
    let volume=0;
    for(let i=0;i<160;i++){
      const z=dz*(i+.5)-ship.length/2;
      let [lastX,lastY]=sailQA.hullData(ship).section(0,z,0,1,0);
      for(let j=1;j<=60 && lastY<draft;j++){
        const [x,y]=sailQA.hullData(ship).section(0,z,j/60,1,0);
        const depth=Math.min(y,draft)-lastY;
        if(depth>0){
          const halfWidth=lastX+(x-lastX)*.5*depth/(y-lastY);
          volume+=2*halfWidth*depth*dz;
        }
        lastX=x;lastY=y;
      }
    }
    return volume*(ship.hullOffset?2:1);
  });
}

async function tankRun(page, drop = false) {
  return page.evaluate(drop => {
    // Use a flat incident surface without changing the hull, its solver or its loads.
    sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
    sailQA.Waves.surge = null; sailQA.Waves.setBound = sailQA.Waves.Hs = sailQA.Waves.windSeaHeight = 0;
    const dt = 1/60, controls = {steer:0, sail:0, sheet:0, spill:false};
    const weather = {...sailQA.Weather.cur, wind:0, rain:0}, gust = {dir:0, k:1};
    Object.assign(sailQA.Boat, {area:0, u:0, v:0, yawRate:0, pitch:drop?0:-.05, pv:0, roll:drop?0:.10, rv:0, vy:0});
    // A raised boat starts at rest. Each subsequent movement is produced by the solver.
    sailQA.Boat.y = drop ? 2.1 : .10;
    let drySteps = 0, dryRun = 0, peakAirDrag = 0, entries = 0, impulses = 0, maxEntry = 0;
    let previouslyDry = false, hasBeenDry = false, lowest = Infinity, highest = -Infinity;
    for (let i=0; i<1800; i++) {
      const before = sailQA.Boat.vy;
      sailQA.Waves.update(sailQA.S.simT + i*dt);
      sailQA.updateBoat(sailQA.Boat, dt, controls, weather, gust);
      if (![sailQA.Boat.y, sailQA.Boat.vy, sailQA.Boat.roll, sailQA.Boat.pitch, sailQA.Boat.displacedM3, sailQA.Boat.massKg, sailQA.Boat.entryImpact].every(Number.isFinite))
        throw Error(sailQA.Boat.ship.id + ' has nonfinite hull state at step ' + i);
      if (sailQA.Boat.waterborne) {
        dryRun = 0;
        if (previouslyDry) entries++;
        if (hasBeenDry && sailQA.Boat.entryImpact>0) { impulses++; maxEntry=Math.max(maxEntry,sailQA.Boat.entryImpact); }
      } else {
        hasBeenDry = true;
        if (previouslyDry) {
          drySteps=Math.max(drySteps,++dryRun);
          const drag=(sailQA.Boat.vy-before)/dt+9.81;
          if(before<-.1 && drag<0) throw Error('air drag accelerated the fall');
          peakAirDrag=Math.max(peakAirDrag,drag);
        }
      }
      previouslyDry = !sailQA.Boat.waterborne;
      if (i>=1680) {lowest=Math.min(lowest,sailQA.Boat.y); highest=Math.max(highest,sailQA.Boat.y);}
    }
    return {ship:sailQA.Boat.ship.id,mass:sailQA.Boat.massKg,volume:sailQA.Boat.displacedM3,y:sailQA.Boat.y,
      roll:sailQA.Boat.roll,pitch:sailQA.Boat.pitch,cargo:sailQA.Freight.cargoKg,lateMotion:highest-lowest,drySteps,peakAirDrag,entries,impulses,maxEntry};
  }, drop);
}

function checkRest(reading) {
  assert.ok(reading.mass>0 && reading.volume>0, JSON.stringify(reading));
  assert.ok(Math.abs(reading.mass-seawater*reading.volume)<.01*reading.mass, 'weight and buoyancy at rest '+JSON.stringify(reading));
  assert.ok(Math.abs(reading.roll)<.025, 'symmetric hull settles upright '+JSON.stringify(reading));
  assert.ok(reading.lateMotion<.012, 'flat-water heave settles '+JSON.stringify(reading));
}

// Compare the same manoeuvre on a level bottom and in deep water. Level
// ground removes the shore-normal impulse, isolating friction and fenders.
async function groundPass(page) {
  return page.evaluate(() => {
    const ship=sailQA.Boat.ship, sections=sailQA.waterplanes.get(ship), draft=1.3*ship.depth+ship.loadDraft;
    const port=sailQA.HARBOURS.find(p=>p.id==='cape'), dock=sailQA.harbourWorks.cape;
    const chart=sailQA.Islands.active, height=sailQA.islHeightJ, ox=sailQA.Waves.originX, oz=sailQA.Waves.originZ, sailing=sailQA.underway;
    const origin={x:sailQA.Boat.x,z:sailQA.Boat.z,heading:sailQA.Boat.heading};
    let berthMargin=Infinity;
    for(let bearing=0;bearing<360;bearing+=10){
      const a=bearing*Math.PI/180, sinH=Math.sin(a),cosH=Math.cos(a);
      for(const row of sections)for(const side of [-1,1]){
        const x=port.x+sinH*row.z+side*cosH*row.edge;
        const z=port.z+cosH*row.z-side*sinH*row.edge;
        berthMargin=Math.min(berthMargin,-sailQA.Islands.chartDepth(x,z)-draft);
      }
    }
    const weather={...sailQA.Weather.cur,wind:0}, controls={steer:0,sail:0,sheet:0,spill:false};
    function run(grounded,pier) {
      const edge=dock.x+dock.halfWidth+sections[1].edge;
      Object.assign(sailQA.Boat,{x:pier?edge+.05:80,z:dock.z,y:0,vy:0,heading:0,u:pier?0:2,
        v:pier?-.75:0,yawRate:pier?0:.18,pv:0,rv:0,pitch:0,roll:0,rudder:0,
        area:0,spill:0,ground:0,airRig:null,waterShip:null});
      sailQA.islHeightJ=()=>grounded ? -.6*draft : -40;
      let deepest=0, firstYaw;
      for(let i=0;i<60;i++){
        sailQA.updateBoat(sailQA.Boat, 1/60,controls,weather,{k:1,dir:0});
        if(i===0) firstYaw=sailQA.Boat.yawRate;
        deepest=Math.max(deepest,edge-sailQA.Boat.x);
      }
      return {speed:Math.hypot(sailQA.Boat.u,sailQA.Boat.v),firstYaw,yaw:sailQA.Boat.yawRate,deepest};
    }
    try{
      sailQA.underway=true;sailQA.Waves.originX=port.x;sailQA.Waves.originZ=port.z;
      sailQA.Islands.active=[{x:port.x,z:port.z,R:300}];
      return {shallow:run(true,false),deep:run(false,false),fender:run(true,true),berthMargin};
    }finally{
      sailQA.underway=sailing;sailQA.Islands.active=chart;sailQA.islHeightJ=height;sailQA.Waves.originX=ox;sailQA.Waves.originZ=oz;
      Object.assign(sailQA.Boat,origin);sailQA.Boat.waterShip=null;
    }
  });
}

async function acceptCargo(page, kind) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
  const accept=page.locator('[data-office-key=accept-'+kind+']');
  if (!await accept.isVisible()) await page.locator('.freight-counter summary').click();
  await accept.click();
  await page.waitForFunction(kind=>sailQA.Freight.current()?.kind===kind,kind);
  if (await page.locator('#port-office').isVisible()) await page.keyboard.press('Escape');
}

// From the same stationary attitude and sail trim in the flat-water tank,
// measure the first forward impulse from an identical beam-reaching wind.
async function firstWindImpulse(page) {
  return page.evaluate(()=>{
    const dt=1/60;
    Object.assign(sailQA.Boat,{heading:0, area:1, boom:-.7, jib:-.5, sheet:.7, spill:0, rudder:0,
      u:0,v:0,vy:0,pitch:0,pv:0,roll:0,rv:0,yawRate:0,airRig:null,autoTrim:false});
    sailQA.Waves.windAng=Math.PI*.58;
    sailQA.updateBoat(sailQA.Boat, dt,{steer:0,sheet:0,sail:0,spill:false},{...sailQA.Weather.cur,wind:10},{dir:0,k:1});
    return {cargo:sailQA.Freight.cargoKg,mass:sailQA.Boat.massKg,drive:sailQA.Boat.drive,acceleration:sailQA.Boat.u/dt};
  });
}

async function stormRun(page, id, seconds=100, closeHauled=false) {
  await page.goto(base+'?test&practice&scene=squall-passage');
  await switchShip(page, id);
  return page.evaluate(({seconds,closeHauled}) => {
    const {Boat,Keys,angWrap}=sailQA;
    sailQA.warm(8); // allow the selected hull and the incident spectrum to settle
    let minY=Infinity, maxY=-Infinity, pitch2=0, maxAir=0, air=0, impacts=0, maxHs=0, peakEntry=0;
    let clearanceAtPeak=-Infinity, minimumClearance=Infinity, peakAirTime=null, lowestPoint=null, clearRun=0, longestClearRun=0;
    const flightTimes=[];
    // Check the drawn hull independently of the solver cells when it reports flight.
    const hull=[];
    const strakes=[0,.095,.19,.32,.44,.55,.64,.72,.80,.873,.94,1];
    for(let i=0;i<=88;i++) for(const s of strakes) for(const side of [-1,1])
      hull.push(sailQA.hullData(sailQA.Boat.ship).section(0,sailQA.Boat.ship.length*(i/88-.5),s,side,0));
    let lastWet=sailQA.Boat.waterborne;
    const dt=1/60, steps=seconds*60;
    for(let i=0;i<steps;i++){
      // On the upwind run, check the helm every quarter second as in ocean-atlas-check.
      // Aim 45° off the incoming wind and reverse the helm when making sternway.
      if(closeHauled && i%15===0){
        const aim=Math.atan2(-Boat.tw[0],-Boat.tw[1])-Math.PI/4;
        const turn=(angWrap(aim-Boat.heading)-.9*Boat.yawRate)*(Boat.u-Boat.waterFlow[5]<0?-1:1);
        Keys.KeyA=turn>.055; Keys.KeyD=turn<-.055;
      }
      sailQA.step(dt,0);
      if(sailQA.VoyageSurvival.phase!=='aboard') throw Error(Boat.ship.id+' storm interrupted: '+sailQA.VoyageSurvival.phase);
      if(![sailQA.Boat.y,sailQA.Boat.vy,sailQA.Boat.pitch,sailQA.Boat.roll,sailQA.Boat.displacedM3].every(Number.isFinite)) throw Error('nonfinite storm state');
      minY=Math.min(minY,sailQA.Boat.y); maxY=Math.max(maxY,sailQA.Boat.y);
      pitch2+=sailQA.Boat.pitch**2; maxHs=Math.max(maxHs,sailQA.Waves.Hs);
      if(sailQA.Boat.waterborne) {air=0; clearRun=0;}
      else {
        if (sailQA.bowHead.some(x=>x!==0) || sailQA.Trail.head?.t===sailQA.S.simT) throw Error('dry hull emitted a new bow wave or stern wake');
        air+=dt; maxAir=Math.max(maxAir,air);
        if(lastWet) flightTimes.push({start:(i+1)*dt});
        let clearance=Infinity, nearest=null;
        for(const point of hull){
          const v=sailQA.M4.xform(sailQA.Boat.model,point);
          const gap=v[1]-sailQA.Waves.height(v[0],v[2]);
          if(gap<clearance){clearance=gap;nearest=point;}
        }
        minimumClearance=Math.min(minimumClearance,clearance);
        const event=flightTimes.at(-1);
        if(clearance>0){
          clearRun+=dt; longestClearRun=Math.max(longestClearRun,clearRun);
          if(event){event.firstClear??=(i+1)*dt;event.lastClear=(i+1)*dt;}
        } else clearRun=0;
        if(clearance>clearanceAtPeak){clearanceAtPeak=clearance;peakAirTime=(i+1)*dt;lowestPoint=nearest;}
      }
      if(sailQA.Boat.entryImpact && flightTimes.length){
        const flight=flightTimes.at(-1);
        if(flight.impact!==undefined) throw Error('duplicate landing impulse for the same flight');
        flight.impact=(i+1)*dt;
      }
      peakEntry=Math.max(peakEntry,sailQA.Boat.entryImpact);
      if(!lastWet && sailQA.Boat.waterborne){impacts++; if(flightTimes.length) flightTimes.at(-1).end=(i+1)*dt;}
      lastWet=sailQA.Boat.waterborne;
    }
    Keys.KeyA=Keys.KeyD=false;
    sailQA.render();
    return {ship:sailQA.Boat.ship.id,hs:maxHs,heave:maxY-minY,pitchRms:Math.sqrt(pitch2/steps)*180/Math.PI,
      maxAir,longestClearRun,minimumClearance:maxAir ? minimumClearance : null,waterEntries:impacts,peakEntry,clearanceAtPeak:peakAirTime===null?null:clearanceAtPeak,peakAirTime,lowestPoint,flightTimes,error:document.getElementById('err').textContent};
  }, {seconds,closeHauled});
}

async function main() {
  const browser = await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:840,height:540}}), errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(base+'?test');
    await page.evaluate(()=>sailQA.Ledger.ready);
    const empty={};
    for(const id of ships){
      await switchShip(page,id);
      empty[id]=await tankRun(page);
      console.log('calm',JSON.stringify(empty[id]));
      checkRest(empty[id]);
      const contact=await groundPass(page);
      // A level bed brakes translation, not the swing about the keel (#778).
      // Only the first step has identical incoming velocities. Later the slower hull sees different water forces.
      const {shallow,deep}=contact;
      assert.ok(shallow.speed<.5*deep.speed,'bed slows sliding '+id+' '+JSON.stringify(contact));
      assert.equal(shallow.firstYaw,deep.firstYaw,'no yaw impulse from the level bed '+id);
      assert.ok(deep.yaw>0 && shallow.yaw>.5*deep.yaw && shallow.yaw<shallow.firstYaw,
        'the hull keeps turning in the same direction with water damping '+id+' '+JSON.stringify(contact));
      assert.ok(contact.fender.deepest<.01,'grounded hull respects the fender '+id+' '+JSON.stringify(contact));
      assert.ok(contact.berthMargin>0,'charted Cape anchorage clears the keel at every tested heading');
      console.log('contact',id,JSON.stringify(contact));
      if(id==='sloop') {
        await page.locator('#fish-open').click();
        assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
        const fishingContact=await groundPass(page);
        assert.ok(fishingContact.deep.speed>1 && fishingContact.shallow.speed<.5*fishingContact.deep.speed &&
          fishingContact.fender.deepest<.01,'fishing hull still moves, grounds and respects the Cape fender '+JSON.stringify(fishingContact));
        console.log('fishing contact',JSON.stringify(fishingContact));
        await page.keyboard.press('Escape');
      }
      const drawn=await drawnDisplacement(page);
      assert.ok(Math.abs(empty[id].mass-drawn*seawater)<.06*empty[id].mass,
        'design displacement agrees with the rendered hull geometry '+id+' '+drawn);
      const drop=await tankRun(page,true);
      console.log('drop',JSON.stringify(drop));
      checkRest(drop);
      assert.ok(drop.drySteps>=12 && drop.peakAirDrag>0 && drop.peakAirDrag<.35, 'dry hull falls under gravity with light air drag '+JSON.stringify(drop));
      assert.ok(drop.entries>=1 && drop.impulses===drop.entries && drop.maxEntry>0, 'one impact per re-entry '+JSON.stringify(drop));
    }
    assert.ok(empty['black-pearl'].mass>empty.sloop.mass*5);
    await switchShip(page,'sloop');
    await page.locator('#launch').click();
    await acceptCargo(page,'mail');
    await tankRun(page);
    const lightImpulse=await firstWindImpulse(page);
    await page.locator('#port-open').click();
    await page.locator('[data-office=freight]').click();
    await page.getByRole('button',{name:'撤单',exact:true}).click();
    await page.waitForFunction(()=>!sailQA.Freight.current() && sailQA.Freight.cargoKg===0);
    await page.keyboard.press('Escape');
    await acceptCargo(page,'glass');
    const loaded=await tankRun(page);
    console.log('cargo',JSON.stringify(loaded));
    checkRest(loaded);
    assert.ok(loaded.cargo>0 && Math.abs(loaded.mass-empty.sloop.mass-loaded.cargo)<.01);
    assert.ok(loaded.y<empty.sloop.y-.001,'cargo increases draft');
    assert.ok(Math.abs((loaded.volume-empty.sloop.volume)*seawater-loaded.cargo)<Math.max(2,loaded.cargo*.025),
      'added displacement supports the load');
    const heavyImpulse=await firstWindImpulse(page);
    console.log('freight acceleration',JSON.stringify([lightImpulse,heavyImpulse]));
    assert.ok(lightImpulse.cargo>0 && heavyImpulse.cargo>lightImpulse.cargo);
    assert.ok(lightImpulse.drive>0 && Math.abs(lightImpulse.drive-heavyImpulse.drive)<1e-6,'same sail thrust');
    assert.ok(lightImpulse.acceleration>heavyImpulse.acceleration && heavyImpulse.acceleration>0);
    const momentumRatio=lightImpulse.mass*lightImpulse.acceleration/(heavyImpulse.mass*heavyImpulse.acceleration);
    assert.ok(Math.abs(momentumRatio-1)<.005,'forward acceleration scales with inertial mass');
    const light=await stormRun(page,'sloop',300), heavy=await stormRun(page,'black-pearl');
    // Keep the unsteered comparison. The sloop needs a course into the sea to clear a crest.
    const upwind=await stormRun(page,'sloop',300,true);
    console.log('natural sea',JSON.stringify({light,heavy,upwind}));
    for(const s of [light,heavy,upwind]){
      assert.ok(s.hs>5 && s.heave>1 && s.pitchRms>.5);
      assert.equal(s.error,'');
      if(s.maxAir>0) assert.ok(Number.isFinite(s.minimumClearance) && s.minimumClearance>-.025,
        'reported flight agrees with the independently sampled strakes');
    }
    assert.ok(upwind.clearanceAtPeak>.02 && upwind.longestClearRun>=2/60 && upwind.flightTimes.some(f=>f.end && f.impact),
      'the sampled hull clears the natural sea and subsequently returns');
    assert.ok(light.pitchRms>heavy.pitchRms*1.2, 'different hulls respond differently to the same starting sea');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
