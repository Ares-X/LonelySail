'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

// Hold a hull at a fixed heading and speed in one regular deep-water wave and
// record its steady motion amplitudes. It is dropped from 1 m so the first
// steps resolve the near-dry contact pass. rel is the angle between the bow and the
// oncoming crests: 0 head sea, 90 beam sea.
async function seaTrial(id,{H,lambda,rel,u=1.5,seconds=30}) {
  const hull=await import('../src/vessels/hull-dynamics.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const ship=FLEET_SPECS.find(s=>s.id===id);
  if(!hull.waterplanes.has(ship)) hull.initializeWaterplanes(FLEET_SPECS);
  const sections=hull.waterplanes.get(ship), mass=sections.hydro.dryMassKg;
  const k=2*Math.PI/lambda, omega=Math.sqrt(hull.gravity*k), towards=Math.PI-rel*Math.PI/180;
  const dir=[Math.sin(towards),Math.cos(towards)];
  const sea={A:[H/2],nearBand:[1],dir:[dir],k:[k],om:[omega],ph:[0],
    prepareHeightBands(){return null;},
    height(x,z){return H/2*Math.sin(k*(dir[0]*x+dir[1]*z)+this.ph[0]);}};
  const boat={ship,x:0,z:0,y:1,vy:0,pitch:0,pv:0,roll:0,rv:0,heading:0,u,v:0,airTime:0,reentryAge:-1,
    sectionWet:[1,1,1],hullSea:new Float32Array(6),bowWater:[0,0],entryPoint:{},waterShip:null};
  const dt=1/60, steps=seconds/dt, peak={roll:0,pitch:0};
  for(let i=0;i<steps;i++){
    sea.ph[0]=-omega*i*dt; boat.z+=u*dt;
    hull.floatHull(boat,sections,sea,mass,dt,0,1,boat.waterShip===ship,0,0,0,0);
    if(i>steps/2){
      peak.roll=Math.max(peak.roll,Math.abs(boat.roll)*180/Math.PI);
      peak.pitch=Math.max(peak.pitch,Math.abs(boat.pitch)*180/Math.PI);
    }
  }
  return peak;
}

test('a small boat rolls in a beam sea and pitches in a head sea',async()=>{
  for(const [H,lambda] of [[1.2,12],[1.2,20],[2.5,30]]){
    const head=await seaTrial('sloop',{H,lambda,rel:0}), beam=await seaTrial('sloop',{H,lambda,rel:90});
    const quarter=await seaTrial('sloop',{H,lambda,rel:45}), sea={H,lambda,head,beam,quarter};
    assert.ok(beam.roll>=10,JSON.stringify(sea));
    assert.ok(head.roll<1 && beam.roll>8*Math.max(.5,head.roll),JSON.stringify(sea));
    assert.ok(head.pitch>8*beam.pitch,JSON.stringify(sea));
    assert.ok(quarter.roll>head.roll+3 && quarter.roll<beam.roll,JSON.stringify(sea));
  }
});

test('the same hull model gives a heavy ship a steadier ride than the small boat',async()=>{
  const sea={H:1.2,lambda:20};
  const small=await seaTrial('sloop',{...sea,rel:90}), big=await seaTrial('black-pearl',{...sea,rel:90});
  const smallHead=await seaTrial('sloop',{...sea,rel:0}), bigHead=await seaTrial('black-pearl',{...sea,rel:0});
  assert.ok(small.roll>2*big.roll,JSON.stringify({small,big}));
  assert.ok(smallHead.pitch>4*bigHead.pitch,JSON.stringify({smallHead,bigHead}));
});

test('a light open hull rolls past the wave slope in a steep beam sea, not in a long swell',async()=>{
  // Steep beam seas around the sloop's 2.85 s roll period; in waves this tall its
  // forced roll peaks a little long of it, so look across the band.
  const slope=(H,lambda)=>Math.atan(Math.PI*H/lambda)*180/Math.PI, band=[12,14,16];
  const steep=[], junk=[];
  for(const lambda of band){
    steep.push({lambda,slope:slope(1.2,lambda),...await seaTrial('sloop',{H:1.2,lambda,rel:90})});
    junk.push(await seaTrial('junk',{H:1.2,lambda,rel:90}));
  }
  const peak=steep.reduce((a,b)=>b.roll/b.slope>a.roll/a.slope?b:a);
  const swell=await seaTrial('sloop',{H:1.2,lambda:35,rel:90});
  assert.ok(peak.roll>1.2*peak.slope,JSON.stringify(steep));
  assert.ok(swell.roll<8,JSON.stringify(swell));
  assert.ok(Math.max(...steep.map(s=>s.roll))>Math.max(...junk.map(j=>j.roll))+8,JSON.stringify({steep,junk}));
});

// Lift the hull 15 cm, or trim it 3.4°, in flat water and let go. A boat is damped by
// the waves it makes, which for these hulls is a fifth to a third of critical: it
// overshoots its rest line by a third or more and settles in two or three bobs,
// rather than sinking straight back as if the sea were syrup.
test('a released hull bobs back through its rest line as a real boat does',async()=>{
  const hull=await import('../src/vessels/hull-dynamics.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  if(!hull.waterplanes.has(FLEET_SPECS[0])) hull.initializeWaterplanes(FLEET_SPECS);
  const flat={A:[0],nearBand:[1],dir:[[0,1]],k:[1],om:[1],ph:[0],prepareHeightBands(){return null;},height(){return 0;}};
  const damping=(ship,mode,amount)=>{
    const sections=hull.waterplanes.get(ship), dt=1/120;
    const boat={ship,x:0,z:0,y:0,vy:0,pitch:0,pv:0,roll:0,rv:0,heading:0,u:0,v:0,airTime:0,reentryAge:-1,
      sectionWet:[1,1,1],hullSea:new Float32Array(6),bowWater:[0,0],entryPoint:{},waterShip:null};
    const step=()=>hull.floatHull(boat,sections,flat,sections.hydro.dryMassKg,dt,0,1,boat.waterShip===ship,0,0,0,0);
    for(let i=0;i<40/dt;i++) step();
    const rest=boat[mode];
    boat[mode]+=amount;
    let overshoot=0;
    for(let i=0;i<10/dt;i++){ step(); overshoot=Math.max(overshoot,(rest-boat[mode])/amount); }
    const decrement=-Math.log(overshoot);
    return decrement/Math.hypot(Math.PI,decrement);
  };
  const measured=FLEET_SPECS.map(ship=>({ship:ship.id,heave:damping(ship,'y',.15),pitch:damping(ship,'pitch',3.4*Math.PI/180)}));
  for(const m of measured){
    assert.ok(m.heave>.2 && m.heave<.35,JSON.stringify(measured));
    assert.ok(m.pitch>.15 && m.pitch<.3,JSON.stringify(measured));
  }
});

// A hull that has met many big seas (#233) comes upright a little sooner, without stiffening.
test('a hull used to big seas rolls back upright sooner',async()=>{
  const hull=await import('../src/vessels/hull-dynamics.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  if(!hull.waterplanes.has(FLEET_SPECS[0])) hull.initializeWaterplanes(FLEET_SPECS);
  const flat={A:[0],nearBand:[1],dir:[[0,1]],k:[1],om:[1],ph:[0],prepareHeightBands(){return null;},height(){return 0;}};
  const swing=(ship,steady)=>{
    const sections=hull.waterplanes.get(ship), dt=1/120;
    const boat={ship,x:0,z:0,y:0,vy:0,pitch:0,pv:0,roll:.6,rv:0,heading:0,u:0,v:0,airTime:0,reentryAge:-1,
      sectionWet:[1,1,1],hullSea:new Float32Array(6),bowWater:[0,0],entryPoint:{},waterShip:null};
    let back=0;
    for(let i=0;i<6/dt;i++){ hull.floatHull(boat,sections,flat,sections.hydro.dryMassKg,dt,0,1,boat.waterShip===ship,0,0,0,0,steady); back=Math.max(back,-boat.roll); }
    return back;
  };
  const measured=FLEET_SPECS.map(ship=>({ship:ship.id,green:swing(ship,1),used:swing(ship,1.7)}));
  for(const {green,used} of measured) assert.ok(used<green*.95 && used>green*.5,JSON.stringify(measured));
});
