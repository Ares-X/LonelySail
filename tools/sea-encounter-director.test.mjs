import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { transformSync } from 'esbuild';
import { angWrap, clamp, M4, mulberry32, radiansPerDegree, scale3, smooth, TAU } from '../src/core/math.js';
import { DEPARTURE, Globe, HARBOURS } from '../src/world/geography.js';
import { setLanguage, t } from '../src/i18n/language.js';
import { MeshGeometry } from '../src/vessels/mesh-geometry.js';
import { vesselMaterial } from '../src/vessels/materials.js';
import { shoreCanvas } from '../src/shaders/vessels.js';
import { makeSeaEncounterDirector } from '../src/world/sea-encounter-director.js';
import { seaEncounterClue, seaEncounterNames, seaEncounterText } from '../src/world/sea-encounter-text.js';

const kinds=['whale','terns','fish','lantern'].map(id=>({id,weight:()=>1}));

function run({fps=60,rate=1,pause=false,seed=2026,fail=false}={}) {
  const seen=[], attempts=[], finished=[];
  const director=makeSeaEncounterDirector(kinds,mulberry32(seed),{
    begin(id,{simT},key) {
      attempts.push({id,key});
      return fail && simT<105?null:{key};
    },
    progress(event,sample,age) { return age<156; },
    finish(event) { finished.push(event.id); }
  });
  let visible=null, physical=0;
  for(let frame=0;frame<60*60*fps;frame++) {
    if(pause && frame===40*fps) {
      for(let i=0;i<120;i++) {
        assert.equal(director.update(i===0?Infinity:0,{simT:physical}),null);
      }
    }
    physical+=rate/fps;
    const event=director.update(1/fps,{simT:physical});
    if(event!==visible) {
      if(event) seen.push({id:event.id,at:event.started,key:event.key});
      visible=event;
    }
  }
  director.end();
  return {seen,attempts,finished};
}

test('sailing seconds alone choose the same seeded appearances at 30, 60 and 144 Hz',()=>{
  const baseline=run();
  assert.ok(baseline.seen.length>=15);
  assert.ok(baseline.seen[0].at<=90);
  for(const [i,item] of baseline.seen.entries()) if(i){
    const interval=item.at-baseline.seen[i-1].at;
    assert.ok(interval>=120 && interval<=240);
  }
  assert.deepEqual(run({fps:30,pause:true}),baseline);
  assert.deepEqual(run({fps:144}),baseline);
  assert.deepEqual(run({rate:3}),baseline);
  assert.notDeepEqual(run({seed:2027}).seen,baseline.seen);
});

test('a failed actor never claims a discovery or spends its 10 minute cooldown',()=>{
  const {seen,attempts,finished}=run({fail:true});
  assert.ok(attempts.length>seen.length);
  assert.ok(attempts.slice(0,4).some(({id})=>id===seen[0].id));
  assert.ok(seen[0].at>=105);
  assert.equal(finished.length,seen.length);
  const last=new Map();
  for(const item of seen) {
    if(last.has(item.id)) assert.ok(item.at-last.get(item.id)>=600);
    last.set(item.id,item.at);
  }
});

test('actor departure and disposal do not depend on accumulation of more sailing time',()=>{
  let ends=0, culled=false;
  const director=makeSeaEncounterDirector(kinds,mulberry32(101),{
    begin:()=>({actor:{}}), progress:()=>!culled, finish:()=>ends++
  });
  for(let simT=1;simT<=110;simT++) director.update(1,{simT});
  assert.ok(director.update(0,{simT:111}).actor);
  culled=true;
  assert.equal(director.update(0,{simT:112}),null);
  director.end();
  assert.equal(ends,1);
});

