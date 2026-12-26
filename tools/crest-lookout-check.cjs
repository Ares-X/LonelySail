'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs'), path=require('node:path'), {compileFunction}=require('node:vm');
const {transformSync}=require('esbuild');

const sloop={length:7,helm:1,inertia:1,hullSpeed:2.7};
const boat={ship:sloop,heading:Math.PI,u:3.2};

// Two crossing wave trains in a storm sea, read in either order.
// crest: metres from the hull, reach: hull half-length on the crest's line,
// speed: closing speed (m/s), height: crest height (m).
async function lookout(crests){
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const read=list=>{
    const result={};let found=false;
    for(const c of list) found=readStormCrest(result,found,c.id,0,1,c.crest,c.reach ?? 6,c.speed ?? 10,c.height,boat,1.65);
    return found ? result : null;
  };
  const forward=read(crests), reverse=read([...crests].reverse());
  assert.deepEqual(forward,reverse,'the train order must not change the warning');
  return forward;
}

test('a higher second crest in the same rogue group does not take the first order off screen',async()=>{
  const r=await lookout([{id:'rogue:0',crest:30,height:4},{id:'rogue:1',crest:130,height:6}]);
  assert.equal(r.id,'rogue:0');
});

test('a low crest just ahead does not hide a higher crest close behind it',async()=>{
  // Measured at Polar Drift on the circuit: a 1.8 m crest one second out masked
  // a 5.4 m crest from the other train, which was then called 1.1 s before it broke.
  const r=await lookout([{id:'low',crest:16,height:1.8},{id:'high',crest:126,height:5.4}]);
  assert.equal(r.id,'high');
  assert.ok(Math.abs(r.seconds-12)<1e-9 && !r.impact);
});

test('a crest breaking aboard comes first, and the higher of two breaking crests',async()=>{
  assert.equal((await lookout([{id:'aboard',crest:3,height:1.8},{id:'coming',crest:60,height:5.4}])).id,'aboard');
  const r=await lookout([{id:'a',crest:0,height:2.4},{id:'b',crest:-1,height:3.1}]);
  assert.ok(r.impact && r.id==='b');
});

test('of two equal crests the sooner is called',async()=>{
  assert.equal((await lookout([{id:'later',crest:90,height:3},{id:'sooner',crest:40,height:3}])).id,'sooner');
});

test('crests past the hull or beyond thirteen seconds are not called',async()=>{
  assert.equal(await lookout([{id:'past',crest:-2.5,height:6},{id:'far',crest:6+10*13.5,height:6}]),null);
});

test('the fast lookout checks the next crest before a turn can bring it within 15 seconds',async()=>{
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const watch={fast:true,closing:15}, result={};
  assert.ok(readStormCrest(result,false,'next',0,1,232,6,11.6,3,boat,1.65,null,watch));
  assert.equal(result.required,15);
  assert.equal(result.distance,232);
  assert.ok((result.distance-6)/watch.closing>=15);
});

test('warning includes the helmsman reaction and a turn at the current speed on this hull',async()=>{
  const {crestNotice,readStormCrest}=await import('../src/world/crest-lookout.js');
  const beam=97*Math.PI/180, course={...boat,heading:0};
  const lead=crestNotice(course,beam);
  assert.equal(crestNotice(course,0),2);
  assert.ok(lead>10 && lead<13);
  assert.ok(crestNotice({...course,u:1},beam)>lead);
  const junk={...course,ship:{length:9.4,helm:.86,inertia:1.28,hullSpeed:2.9}};
  const required=crestNotice(junk,beam), result={};
  assert.ok(required>13);
  assert.ok(readStormCrest(result,false,'beam',-Math.sin(beam),-Math.cos(beam),6+10*(required+.3),6,10,3,junk,1.9));
  assert.ok(result.seconds>=required);
});

test('forecast a growing roll inside the turn window but strike only with the observed height',async()=>{
  const {readStormCrest}=await import('../src/world/crest-lookout.js');
  const result={};
  const read=(crest,height,forecast)=>readStormCrest(result,false,'roll',1,0,crest,6,10,height,boat,1.9,forecast);
  assert.equal(read(126,1.4,eta=>eta===12?2.1:0),true);
  assert.equal(result.height,2.1);
  assert.equal(read(126,2.1,eta=>eta===12?1.4:2.1),false);
  assert.equal(read(6,1.4,()=>2.1),false);
  assert.equal(read(6,2,()=>2.1),true);
  assert.ok(result.impact && result.height===2);
});

test('crossing the eye of the wind costs time on either helm',async()=>{
  const {crestNotice}=await import('../src/world/crest-lookout.js');
  const turn=(side,wind)=>crestNotice({...boat,heading:-.78*side,tw:[0,wind]},.78*side);
  assert.ok(turn(1,-6)>turn(1,6));
  assert.equal(turn(-1,-6),turn(1,-6));
  assert.equal(turn(1,0),turn(1,6));
});

