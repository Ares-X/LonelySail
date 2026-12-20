import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleBracedRod } from '../src/fishing/rod-blank.js';
import { calmForRodLift, lowerRodLift, startRodLift, stepRodLift } from '../src/fishing/rod-lift.js';
import { fishingSpecies } from '../src/fishing/species.js';
import { buildSloopGeometry, sloopSpecification } from '../src/vessels/sloop-geometry.js';
import { FLEET_SPECS } from '../src/vessels/fleet-catalog.js';
import { fishingHand } from '../src/vessels/hull-geometry.js';
import { hullData } from '../src/vessels/hull-data.js';
import { mix3 } from '../src/core/math.js';

// A source-level wet start using the actual sloop and short rod geometry.
// A player's natural strike still has to pass the normal browser check.
const ship=sloopSpecification, natural=buildSloopGeometry(ship).attach['fishing.hand'];
const rodLength=1.85, length=.28, gravityWater=()=>0;
const bend=-.16, position=[1.25,-.08,-2.10];
const rod=sampleBracedRod(rodLength,[natural.at[0]-.147,natural.at[1]+.14,natural.at[2]-.02],1.528,-1.13,-.015,bend,new Float32Array(51));
const eye=mix3(position,rod.tip,1.5/Math.hypot(...rod.tip.map((v,i)=>v-position[i])));
eye[1]-=.13;
const fixture={ship,bearing:1.42,position,eye,rod:{...rod,bend},
  water:gravityWater,size:length,weight:fishingSpecies.find(f=>f.id==='sand-whiting').mass*length**3,
  rodLength,boom:0,rudder:0,leader:1.5,crank:0};

function advance(lift,hz,end=Infinity){
  const dt=1/hz;
  let result,paid=lift.paid,firstContact=null;
  const start=performance.now();
  for(let i=0;i<hz*8 && lift.time<end;i++){
    result=stepRodLift(lift,dt,true);
    assert.ok(lift.paid<=paid+1e-12,'there is no commanded payout');
    assert.ok(paid-lift.paid<=1.32*dt+1e-12,'cannot wind faster than the stock short rod');
    paid=lift.paid;
    if(lift.rest && firstContact===null){
      assert.equal(lift.settled,false);
      firstContact=lift.time;
    }
    if(result!=='moving')break;
  }
  return {result,firstContact,wallMs:Math.round(performance.now()-start)};
}

for(const hz of [30,60,120,240])test('short rod pulls around the real rail and waits for the fish to rest at '+hz+' Hz',t=>{
  const lift=startRodLift(fixture);
  assert.ok(lift);
  const {result,firstContact,wallMs}=advance(lift,hz);
  assert.equal(result,'deck',lift.failure);
  assert.ok(lift.air && lift.settled);
  assert.ok(firstContact>5 && lift.time-firstContact>=.34);
  assert.ok(lift.up[1]<.1,'fish tips down, does not stay hanging upright');
  assert.ok(lift.rig.mouth[1]>.50 && lift.rig.mouth[1]<.58);
  t.diagnostic(JSON.stringify({hz,firstContact,rest:lift.time,paid:lift.paid,mouth:lift.rig.mouth,wallMs}));
});

for(const end of [.4,1.1,2.8,3.32])test('a cancelled lift at '+end+' s goes back out and under water, without settling',t=>{
  const hz=120,dt=1/hz,lift=startRodLift(fixture);
  assert.equal(advance(lift,hz,end).result,'moving',lift.failure);
  const paid=lift.paid;
  let result;
  for(let i=0;i<hz*8;i++){
    result=lowerRodLift(lift,dt);
    assert.equal(lift.paid,paid);
    if(result!=='moving')break;
  }
  assert.equal(result,'wet',lift.failure);
  assert.equal(lift.settled,false);
  assert.ok(lift.rig.mouth[1]<-.07 && lift.bodies.every(profile=>profile.every(p=>p[1]<0)));
  t.diagnostic(JSON.stringify({end,returned:lift.rig.mouth,after:lift.time-end,paid}));
});

test('the action refuses an inboard or inland start instead of snapping the fish to the rail',()=>{
  assert.equal(startRodLift({...fixture,position:[.75,-.08,-2.1]}),null);
  assert.equal(startRodLift({...fixture,water:()=>1}),null);
});

test('a rolling, grounded or exposed hull leaves the player on the original net path',()=>{
  const boat={waterborne:true,ground:0,pitch:.02,roll:.03,pv:0,rv:0};
  assert.equal(calmForRodLift(boat,.2,4),true);
  assert.equal(calmForRodLift(boat,1,4),false);
  assert.equal(calmForRodLift(boat,.2,8),false);
  assert.equal(calmForRodLift({...boat,ground:1},.2,4),false);
  assert.equal(calmForRodLift({...boat,rv:.22},.2,4),false);
});

test('a fish lifted just outside the stern can roll flat without pulling the crank out of reach',()=>{
  // Rounded rail state from the fourth natural strike in free sail, seed 1649.
  const lift=startRodLift({...fixture,
    position:[1.428,.100,-2.228],eye:[2.005,1.483,-1.972],
    water:()=>.199,size:.2907,weight:.219,crank:3.943,boom:-1.45,
    rod:{grip:[1.289,1.833,-2.236],tip:[2.455,3.122,-1.786],
      yaw:1.221,pitch:-1.069,roll:.029,bend:-.712}});
  assert.equal(advance(lift,60).result,'deck',lift.failure);
  assert.ok(lift.settled && lift.command.arms);
  assert.deepEqual(lift.command.grip,lift.rest.rod.grip);
  assert.equal(lift.rig.load,0);
  const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
  assert.ok(Math.abs(distance(lift.rig.eye,lift.rig.mouth)-lift.leader)<1e-6);
  assert.ok(Math.abs(distance(lift.command.tip,lift.rig.eye)+lift.leader-lift.paid)<1e-6);
});

for(const ship of FLEET_SPECS)for(const bottom of [false,true]){
  test(ship.id+' lands a small scad on '+(bottom?'bottom gear':'a float'),()=>{
    const junk=ship.id==='junk', tall=ship.id==='black-pearl';
    const {at:hand,yaw}=fishingHand(ship,junk?-.09:ship.id==='corsair'?-.07:tall?-.186:-.32,tall?1.39:1.06,1.42);
    const platform=ship.id==='catamaran'?[1.26,hullData(ship).canoeRim(-2.90)+.31]:undefined;
    const rodLength=bottom?1.85:2.7, reel=bottom?1.32:1.65, leader=bottom?.34:1.5;
    const position=[hand[0]+.37,-.08,hand[2]];
    const rod=sampleBracedRod(rodLength,[hand[0]-.12,hand[1]+.1,hand[2]],yaw,-.95,0,-.65,new Float32Array(51));
    const eye=mix3(position,rod.tip,leader/Math.hypot(...rod.tip.map((v,i)=>v-position[i])));
    const lift=startRodLift({...fixture,ship,hand,bearing:yaw,platform,position,rod:{...rod,bend:-.65},
      species:'scad',bottom,rodLength,reel,leader,eye,size:.30,weight:.24});
    assert.ok(lift);
    let result;
    for(let i=0;i<720;i++){
      result=stepRodLift(lift,1/60,true);
      if(result!=='moving')break;
      if(lift.air)assert.ok(lift.command.arms);
    }
    assert.equal(result,'deck',lift.failure);
    assert.ok(lift.air && lift.settled && lift.rig.load===0);
    assert.ok(lift.rig.mouth[0]<lift.station.inside);
  });
}