test('a checkpoint preserves encounter cooldown and the following seeded schedule',()=>{
  const chosen=[{id:'lantern',weight:()=>1}];
  function launch(saved,skipped=0) {
    const random=mulberry32(63), seen=[];
    let draws=0;
    const draw=()=>{draws++;return random();};
    // Reload the caller-owned random stream at the same checkpoint.
    for (let i=0;i<skipped;i++) draw();
    const director=makeSeaEncounterDirector(chosen,draw,{
      begin(id,{simT},key) { seen.push({id,at:simT,key});return {}; },
      progress:()=>false,
      finish:()=>{}
    },saved);
    return {director,seen,draws:()=>draws};
  }
  function sail(run,from,to) {
    for (let t=from+.5;t<=to;t+=.5) run.director.update(.5,{simT:t});
  }

  const continuous=launch(), cut=245.5;
  sail(continuous,0,cut);
  const [first]=continuous.seen;
  assert.equal(continuous.seen.length,1);
  const saved=structuredClone(continuous.director.checkpoint());
  assert.equal(saved.elapsed,cut);
  const resumed=launch(saved,continuous.draws());
  sail(resumed,cut,first.at+599.5);
  assert.deepEqual(resumed.seen,[],'a reload cannot restart the 10-minute cooldown');
  sail(resumed,first.at+599.5,3200);
  sail(continuous,cut,3200);
  assert.ok(resumed.seen.length>=2,'the same encounter can return after the cooldown');
  assert.deepEqual(resumed.seen,continuous.seen.slice(1));
});

// Keep the game modules intact. The small headless host supplies only values
// the position install and ledger boundary need, not a second relocation path.
function headless(path, host) {
  const input=readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
  const {code}=transformSync(input,{format:'cjs'});
  const module={exports:{}};
  compileFunction(code,['module','require'],{filename:path})(module,()=>host);
  return module.exports;
}

test('only a committed free-sailing relocation ends the current encounter',async()=>{
  const noop=()=>{}, hull={id:'sloop'}, nextHull={id:'junk'};
  const director=makeSeaEncounterDirector([{id:'flying-fish-pass',weight:()=>1}],()=>.5,{
    begin:()=>({}), progress:()=>true, finish:noop
  });
  const event=director.update(100,{simT:100});
  assert.equal(event?.id,'flying-fish-pass');
  const state={fleet:{owned:{sloop:true},active:hull.id,salvage:{}},navigation:{epoch:1}};
  const host={
    FreeSeaEncounters:{enabled:true,end:director.end},
    UI:{board:noop}, Activity:{survival:'aboard'}, S:{}, Boat:{ship:hull,x:42,z:11},
    FLEET:[hull,nextHull], Shipyard:{active:()=>host.FLEET.find(s=>s.id===state.fleet.active)},
    Waves:{originX:0,originZ:0}, Weather:{}, Globe:{dx:x=>x},
    Anchorage:{raise:noop}, PassagePilot:{}, PortOffice:{panel:{}}, byId:()=>({}),
    bootRoot:{setAttribute:noop}, setUnderway:noop, isVoyagePreview:()=>false, isDeparturePreview:()=>false,
    finishDeparturePreview:noop, syncVoyageAudio:noop, manualPace:{sync:noop}, resetInput:noop,
    Spray:{p:[],deckBursts:[]}, Fish:{list:[{}],rings:[]}, Schools:{list:[]},
    Birds:{list:[],flocked:new Set()}, Whales:{list:[]}, Cam:{}, Trail:{reset:noop}, Islands:{update:noop},
    Fishing:{phase:'off'}, voyageProgressPrefix:()=> 'test.', readLocalJSON:()=>null, seaEncounterText:{}
  };
  Object.assign(host,headless('world/voyage-encounters.js',host),headless('voyage/position.js',host),
    headless('voyage/survival.js',host));
  const {VoyageEncounters,VoyageSurvival,Boat,Fish}=host;
  Object.assign(VoyageSurvival,{clearDeck:noop,refresh:noop,position:()=>({x:Boat.x,z:Boat.z})});
  VoyageEncounters.active=event;
  host.Ledger={state,change:async()=>{throw Error('write rejected');}};
  await assert.rejects(VoyageSurvival.relocate({ship:nextHull.id,x:500,z:50}),/write rejected/);
  assert.equal(VoyageEncounters.active,event);
  assert.equal(state.navigation.epoch,1);
  assert.equal(Boat.x,42);
  assert.equal(Fish.list.length,1);

  host.Ledger.change=async(edit,beforePublish)=>{
    edit(state);
    beforePublish();
    VoyageSurvival.applyPosition(state.navigation.position);
  };
  // Ledger is read after import by the game; supply the same headless store.
  await VoyageSurvival.relocate({ship:nextHull.id,x:500,z:50});
  assert.equal(Boat.x,500);
  assert.equal(state.navigation.epoch,2);
  assert.equal(Fish.list.length,0);
  assert.equal(VoyageEncounters.active,null);
  assert.equal(director.update(0,{simT:100}),null);
  for (let simT=101;simT<700;simT++) assert.equal(director.update(1,{simT}),null);

  host.FreeSeaEncounters.enabled=false;
  VoyageEncounters.active=event;
  host.returnToVoyage({ship:nextHull.id,x:600,z:60});
  assert.equal(Boat.x,600);
  assert.equal(VoyageEncounters.active,event);
});

