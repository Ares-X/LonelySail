// Exercise the hull solver through the same shipyard and freight orders used in play.
'use strict';
const {grantFixtureHull,waitForFixtureHull}=require('./fleet-fixture.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const base = pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname, '..', 'lone_sail_v2.html'))).href;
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
    const ship=Boat.ship, draft=ship.loadDraft+.02, dz=ship.length/160;
    let volume=0;
    for(let i=0;i<160;i++){
      const z=dz*(i+.5)-ship.length/2;
      let [lastX,lastY]=fleetHullSection(ship,0,z,0,1,0);
      for(let j=1;j<=60 && lastY<draft;j++){
        const [x,y]=fleetHullSection(ship,0,z,j/60,1,0);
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
    Waves.A.fill(0); Waves.Q.fill(0); Waves.shape.fill(0);
    Waves.surge = null; Waves.setBound = Waves.Hs = Waves.windSeaHeight = 0;
    const dt = 1/60, controls = {steer:0, sail:0, sheet:0, spill:false};
    const weather = {...Weather.cur, wind:0, rain:0}, gust = {dir:0, k:1};
    Object.assign(Boat, {area:0, u:0, v:0, yawRate:0, pitch:drop?0:-.05, pv:0, roll:drop?0:.10, rv:0, vy:0});
    // A raised boat starts at rest. Each subsequent movement is produced by the solver.
    Boat.y = drop ? 2.1 : .10;
    let drySteps = 0, dryRun = 0, peakAirDrag = 0, entries = 0, impulses = 0, maxEntry = 0;
    let previouslyDry = false, hasBeenDry = false, lowest = Infinity, highest = -Infinity;
    for (let i=0; i<1800; i++) {
      const before = Boat.vy;
      Waves.update(S.simT + i*dt);
      Boat.update(dt, controls, weather, gust);
      if (![Boat.y, Boat.vy, Boat.roll, Boat.pitch, Boat.displacedM3, Boat.massKg, Boat.entryImpact].every(Number.isFinite))
        throw Error(Boat.ship.id + ' has nonfinite hull state at step ' + i);
      if (Boat.waterborne) {
        dryRun = 0;
        if (previouslyDry) entries++;
        if (hasBeenDry && Boat.entryImpact>0) { impulses++; maxEntry=Math.max(maxEntry,Boat.entryImpact); }
      } else {
        hasBeenDry = true;
        if (previouslyDry) {
          drySteps=Math.max(drySteps,++dryRun);
          const drag=(Boat.vy-before)/dt+9.81;
          if(before<-.1 && drag<0) throw Error('air drag accelerated the fall');
          peakAirDrag=Math.max(peakAirDrag,drag);
        }
      }
      previouslyDry = !Boat.waterborne;
      if (i>=1680) {lowest=Math.min(lowest,Boat.y); highest=Math.max(highest,Boat.y);}
    }
    return {ship:Boat.ship.id,mass:Boat.massKg,volume:Boat.displacedM3,y:Boat.y,
      roll:Boat.roll,pitch:Boat.pitch,cargo:Freight.cargoKg,lateMotion:highest-lowest,drySteps,peakAirDrag,entries,impulses,maxEntry};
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
    const ship=Boat.ship, sections=waterplanes.get(ship), draft=1.3*ship.depth+ship.loadDraft;
    const port=HARBOURS.find(p=>p.id==='cape'), dock=harbourWorks.cape;
    const chart=Islands.active, height=islHeightJ, ox=Waves.originX, oz=Waves.originZ, sailing=underway;
    const origin={x:Boat.x,z:Boat.z,heading:Boat.heading};
    let berthMargin=Infinity;
    for(let bearing=0;bearing<360;bearing+=10){
      const a=bearing*Math.PI/180, sinH=Math.sin(a),cosH=Math.cos(a);
      for(const row of sections)for(const side of [-1,1]){
        const x=port.x+sinH*row.z+side*cosH*row.edge;
        const z=port.z+cosH*row.z-side*sinH*row.edge;
        berthMargin=Math.min(berthMargin,-Islands.chartDepth(x,z)-draft);
      }
    }
    const weather={...Weather.cur,wind:0}, controls={steer:0,sail:0,sheet:0,spill:false};
    function run(grounded,pier) {
      const edge=dock.x+dock.halfWidth+sections[1].edge;
      Object.assign(Boat,{x:pier?edge+.05:80,z:dock.z,y:0,vy:0,heading:0,u:pier?0:2,
        v:pier?-.75:0,yawRate:pier?0:.18,pv:0,rv:0,pitch:0,roll:0,rudder:0,
        area:0,spill:0,ground:0,airRig:null,waterShip:null});
      islHeightJ=()=>grounded ? -.6*draft : -40;
      let deepest=0;
      for(let i=0;i<60;i++){
        Boat.update(1/60,controls,weather,{k:1,dir:0});
        deepest=Math.max(deepest,edge-Boat.x);
      }
      return {speed:Math.hypot(Boat.u,Boat.v),yaw:Math.abs(Boat.yawRate),deepest};
    }
    try{
      underway=true;Waves.originX=port.x;Waves.originZ=port.z;
      Islands.active=[{x:port.x,z:port.z,R:300}];
      return {shallow:run(true,false),deep:run(false,false),fender:run(true,true),berthMargin};
    }finally{
      underway=sailing;Islands.active=chart;islHeightJ=height;Waves.originX=ox;Waves.originZ=oz;
      Object.assign(Boat,origin);Boat.waterShip=null;
    }
  });
}

