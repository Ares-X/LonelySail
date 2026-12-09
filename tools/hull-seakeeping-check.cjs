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
  const slope=H=>Math.atan(Math.PI*H/12)*180/Math.PI;
  const steep=await seaTrial('sloop',{H:1.2,lambda:12,rel:90}), swell=await seaTrial('sloop',{H:1.2,lambda:35,rel:90});
  const junk=await seaTrial('junk',{H:1.2,lambda:12,rel:90});
  assert.ok(steep.roll>1.2*slope(1.2),JSON.stringify({steep,slope:slope(1.2)}));
  assert.ok(swell.roll<8,JSON.stringify(swell));
  assert.ok(steep.roll>junk.roll+8,JSON.stringify({steep,junk}));
});