test('all nine sightings keep the original Chinese, and have three distinct pairs in both playable languages',()=>{
  const copyText=readFileSync(new URL('../docs/sea-encounter-copy.md',import.meta.url),'utf8');
  const encounters=JSON.parse(copyText.split('```json\n')[1].split('\n```')[0]);
  assert.deepEqual(Object.keys(encounters).sort(),Object.keys(seaEncounterText).sort());
  for(const [id,original] of Object.entries(seaEncounterText)){
    assert.equal(seaEncounterClue({id,phase:'cue'},'zh'),original.clue);
    assert.equal(seaEncounterClue({id,phase:'near'},'zh'),original.near);
    assert.equal(seaEncounterNames('zh')[id],original.name);
    assert.match(seaEncounterNames('en')[id],/[A-Za-z]/);
    for(const [phase,key] of [['cue','clue'],['near','near']]){
      for(const lang of ['zh','en']){
        const lines=[0,1,2].map(textVariant=>seaEncounterClue({id,phase,textVariant},lang));
        assert.equal(new Set(lines).size,3);
        assert.ok(lines.every(line=>typeof line==='string' && line.length && /\p{Script=Han}/u.test(line)===(lang==='zh')));
      }
      for(const language of ['en','ja']){
        const copy=encounters[id][language];
        assert.equal(copy.length,2);
        assert.ok(copy.every(pair=>Boolean(pair[key])));
        assert.notEqual(copy[0][key],copy[1][key]);
      }
    }
  }
});

test('changing language keeps the same sighting, stage and variant',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document');
  const dataset={gameLanguage:'zh'};
  Object.defineProperty(globalThis,'document',{value:{documentElement:{dataset}},configurable:true});
  try {
    const sighting=Object.freeze({id:'passing-packet',phase:'near',textVariant:1});
    const initial=seaEncounterClue(sighting);
    assert.match(initial,/六十米/);
    dataset.gameLanguage='en';
    assert.match(seaEncounterClue(sighting),/sixty metres/);
    assert.match(seaEncounterNames()[sighting.id],/mailboat/i);
    assert.equal(seaEncounterText[sighting.id].name,seaEncounterNames('zh')[sighting.id]);
    dataset.gameLanguage='zh';
    assert.equal(seaEncounterClue(sighting),initial);
  } finally {
    if(previous) Object.defineProperty(globalThis,'document',previous);
    else delete globalThis.document;
  }
});