function boundSource(file,host,extra='') {
  const source=fs.readFileSync(path.join(__dirname,'../src',file),'utf8')+extra;
  const {code}=transformSync(source,{format:'cjs'});
  const module={exports:{}};
  compileFunction(code,['module','require','document','performance'],{filename:file})(
    module,()=>host,{hidden:false},{now:()=>0});
  return module.exports;
}

test('a storm gives the helm time between two different directions and fades before the front leaves',async()=>{
  const {smooth,lerp}=await import('../src/core/math.js');
  const S={wt:0}, area={level:3,crest:3,x:0,z:0};
  const {Waves}=boundSource('world/waves.js',{
    S,smooth,lerp,Globe:{dx:x=>x},ihash:()=>.5,
    SeaRisk:{current:area,severity:1,window:360},
    Weather:{stormPractice:()=>0,sheltered:()=>false,preview:{amount:0}},
    STORM_WAVE_TRAINS:2,STORM_WAVE_SPACING:216,STORM_WAVE_SPEED:11.6
  });
  function sample(t) {
    S.wt=t;
    Waves.updateStormSwell(t);
    const [x,z,,a,u,v,,b]=Waves.stormSwell;
    return {x,z,u,v,a,b};
  }
  sample(0);
  const first=sample(80), rest=sample(144), second=sample(216), last=sample(336);
  assert.ok(first.a>first.b && second.b>second.a);
  assert.ok(first.x*second.u+first.z*second.v<.5);
  assert.equal(first.x,second.x);
  assert.equal(first.v,second.v);
  for(const sea of [rest,last]) assert.ok(1.48*Math.max(sea.a,sea.b)<1.65);
});

async function warningFrame({pilot=true,warning=true}={}) {
  const [{crestNotice,readStormCrest},{radiansPerDegree,angWrap}]=await Promise.all([
    import('../src/world/crest-lookout.js'),import('../src/core/math.js')
  ]);
  const nodes=new Map(), frames=[], orders=[], crest={};
  const host={
    Activity:{survival:'aboard'}, Keys:{}, Freight:{voyage:null,current:()=>null}, FishMarket:{basket:()=>null}, Boat:{...boat,yawRate:0,waterFlow:new Float32Array(6),ship:{...sloop,id:'sloop'},roll:0,v:0},
    CampShore:{active:false}, HomeBay:{held:false}, underway:true, voyageProgressPrefix:()=> 'test.',
    Shipyard:{fit:()=>({condition:100}),floodThreshold:()=>70},
    Cam:{}, SeaRisk:{}, Waves:{Hs:3}, t:(_part,key)=>key, Fishing:{phase:'off'}, CompassTape:{mark(){}},
    crestNotice, radiansPerDegree, angWrap, clamp:(x,a,b)=>Math.max(a,Math.min(x,b)), bearingText:String, harbourAt:()=>null,
    byId(id){
      if(!nodes.has(id))nodes.set(id,{attrs:new Set(),classList:{toggle(){}},
        toggleAttribute(key,on){if(on)this.attrs.add(key);else this.attrs.delete(key);}});
      return nodes.get(id);
    },
    setReadout(el,text){el.textContent=text;},setReadoutAttribute(el,key,value){el[key]=value;},
    Sky:{updateLighting(){}},S:{},Anchorage:{point:null},modalPaused:()=>false,
    SeaWatch:{remaining:0}, DeepShadow:{holdsPace:false}, FogShip:{holdsPace:false}, OldWrecks:{holdsPace:false}, manualPace:{fast:!pilot,available:()=>true},
    PassagePilot:{target:pilot?{id:'cape'}:null,rate:24,
      get effectiveRate() { return host.VoyageSurvival.stormWatch ? 1 : this.rate; },
      sync(){this.needsHelm=host.VoyageSurvival.forcedPace;},
      stop(reason){if(this.target)orders.push(reason);this.target=null;}}
  };
  Object.assign(host,boundSource('voyage/survival.js',host));
  const survival=host.VoyageSurvival;
  survival.loaded=true;
  if(warning)assert.ok(readStormCrest(crest,false,'measured-roll',0,1,14,6,10,3,host.Boat,1.9));
  let sim=0, substeps=0;
  host.simulateVoyage=(dt)=>{
    sim+=dt;
    // The physical lookout first finds this real crest in the opening substep.
    survival.observe(warning && substeps===0 ? crest : null,dt);
    substeps++;
  };
  host.presentVoyage=()=>{
    survival.refresh();
    frames.push({sim,eta:survival.lookout?.seconds??null,drewWarning:host.byId('voyage-danger').attrs.has('data-crest')});
  };
  const clock=boundSource('startup/frame-loop.js',host,'\nexport {advanceFrame};');
  return {clock,frames,orders,host};
}