async function acceptCargo(page, kind) {
  await page.locator('#port-open').click();
  await page.locator('[data-office=freight]').click();
  const accept=page.locator('[data-office-key=accept-'+kind+']');
  if (!await accept.isVisible()) await page.locator('.freight-counter summary').click();
  await accept.click();
  await page.waitForFunction(kind=>Freight.current()?.kind===kind,kind);
  if (await page.locator('#port-office').isVisible()) await page.keyboard.press('Escape');
}

// From the same stationary attitude and sail trim in the flat-water tank,
// measure the first forward impulse from an identical beam-reaching wind.
async function firstWindImpulse(page) {
  return page.evaluate(()=>{
    const dt=1/60;
    Object.assign(Boat,{heading:0, area:1, boom:-.7, jib:-.5, sheet:.7, spill:0, rudder:0,
      u:0,v:0,vy:0,pitch:0,pv:0,roll:0,rv:0,yawRate:0,airRig:null,autoTrim:false});
    Waves.windAng=Math.PI*.58;
    Boat.update(dt,{steer:0,sheet:0,sail:0,spill:false},{...Weather.cur,wind:10},{dir:0,k:1});
    return {cargo:Freight.cargoKg,mass:Boat.massKg,drive:Boat.drive,acceleration:Boat.u/dt};
  });
}