test('an actual free-sailing sighting keeps its pair and never advances encounter RNG for text',()=>{
  const W={storm:1,snow:0,rain:0,fish:0,warm:0,fogA:0,wind:2}, rngStep=0x6D2B79F5;
  const S={simT:0}, Boat={area:0,u:1,x:0,z:0,ground:false};
  // Controlled water and unavailable actors leave the existing drifting lantern as the successful spawn.
  const host={
    bootQuery:new URLSearchParams('seed=63'),fromRlyeh:false,voyage:null,voyageSlot:'free',
    makeSeaEncounterDirector,mulberry32,seaEncounterClue,seaEncounterText,smooth,TAU,
    Boat,Activity:{survival:'aboard'},underway:true,S,MailRelay:{},Anchorage:{},HomeBay:{},FogVoyage:{},CampShore:{},
    Whales:{list:[{}]},Schools:{list:Array.from({length:3},(_,i)=>({x:900+i,z:0,life:175,t:0}))},Birds:{list:[],spawnHunters:()=>[]},Fish:{spawn:()=>[]},
    Islands:{heightAt:()=>-25}, DriftLantern:{mode:'auto',position:e=>[e.x,e.z]},
    DEPARTURE:{x:0,z:0},Globe:{dx:x=>x,xNear:x=>x},Sky:{sunDir:[0,1,0]},
    Waves:{originX:0,originZ:0,windAng:0}, SeaRegions:{at:()=>null},
    Weather:{ovr:0,F:{whale:0},absX:()=>Boat.x,absZ:()=>Boat.z},waterAhead:()=>[20,0,5],
  };
  const input=readFileSync(new URL('../src/voyage/free-sea-encounters.js',import.meta.url),'utf8');
  const {code}=transformSync(input,{format:'cjs'});
  const create=()=>{
    const module={exports:{}};
    compileFunction(code,['module','require','document'])(module,()=>host,{hidden:false});
    return module.exports.FreeSeaEncounters;
  };
  const live=create(), seed=63^0x53456131;
  live.restore({elapsed:0,next:1,last:[],randomState:seed});
  S.simT=1;
  const event=live.update(W,1);
  assert.equal(event.id,'unmoored-lantern');
  assert.equal(event.phase,'cue');
  const saved=structuredClone(live.checkpoint().freeSea);
  // Baseline before adding text: 7 original draws leave this exact checkpoint.
  assert.deepEqual(saved,{elapsed:1,next:192,last:[['unmoored-lantern',1]],randomState:1333114561});
  const firstClue=seaEncounterClue(event);
  assert.equal(live.clue(event),firstClue);
  Boat.x=-200;
  assert.equal(live.clue(event),'');
  assert.equal(live.clue({shower:{crossed:true,turn:.2}}),'雨脚过去了。留意风向。');
  assert.equal(live.clue({shower:{crossed:true,turn:.05}}),'');
  Boat.x=0;
  assert.equal(live.clue(event),firstClue);
  assert.deepEqual(live.checkpoint().freeSea,saved);
  const afterActorSeed=mulberry32((saved.randomState-rngStep-rngStep)|0);
  const actorSeed=(afterActorSeed()*0x100000000)>>>0;
  assert.equal(event.textVariant,((actorSeed^(actorSeed>>>16))>>>0)%3);
  assert.notEqual(firstClue,seaEncounterText[event.id].clue);
  const resumed=create();
  resumed.restore(saved);
  assert.equal(resumed.active,null);
  assert.deepEqual(resumed.checkpoint().freeSea,saved);
  for(let t=2;t<=10;t++){
    S.simT=t; live.update(W,1); resumed.update(W,1);
  }
  assert.equal(event.phase,'near');
  assert.equal(live.clue(event),seaEncounterClue(event));
  assert.deepEqual(live.checkpoint(),resumed.checkpoint());
  for(let t=11;t<1700;t++){
    S.simT=t;
    const a=live.update(W,1), b=resumed.update(W,1);
    if(t<157)assert.equal(b,null,'page reload cannot respawn a sighting');
    else if(a || b)assert.deepEqual(a,b);
  }
  assert.deepEqual(live.checkpoint(),resumed.checkpoint());
});