test('hold one key through sternway, countersteer and the next wave in the same train',async()=>{
  const {host}=await warningFrame();
  const v=host.VoyageSurvival;
  function order(u,yawRate=0,id=1) {
    Object.assign(host.Boat,{heading:0,yawRate,u});
    v.observe({id,bearing:1,seconds:10,required:8},.02);
    // Ten seconds is early for this hull, but an order already given stays up.
    const called=v.calledCrest===id;
    v.refresh();
    assert.equal(host.byId('voyage-danger').attrs.has('data-crest'),called);
    const helm=v.waveHelm(1);
    v.observe({id,bearing:1,seconds:9,required:8},.02);
    v.refresh();
    assert.equal(host.byId('voyage-danger').attrs.has('data-crest'),true);
    assert.equal(host.byId('wave-orders')['aria-keyshortcuts'],'A');
    assert.equal(v.waveHelm(1),helm);
    assert.equal(v.waveHelm(0),null);
    assert.equal(v.waveHelm(-1),null);
    return v.waveHelm(1);
  }
  assert.equal(order(2),1);
  assert.equal(order(-1),1);
  assert.equal(order(2,1/.9),0);
  assert.ok(order(2,1.3,2)<0);
  // With the bow on the crest, letting go completes the order: the prompt names no key and
  // either helm is free, for this crest and the next of the train.
  const wave=(id,heading)=>{
    Object.assign(host.Boat,{heading,yawRate:0});
    v.observe({id,bearing:1,seconds:9,required:8},.02); v.refresh();
    return host.byId('wave-orders')['aria-keyshortcuts'];
  };
  host.Boat.heading=.95; host.Boat.yawRate=0;
  assert.notEqual(v.waveHelm(1),null);
  assert.equal(v.waveHelm(0),null);
  for(const id of [2,3]) {
    assert.equal(wave(id,.95),'');
    assert.equal(v.waveHelm(1),null);
    assert.equal(v.waveHelm(-1),null);
  }
  // Past the crest or fallen off it, a new order names the way back and holds the bow there.
  assert.equal(wave(3,1.6),'D');
  assert.equal(v.waveHelm(1),null);
  assert.ok(v.waveHelm(-1)<0);
  assert.equal(wave(3,1.05),'D');
  assert.notEqual(v.waveHelm(-1),null);
});

test('a new fast-passage crest is shown before spending the rest of its first frame',async()=>{
  const {clock,frames,orders,host}=await warningFrame();
  const advanced=clock.advanceFrame(.5);
  assert.equal(frames.length,1,'same frame still presents the normal warning');
  assert.equal(frames[0].drewWarning,true);
  assert.equal(frames[0].eta,.8,'do not spend reaction time before the prompt is presented');
  assert.equal(frames[0].sim,.12,'finish only the substep already started at discovery');
  assert.ok(Math.abs(advanced-.005)<1e-9);
  assert.equal(orders.length,1);
  assert.equal(clock.voyageRate(),1);
  assert.equal(host.VoyageSurvival.lookout.fromFast,true,'the chase view looks to the sea after a fast passage');
  assert.equal(host.PassagePilot.rate,24,'leave the selected rate intact');
  assert.equal(host.S.clockSlowed,false,'the deliberate handoff is not a performance warning');

  assert.ok(Math.abs(clock.advanceFrame(.1)-.1)<1e-9);
  assert.equal(frames.length,2);
  assert.ok(Math.abs(frames[1].eta-.7)<1e-9,'an existing warning does not defer more steps or repay discarded time');
  assert.equal(orders.length,1,'do not hand the helm over again');
});

test('calm fast passage and an already manual watch keep their usual frame budget',async()=>{
  const calm=await warningFrame({warning:false});
  assert.ok(Math.abs(calm.clock.advanceFrame(.04)-.04)<1e-9);
  assert.ok(Math.abs(calm.frames[0].sim-.96)<1e-9);
  assert.equal(calm.frames[0].drewWarning,false);
  assert.equal(calm.clock.voyageRate(),24);

  const manual=await warningFrame({pilot:false});
  assert.ok(Math.abs(manual.clock.advanceFrame(.16)-.16)<1e-9);
  assert.ok(Math.abs(manual.frames[0].sim-(.16+.04*2/3))<1e-9);
  assert.equal(manual.frames[0].drewWarning,true);
  assert.equal(manual.host.manualPace.fast,true);
  assert.equal(manual.orders.length,0);
  assert.equal(manual.host.PassagePilot.needsHelm,true);
  for(let n=0;n<12 && manual.clock.voyageRate()===1;n++)manual.clock.advanceFrame(.5);
  assert.equal(manual.host.PassagePilot.needsHelm,false);
  assert.equal(manual.clock.voyageRate(),3,'the existing manual preference returns when the crest clears');
});