async function stormRun(page, id) {
  await page.goto(base+'?test&practice&scene=squall-passage');
  await switchShip(page, id);
  return page.evaluate(() => {
    GAME.warm(8); // allow the selected hull and the incident spectrum to settle
    let minY=Infinity, maxY=-Infinity, pitch2=0, maxAir=0, air=0, impacts=0, maxHs=0, peakEntry=0;
    let clearanceAtPeak=-Infinity, minimumClearance=Infinity, peakAirTime=null, lowestPoint=null, clearRun=0, longestClearRun=0;
    const flightTimes=[];
    // Check the drawn hull independently of the solver cells when it reports flight.
    const hull=[];
    const strakes=[0,.095,.19,.32,.44,.55,.64,.72,.80,.873,.94,1];
    for(let i=0;i<=88;i++) for(const s of strakes) for(const side of [-1,1])
      hull.push(fleetHullSection(Boat.ship,0,Boat.ship.length*(i/88-.5),s,side,0));
    let lastWet=Boat.waterborne;
    const dt=1/60, steps=100*60;
    for(let i=0;i<steps;i++){
      GAME.step(dt,0);
      if(![Boat.y,Boat.vy,Boat.pitch,Boat.roll,Boat.displacedM3].every(Number.isFinite)) throw Error('nonfinite storm state');
      minY=Math.min(minY,Boat.y); maxY=Math.max(maxY,Boat.y);
      pitch2+=Boat.pitch**2; maxHs=Math.max(maxHs,Waves.Hs);
      if(Boat.waterborne) {air=0; clearRun=0;}
      else {
        if (bowHead.some(x=>x!==0) || Trail.head?.t===S.simT) throw Error('dry hull emitted a new bow wave or stern wake');
        air+=dt; maxAir=Math.max(maxAir,air);
        if(lastWet) flightTimes.push({start:(i+1)*dt});
        let clearance=Infinity, nearest=null;
        for(const point of hull){
          const v=M4.xform(Boat.model,point);
          const gap=v[1]-Waves.height(v[0],v[2]);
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
      if(Boat.entryImpact && flightTimes.length){
        const flight=flightTimes.at(-1);
        if(flight.impact!==undefined) throw Error('duplicate landing impulse for the same flight');
        flight.impact=(i+1)*dt;
      }
      peakEntry=Math.max(peakEntry,Boat.entryImpact);
      if(!lastWet && Boat.waterborne){impacts++; if(flightTimes.length) flightTimes.at(-1).end=(i+1)*dt;}
      lastWet=Boat.waterborne;
    }
    GAME.render();
    return {ship:Boat.ship.id,hs:maxHs,heave:maxY-minY,pitchRms:Math.sqrt(pitch2/steps)*180/Math.PI,
      maxAir,longestClearRun,minimumClearance:maxAir ? minimumClearance : null,waterEntries:impacts,peakEntry,clearanceAtPeak:peakAirTime===null?null:clearanceAtPeak,peakAirTime,lowestPoint,flightTimes,gl:gl.getError(),error:document.getElementById('err').textContent};
  });
}

async function main() {
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:840,height:540}}), errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(base+'?test');
    await page.evaluate(()=>Ledger.ready);
    const empty={};
    for(const id of ships){
      await switchShip(page,id);
      empty[id]=await tankRun(page);
      console.log('calm',JSON.stringify(empty[id]));
      checkRest(empty[id]);
      const contact=await groundPass(page);
      assert.ok(contact.shallow.speed<.5*contact.deep.speed && contact.shallow.yaw<.5*contact.deep.yaw,
        'bed friction slows sliding and rotation '+id+' '+JSON.stringify(contact));
      assert.ok(contact.fender.deepest<.01,'grounded hull respects the fender '+id+' '+JSON.stringify(contact));
      assert.ok(contact.berthMargin>0,'charted Cape anchorage clears the keel at every tested heading');
      console.log('contact',id,JSON.stringify(contact));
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
    await page.waitForFunction(()=>!Freight.current() && Freight.cargoKg===0);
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
    const light=await stormRun(page,'sloop'), heavy=await stormRun(page,'black-pearl');
    console.log('natural sea',JSON.stringify([light,heavy]));
    for(const s of [light,heavy]){
      assert.ok(s.hs>5 && s.heave>1 && s.pitchRms>.5);
      assert.deepEqual([s.error,s.gl],['',0]);
    }
    assert.ok(light.minimumClearance>-.025,'reported flight agrees with the independently sampled strakes');
    assert.ok(light.clearanceAtPeak>.02 && light.longestClearRun>=2/60 && light.flightTimes.some(f=>f.end && f.impact),
      'the sampled hull clears the natural sea and subsequently returns');
    assert.ok(light.pitchRms>heavy.pitchRms*1.2, 'different hulls respond differently to the same starting sea');
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