test('the late Cape float updates the real nearby card and temporarily slows passage',ctx=>{
  ctx.after(()=>setLanguage('en'));
  setLanguage('zh');
  const s={landed:3,aboard:false,tipped:false}, nodes=new Map();
  const Boat={u:.85,v:0,heading:0,ship:{length:8,beam:2.4},waterFlow:[0,0,0,0,0,0],tw:[0,-1],yawRate:0,aws:8,area:.4};
  const position={x:0,z:0};
  const target={kind:'sea'}, input={};
  const host={
    bootQuery:new URLSearchParams(),voyage:null,fromRlyeh:false,voyageSlot:'free',
    makeSeaEncounterDirector,mulberry32,DEPARTURE,Globe:{...Globe,clearLeg:()=>true},HARBOURS,
    Activity:{fishing:'off'},Boat,underway:true,FogVoyage:{},CampShore:{},S:{simT:0},t,
    Ledger:{state:{salvage:s}},Weather:{absX:()=>position.x,absZ:()=>position.z},wreckWatch:()=>{},Freight:{current:()=>null},
    Chart:{target,pilotage:()=>({mode:'direct',aim:0,nav:{range:1800},helmReach:.6})},
    input,Fishing:{phase:'off'},TempleView:{},OffshoreMail:{},helmRoom:speed=>Math.max(16,Boat.ship.length*1.3,speed*7),
    readLocalJSON:()=>null,angWrap,clamp,smooth,radiansPerDegree,
    byId(id){if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);},
  };
  const free=headless('voyage/free-sea-encounters.js',host).FreeSeaEncounters;
  let crate=null;
  host.FreeSeaEncounters={get active(){return crate && {crate};},get sailingSeconds(){return free.sailingSeconds;}};
  const {ShoreSalvage:shore}=headless('harbour/shore-salvage.js',host);
  host.ShoreSalvage=shore;
  const {PassagePilot:pilot}=headless('navigation/pilotage.js',host);
  Object.assign(pilot,{target,ship:Boat.ship,rate:24,effectiveRate:24,cruiseSpeed:0,headway:0,slip:0,sail:.4});
  const pace=()=>{
    // Step one ordinary fix interval; chart is distant and water clearance
    // always passes, so a downshift here must come from the real salvage rule.
    for(let i=0;i<17;i++){
      Object.assign(input,{steer:0,sail:0,sheet:0,spill:false});
      pilot.steer(.04);
    }
    assert.equal(pilot.rate,24,'keep the player’s selected cruise speed');
    return pilot.effectiveRate;
  };
  shore.card={};
  const age=elapsed=>free.restore({elapsed,next:Math.ceil(elapsed)+60,last:[],randomState:37});
  const near=n=>{
    s.landed=n;
    const p=shore.point(n);
    position.x=p.x+3;
    position.z=p.z;
    return p;
  };
  const hud=()=>{
    shore.hud();
    return [shore.card.hidden,host.byId('shore-title').textContent,
      host.byId('shore-words').textContent,host.byId('shore-hooks').hidden];
  };

  const cape=HARBOURS.find(p=>p.id==='cape'), close=near(3);
  assert.ok(Math.hypot(Globe.dx(close.x-cape.x),close.z-cape.z)<76);
  assert.equal(shore.find(3).kind,'float');
  age(3599.99);
  const before=hud();
  assert.deepEqual(before,[false,'漂来的玻璃浮球','绳圈贴着右舷，伸钩就能够到。',false]);
  assert.equal(pace(),24,'do not reveal the late float through speed before its cue');
  age(3600);
  const checkpoint=structuredClone(free.checkpoint());
  assert.deepEqual(hud(),[false,'浪里的青玻璃',...before.slice(2)]);
  assert.equal(pace(),1,'downshift at the real nearby float');
  setLanguage('en');
  assert.equal(hud()[1],'Green glass in the swell');
  setLanguage('zh');
  assert.deepEqual(free.checkpoint(),checkpoint,'observing the card must not mutate the voyage clock');
  Boat.u=2;
  assert.deepEqual(hud(),[false,'浪里的青玻璃','失物在右舷。按住卸风，减到 3.6 节以内。',false]);
  Boat.u=.85;
  position.z+=8;
  assert.equal(pace(),24,'once the float is astern, resume the selected speed');
  position.x+=100;
  assert.equal(hud()[0],true,'no new card outside the existing nearby band');
  s.tipped=true;
  assert.equal(hud()[1],'寻物口信','the distant clue does not reveal the late cue');
  assert.equal(pace(),24,'a distant tip does not slow passage');
  s.tipped=false;

  const elsewhere=near(6);
  assert.equal(shore.find(6),shore.find(3),'same kind and owner, different water');
  assert.ok(Math.hypot(Globe.dx(elsewhere.x-cape.x),elsewhere.z-cape.z)>1000);
  assert.deepEqual(hud(),before);
  assert.equal(pace(),24,'same float at the wrong berth does not slow passage');
  const otherCapeWater=near(12);
  assert.ok(Math.hypot(Globe.dx(otherCapeWater.x-cape.x),otherCapeWater.z-cape.z)<49);
  assert.deepEqual(hud(),[false,'浪里的青玻璃',...before.slice(2)],'the other real Cape water also works');
  assert.equal(pace(),1);
  near(2);
  assert.equal(hud()[1],'漂来的船钉匣','other lost items at the Cape do not get the label');
  assert.equal(pace(),24);

  const cratePoint=near(3);
  crate=cratePoint;
  assert.equal(hud()[1],'漂来的木箱','the active crate takes precedence');
  age(3599);
  assert.equal(pace(),1,'passing a crate still slows the ship before the late cue unlocks');
  crate=null;
  age(3600);
  s.aboard=true;
  assert.equal(hud()[0],true,'after hoisting there is no extra offer');
  assert.equal(pace(),24,'a float already on board does not slow passage');
  s.aboard=false;
  host.voyageSlot='story';
  assert.deepEqual(hud(),before,'the free-sailing cue is not read in story mode');
  assert.equal(pace(),24);
  assert.equal(s.landed,3);
});

test('drawing the original Cape float submits bottle glass and a two-sided red rag that turns around its peg',()=>{
  const cape=HARBOURS.find(port=>port.id==='cape'), calls=[];
  class MeshBuilder extends MeshGeometry { build() { return this; } }
  const s={landed:3,aboard:false};
  const host={
    DEPARTURE,Globe,HARBOURS,TAU,S:{simT:0},M4,scale3,vesselMaterial,shoreCanvas,MeshBuilder,
    Waves:{originX:cape.x,originZ:cape.z,height:()=>0},
    Boat:{x:0,z:0,ship:{id:'sloop'}}, Ledger:{state:{salvage:s}}, FreeSeaEncounters:{active:null},
    State:{opaque:1},setU(P,id,value){P[id]=value;},
    draw(P,mesh){calls.push({mesh,position:P.uModel.slice(12,15)});},
  };
  const {ShoreSalvage:shore}=headless('harbour/shore-salvage.js',host);
  assert.equal(shore.find(s.landed).kind,'float');
  shore.draw({});
  assert.equal(calls.length,3,'the same net float and its two existing cork scraps');
  const [{mesh,position}]=calls, point=shore.point(s.landed);
  assert.ok(Math.abs(position[0]-Globe.dx(point.x-cape.x))<1e-5);
  assert.ok(Math.abs(position[2]-(point.z-cape.z))<1e-5);
  const glass=[],cloth=[];
  for(let i=0;i<mesh.m.length;i++){
    if(mesh.m[i]===vesselMaterial.parcelGlass)glass.push(mesh.p.slice(i*3,i*3+3));
    if(mesh.m[i]===shoreCanvas)cloth.push({
      position:mesh.p.slice(i*3,i*3+3),color:mesh.c.slice(i*3,i*3+3),normal:mesh.n.slice(i*3,i*3+3)
    });
  }
  assert.ok(glass.length>0 && glass.every(v=>Math.abs(v[0])<=.67 && v[1]<.68 && Math.abs(v[2])<=.67));
  assert.ok(cloth.length>0 && cloth.every(v=>v.position[1]>1.1 && v.position[1]<1.58 &&
    v.color[0]>v.color[1]*2 && v.color[1]>v.color[2]));
  assert.ok(cloth.some(v=>v.position[2]>.25) && cloth.some(v=>v.position[2]<0),
    'the old red marker needs depth as well as a face');
  assert.ok(cloth.some(v=>v.normal[2]<-.4) && cloth.some(v=>v.normal[2]>.4),'cloth remains two-sided');
});
