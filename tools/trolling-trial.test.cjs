'use strict';
// Controlled source tests: live casting/boat/gear/input logic, not a browser or save-device test.
// Run opt-in with: node --test tools/trolling-trial.test.cjs
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const vm=require('node:vm'), path=require('node:path');
const {build}=require('esbuild');
const root=path.resolve(__dirname,'..');
const source=file=>readFileSync(path.join(root,file),'utf8');
const captureMesh = `
const marker = Symbol.for('lonelysail.model-contract.mesh');
export function makeMesh(attributes, indices) {
  const field=attributes.find(a=>a.loc===0);
  const position=field?.data;
  const count=indices?.length ?? (position?.length ?? 0)/(field?.size ?? 3);
  const bounds=position?.length ? [Array(field.size).fill(Infinity),Array(field.size).fill(-Infinity)] : null;
  if(bounds) for(let i=0;i<position.length;i++){
    const a=i%field.size; bounds[0][a]=Math.min(bounds[0][a],position[i]);bounds[1][a]=Math.max(bounds[1][a],position[i]);
  }
  return {[marker]:{triangles:count/3,bounds},count,indexed:!!indices};
}`;
const syntheticGPU=captureMesh+`
export { State, fullscreen, gpuMemory, linear, makeTarget, observeGpu, observer, renderState, repeat, setU,
  stripQuad, targetFormat, trilinear, vertexLayout } from './gpu-common.js';
const allocation=arg=>({...arg,width:arg?.size?.[0],height:arg?.size?.[1],destroy(){}});
const omitted=()=>{throw Error('Draw operations are outside the CPU model contract');};
export const makeTexture=allocation, makeBuffer=allocation, makeIndex=allocation, uploadImage=allocation, sampler=allocation,
  textureView=allocation, variant=allocation, writeTexture=()=>{}, updateBuffer=()=>{}, watchAllocation=()=>{}, canTimeFrames=false,
  setReportSource=()=>{}, utilitiesReady=Promise.resolve(), program=()=>({u:{}}), beginCommands=omitted, beginOcclusion=omitted, beginPass=omitted,
  bindBlock=omitted, bindTexture=omitted, canvasTarget=omitted, destroyAfterSubmit=omitted, draw=omitted, drawFS=omitted,
  drawPoints=omitted, drawPointInstances=omitted, endOcclusion=omitted, endPass=omitted, generateMips=omitted,
  preparePipelines=omitted, readPixels=omitted, resolveDepth=omitted, resolveMirror=omitted, submitCommands=omitted, timeNextFrame=omitted,
  withCommands=omitted;
`;
const cpuContext=`
export const COLOR_FORMAT='rgba16float', COLOR_FORMAT_NAME='RGBA16F', DEPTH_FORMAT='depth24plus', DOCK_COLOR_FORMAT='rgba8unorm-srgb',
  DOCK_DEPTH_FORMAT='depth16unorm', adapterInfo={}, canvas={clientWidth:1280,clientHeight:720}, canvasContext=null, device=null,
  deviceLost=new Promise(()=>{}), graphics={api:'cpu-model-contract'}, maxTextureSize=16384, storageScale=[1,1,1,0], webkitEngine=false;
`;
function host(queryString) {
  const query=new URLSearchParams(queryString), module={exports:{}};
  const url=new URL('https://example.invalid/'+queryString);
  const matchMedia=()=>({matches:false,addEventListener(){},removeEventListener(){}});
  const node={dataset:{}, style:{}, classList:{add(){},remove(){},toggle(){},contains(){return false;}},
    hasAttribute:()=>false, addEventListener(){},querySelector:()=>null,getContext:()=>null};
  const window={LoneSailCover:{setReportSource(){},bootRoot:node,bootQuery:query,voyageStoragePrefix:'trolling-test.',
    bootWork:()=>new Promise(()=>{}),getAssetsReady:()=>new Promise(()=>{}),getModelFiles:()=>new Promise(()=>{}),isOnDemandModel:()=>false},
    addEventListener(){},location:url,matchMedia};
  return {module,exports:module.exports,require,window,location:url,navigator:{userAgent:'LonelySail trolling CPU'},
    matchMedia, AbortController, ResizeObserver:class{observe(){}}, addEventListener(){}, removeEventListener(){},
    document:{documentElement:node,getElementById:()=>node,getElementsByTagName:()=>[],querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
    performance, URL, URLSearchParams, TextEncoder, TextDecoder, crypto, console};
}


const cpu={host,syntheticGPU,cpuContext};const gpu='src/render/gpu.js', context='src/render/context.js';
function cpuSources(){
 return {name:'tow-cpu-boundaries',setup(b){
  b.onResolve({filter:/^\./},({path:p,importer})=>importer.includes('/node_modules/') ? null : ({path:path.posix.normalize(path.posix.join(path.posix.dirname(path.isAbsolute(importer)?path.relative(root,importer):importer),p)),namespace:'exact'}));
  b.onResolve({filter:/^[^.]/,namespace:'exact'},({path:p})=>({path:p,external:true}));
  b.onLoad({filter:/.*/,namespace:'exact'},({path:p})=>{
   if( p===gpu) return {contents:cpu.syntheticGPU};
   if( p===context) return {contents:cpu.cpuContext.replace('clientHeight:720','clientHeight:720,focus(){},addEventListener(){}')};
   if( p==='src/render/static-targets.js') return {contents:source(p)+'\ncoastMaterials={ready:false,texture:null};\n'};
   return {contents:source(p),loader:p.endsWith('.json')?'json':p.endsWith('.js')?'js':'text'};
  });
 }};
}

const probe=String.raw`import {Fishing} from './src/fishing/angling.js';
import {FishingStation,FishingSound} from './src/fishing/station-and-sound.js';
import {FishingRodMotion} from './src/fishing/tackle-renderer.js';
import {FishingHUD} from './src/fishing/catch-journal.js';
import {Boat} from './src/vessels/boat-state.js';
import {FLEET} from './src/vessels/junk-and-catamaran.js';
import {initializeWaterplanes} from './src/vessels/hull-dynamics.js';
import {selectVesselMesh} from './src/render/scene-resources.js';
import {Anchorage} from './src/voyage/anchorage.js';
import {updateBoat} from './src/vessels/sailing.js';
import {advanceSeaState} from './src/voyage/sea-state.js';
import {M4} from './src/core/math.js';
import {Waves} from './src/world/waves.js';
import {Weather,OVR} from './src/world/weather.js';
import {Sky} from './src/world/sky.js';
import {sceneCatalog,sceneOrigin} from './src/world/vantage-scenes.js';
import {boardVoyage} from './src/startup/aboard.js';
import {S,setUnderway,presentFirstFrame} from './src/voyage/state.js';
import {Ledger} from './src/storage/ledger.js';
import {bindSailingButton,installHelmInput,keyHalyard,keyHelm,TouchHelm} from './src/input/helm.js';
import {fishingBedAt} from './src/fishing/grounds-and-gear.js';
import {Cam} from './src/voyage/camera.js';
import {rebaseVoyage} from './src/voyage/simulation.js';
import {openVoyageLedger} from './src/startup/ledger.js';
import {voyageSlot,voyageProgressPrefix} from './src/storage/keys.js';
import {PortOffice} from './src/harbour/port-office.js';
import {Snd} from './src/audio/soundscape.js';

const dt=1/60, ship=FLEET[0];
const check=(c,m)=>{if(!c)throw Error(m)};
const hold=(kind,code,repeat=false)=>globalThis.testKey(kind,code,repeat);
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const XY=p=>[p.x,p.z];
const sample=(k)=>{
 const q=Fishing.target, ref=FishingStation.origin, visible=FishingRodMotion.waterPoint();
 const world=[visible[0]+Waves.originX,visible[2]+Waves.originZ];
 const ground=fishingBedAt(q);
 const fwd=Boat.fwd();
 return {k,heading:Boat.heading,rudder:Boat.rudder,bend:FishingRodMotion.bend.x,beat:FishingRodMotion.lureBeat,crank:FishingRodMotion.crank,phase:Fishing.phase,method:Fishing.method,bait:Fishing.baitId,hull:[Boat.x+Waves.originX,Boat.z+Waves.originZ],knots:Boat.speed*1.94384449,overGroundKnots:Math.hypot(Boat.u,Boat.v)*1.94384449,throughKeelKnots:(Boat.u-Boat.waterFlow[3])*1.94384449,
   boatArea:Boat.area,grounded:Boat.ground>0,grip:XY(ref),target:XY(q),tip:world,distance:dist(XY(ref),world),
   forward:(world[0]-Boat.x-Waves.originX)*fwd[0]+(world[1]-Boat.z-Waves.originZ)*fwd[1],
   column:ground.depth,bed:ground.kind,wet:Fishing.overWater(q),depth:Fishing.hookDepth,
   bottom:Fishing.bottomState,lineWind: Fishing.windRate,tow: Fishing.towLoad,
   drive:Fishing.lureDrive,trollWater:Fishing.troll?.waterSpeed??0,scope:Fishing.troll?.scope??null,interest:Fishing.interest,take:Fishing.take?.species.id??Fishing.catchFish?.species.id??null,
   period:Fishing.currentFeed?.conditions.period??null,weather:Fishing.currentFeed?.conditions.weather??null,
   pool:Fishing.currentFeed?.pool.map(s=>({id:s.id,layer:s.layer??null}))??[],message:Fishing.message};
};
const input={steer:0,sail:0,sheet:0,spill:false,ahead:false};
function step() {
 S.t=S.simT+=dt;
 Weather.update(dt);
 advanceSeaState(dt,Weather.cur,Weather.windBearing(Weather.cur.storm),Weather.absX(),Weather.absZ());
 Waves.update(S.simT);Sky.sampleSun(Weather.cur,Weather.hour);
 input.steer=keyHelm.sample(dt);
 input.sail=keyHalyard.sample(dt);
 updateBoat(Boat,dt,input,Weather.cur,S.gust,dt);
 Fishing.update(dt);
 FishingRodMotion.step(dt);
}
export async function run(c) {
 boardVoyage();setUnderway(true);presentFirstFrame();
 // Real voyage RNG takes the fixed seed from the boot query, never a species chooser.
 const scene=sceneCatalog.find(s=>s.id==='fishing-ledge'),point=sceneOrigin(scene);
 const localX=c.rebase?768:0;
 Waves.originX=point.x-localX;Waves.originZ=point.z;
 Object.assign(Boat,{ship,x:localX,z:0,y:0,area:c.sail,heading:-scene.course*Math.PI/180,u:c.speed,v:0,
  model:M4.trs([localX,0,0],-scene.course*Math.PI/180,0,0)});
 Boat.inv=M4.inv(Boat.model);initializeWaterplanes(FLEET);selectVesselMesh(Boat.ship);
 S.wt=200;S.t=S.simT=0; S.windTravel=[0,0];S.cloudOff=[0,0];S.gust={dir:0,k:1};
 Weather.hour=c.hour;Weather.paused=true;Weather.init(OVR.find(o=>o.name===c.weather)); Waves.init(154);
 Waves.windAng=Weather.windBearing(Weather.cur.storm);Waves.update(0);
 // Authoritative setter/phase/action path; only UI draw/audio and IndexedDB host are substituted.
 FishingHUD.update=()=>{};
 FishingSound.play=()=>{};FishingSound.stopSpool=()=>{};FishingSound.spool=()=>{};
 // Render camera is not part of this mechanical test.
 Cam.update=()=>{};
 const prior=globalThis.testLedgers;
 Ledger.open=(name,schema)=>{
  if(!prior.has(name))prior.set(name,schema.fresh());
  Ledger.name=name; Ledger.state=prior.get(name);
 };
 openVoyageLedger();
 const fresh=Ledger.state, baitStart=fresh.fishMarket.bait.shrimp;
 Ledger.change=async edit=>edit(fresh);
 PortOffice.panel=document.getElementById('port-office');
 Snd.ctx={state:'running'};
 FishingHUD.init();
 const archive={slot:voyageSlot,prefix:voyageProgressPrefix(),name:Ledger.name};
 if(c.readyOnly)return {archive,button:!!globalThis.trialButton,baitStart};
 installHelmInput();
 if(c.anchor){
    Anchorage.init();document.getElementById('anchor-drop').onclick();
    check(!!Anchorage.point,'actual anchor input must find a valid berth');
 }
 hold('keydown','KeyF');hold('keyup','KeyF');
 check(Fishing.phase==='ready','ordinary F must enter fishing');
 Fishing.setMethod('troll');
 const invalidRemains=Fishing.method;
 check(invalidRemains==='float','troll is not a selectable fourth method on this baseline');
 const gear=id=>document.getElementById(id);
 gear('fish-method-'+c.method).onclick();
 gear('fish-bait').onchange({target:{value:c.bait}});
 gear('fish-range').oninput({target:{value:'12'}});
 gear('fish-float-depth').onchange({target:{value:'0.5'}});
 gear('fish-sinker').onchange({target:{value:'45'}});
 if(!c.trial && !c.unarmedTrialPage)check(!globalThis.trialButton,'normal preview never adds experimental control');
 if(c.trial){
   check(globalThis.trialButton,'only the trial has its real gear control');
   if(c.wrongBait||c.anchor){
      globalThis.trialButton.onclick();
      return {c, off:!Fishing.trollSelected, phase:Fishing.phase, disabled:globalThis.trialButton.disabled,anchor:Anchorage.point?.depth??null};
   }
   check(!globalThis.trialButton.disabled,'the minnow toward open water enables it');
   globalThis.trialButton.onclick();
   check(Fishing.trollSelected && Fishing.method==='lure','opt-in does not replace ordinary method or logs');
   if(c.revert){gear('fish-method-lure').onclick();check(!Fishing.trollSelected,'ordinary lure click opts out');}
 }
 check(Fishing.baitFits(Fishing.bait,Fishing.method),'bait is legal for actual method');
 const aim=()=>[FishingStation.aim,Fishing.castRange];
 const ready=c.prepareKey && aim();
 if(c.prepareKey)hold('keydown',c.prepareKey);
 const adjusted=c.prepareKey && aim();
 const origin=XY(FishingStation.origin),land=XY(Fishing.castPoint());
 check(Fishing.overWater({x:land[0],z:land[1]}),'cast preview must be wet');
 hold('keydown','Space');hold('keyup','Space');await Promise.resolve();await Promise.resolve();await Promise.resolve();
 check(Fishing.phase==='cast','normal Space release must cast');
 if(c.touch){
   // This drives the registered touch handlers. It has no browser layout or hit-test engine.
   function touchControl(id){
     const element=gear(id), capture=new Set();
     return Object.assign(element,{getBoundingClientRect:()=>({left:0,width:100}),
       style:{setProperty(){}},setPointerCapture:id=>capture.add(id),
       releasePointerCapture:id=>capture.delete(id),hasPointerCapture:id=>capture.has(id)});
   }
   const thumb=touchControl('helm-axis'), raise=touchControl('touch-raise');
   touchControl('helm-rail');
   raise.dataset.steer='KeyW';TouchHelm.init();bindSailingButton(raise);
   const finger=pointerId=>({pointerId,pointerType:'touch',button:0,clientX:82,preventDefault(){}});
   for(let k=0;k<538;k++)step();
   check(Fishing.phase==='retrieve' && Fishing.towingHelm && Fishing.overWater(Fishing.target),'wet towing control');
   thumb.onpointerdown(finger(20));raise.onpointerdown(finger(21));
   const queued=keyHalyard.target;
   raise.onlostpointercapture(finger(21));
   const cancelled=[raise.hasPointerCapture(21),thumb.hasPointerCapture(20),keyHalyard.sample(dt)];
   raise.onpointerdown(finger(22));
   step();
   const bite={phase:Fishing.phase,species:Fishing.catchFish?.species.id,steer:input.steer,sail:input.sail};
   step();
   const released=[thumb.hasPointerCapture(20),raise.hasPointerCapture(22),input.steer,input.sail,keyHalyard.target];
   hold('keydown','KeyF');hold('keyup','KeyF');
   raise.onpointerdown(finger(23));raise.onpointerup(finger(23));step();
   return {queued,cancelled,bite,released,ordinaryOrder:keyHalyard.target,ordinarySail:input.sail};
 }
 if(c.prepareKey){
   const key=c.prepareKey;
   check(Fishing.towingHelm,'actual outgoing cast owns the helm');
   const read=()=>({phase:Fishing.phase,command:[input.steer,input.sail],rudder:Boat.rudder,area:Boat.area});
   const repeat=()=>hold('keydown',key,true);
   const before=read();
   repeat();step();const cast=read();
   for(let k=0;k<120 && Fishing.phase==='cast';k++)step();
   check(Fishing.phase==='retrieve' && Fishing.towingHelm && Fishing.overWater(Fishing.target),'first real wet retrieve');
   repeat();step();const retrieve=read();
   hold('keyup',key);hold('keydown',key);step();const acquired=read();
   repeat();step();const retained=read();
   hold('keydown','KeyF');hold('keyup','KeyF');
   repeat();step();const exited=read();
   hold('keyup',key);hold('keydown',key);step();const reclaimed=read();
   hold('keyup',key);
   return {ready,adjusted,before,cast,retrieve,acquired,retained,exited,reclaimed};
 }
 let entry=null, firstSteer=null, steering=null, tracks=[], firstHolding=null, afterWind=null, final=null,rebase=null;
 for(let k=1;k<=740;k++){
   step();
   if(Fishing.phase!=='cast'&&!entry){
     check(['wait','retrieve'].includes(Fishing.phase),'no wet landing '+Fishing.message);
     entry=sample(k);tracks.push(['entry',entry]);
     if(c.rebase){
       const before=[Waves.originX,Waves.originZ];
       rebaseVoyage(null);
       rebase={before,after:[Waves.originX,Waves.originZ],tip:sample(k),localX:Boat.x};
     }
   }
   if(entry && !firstHolding && Fishing.bottomState==='holding')firstHolding=sample(k);
   if(entry){
    const elapsed=k-entry.k;
    if(elapsed===12){
      firstSteer=sample(k);hold('keydown','KeyA');
      steering={during: keyHelm.sample(dt),before:Boat.rudder};
      if(!c.steer) hold('keyup','KeyA');
    }
    if(elapsed===36 && c.steer){tracks.push(['steered',sample(k)]);hold('keyup','KeyA');}
    if(elapsed===24 && c.hold){hold('keydown','Space');tracks.push(['input',sample(k)]);}
    if(elapsed===120 && c.hold){hold('keyup','Space');afterWind=sample(k);}
    if([1,24,60,120,180,300].includes(elapsed))tracks.push([elapsed,sample(k)]);
    if(Fishing.phase==='bite'||Fishing.phase==='lost'||elapsed>=(c.trial?480:300)){final=sample(k);break;}
   }
 }
 check(!!entry&&!!final,'fixture complete');
 let hooked=null;
 if(c.trial&&c.hook&&Fishing.phase==='bite'){
  hold('keydown','Space');hold('keyup','Space');
  hooked={phase:Fishing.phase,troll:Fishing.troll,target:XY(Fishing.target),fish:Fishing.catchFish?.species.id};
 }
 let laterBottom=null;
 if(c.method==='bottom'){
  for(let k=final.k+1;k<=entry.k+450;k++){
   step();if(['bite','lost'].includes(Fishing.phase)||k===entry.k+450){laterBottom=sample(k);break;}
  }
 }
 hold('keydown','KeyF');hold('keyup','KeyF');
 const off=Fishing.phase;
 const beforeKey=keyHelm.sample(dt);
 hold('keydown','KeyA');const offSteer=keyHelm.sample(dt);hold('keyup','KeyA');
 return {c,ship:ship.id,point,origin,land,invalidRemains,entry,firstHolding,firstSteer,steering,afterWind,final,laterBottom,hooked,tracks,rebase,archive,
   off,beforeKey,offSteer,inventory:fresh.fishMarket.bait.shrimp,baitStart};
}
`;
const compiled=build({stdin:{contents:probe,sourcefile:'trolling-trial-probe.js',resolveDir:root},bundle:true,
 format:'cjs',platform:'node',packages:'external',write:false,absWorkingDir:root,plugins:[cpuSources()],logLevel:'silent'})
 .then(result=>new vm.Script(result.outputFiles[0].text,{filename:'trolling-trial-bundle.js'}));
const base={method:'lure',bait:'minnow',speed:1.7,sail:.25,hold:false,hour:6.3,weather:'阴天'};
const queryBase='scene=fishing-ledge&seed=8';
const preview='?practice=trolling&'+queryBase;
const stock='?practice&'+queryBase;
async function run(q, raw={}, names=new Map()){
  const env=host(q), nodes=new Map(), listeners=new Map();
  if(raw.touch)env.matchMedia=env.window.matchMedia=q=>({matches:q==='(pointer:coarse)',addEventListener(){},removeEventListener(){}});
  const node=env.document.documentElement;
  Object.assign(node,{dataset:{boot:'ready'},hasAttribute(){return false;},setAttribute(){},removeAttribute(){},toggleAttribute(){}});
  env.document.getElementById=id=>{
    if(!nodes.has(id))nodes.set(id,{id,dataset:{},style:{},classList:{add(){},remove(){},toggle(){}},
     open:false,hidden:true,disabled:false,hasAttribute(){return false;},setAttribute(){},removeAttribute(){},
     addEventListener(){},after(button){env.trialButton=button;nodes.set(button.id,button);},
     replaceChildren(){},add(){},focus(){},blur(){},querySelector(){return null;}});
    return nodes.get(id);
  };
  env.document.createElement=tag=>({tagName:tag,disabled:false,setAttribute(){}});
  env.Option=class {constructor(text,value){this.text=text;this.value=value;}};
  env.document.querySelector=()=>null;
  env.addEventListener=(name,cb)=>listeners.set(name,cb);
  env.testKey=(kind,code,repeat)=>listeners.get(kind)({code,key:code==='Space'?' ':code.startsWith('Key')?code.slice(3).toLowerCase():code,
    repeat,target:{closest(){return null;},id:''},preventDefault(){},stopPropagation(){}});
  env.history={state:null};
  env.testLedgers=names;
  env.STORY_CONTENT=JSON.parse(source('content/story/world.json'));
  env.require=createRequire(path.join(root,'package.json'));
  env.setTimeout=setTimeout;env.clearTimeout=clearTimeout;
  env.localStorage={getItem(){return null;},setItem(){throw Error('No real browser storage in this fixture');}};
  env.sessionStorage=env.localStorage;env.window.setTimeout=setTimeout;env.window.clearTimeout=clearTimeout;
  (await compiled).runInNewContext(env,{timeout:20000});
  return structuredClone(await env.module.exports.run({...base,...raw}));
}
const d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const at=(r,k)=>r.tracks.find(([t])=>t===k)[1];

test('explicit unique trolling URL; actual archive selection isolates the practice debit',async()=>{
 const accounts=new Map();
 for(const [query,button,slot] of [
   [preview,true,'preview'],
   ['?'+queryBase,false,'story'],
   ['?voyage=free&'+queryBase,false,'free'],
   [stock,false,'preview'],
   ['?practice=other&'+queryBase,false,'preview'],
   ['?practice=trolling&practice=other&'+queryBase,false,'preview'],
   ['?practice=trolling&practice=trolling&'+queryBase,false,'preview'],
   ['?practice=other&practice=trolling&'+queryBase,false,'preview'],
   ['?practice=trolling%20&'+queryBase,false,'preview'],
   ['?trolling=1&'+queryBase,false,'story']
 ]){
   const seen=await run(query,{readyOnly:true},accounts);
   assert.equal(seen.button,button,query);
   assert.equal(seen.archive.slot,slot);
   assert.equal(seen.archive.name,seen.archive.prefix+'harbour');
 }
 assert.deepEqual(Array.from(accounts.keys()).sort(),['lone-sail.free.harbour','lone-sail.harbour','lone-sail.preview.harbour']);
 const normalNames=['lone-sail.harbour','lone-sail.free.harbour'];
 const before=normalNames.map(name=>structuredClone(accounts.get(name)));
 const bought=await run(preview,{method:'float',bait:'shrimp',unarmedTrialPage:true},accounts);
 assert.equal(bought.baitStart-bought.inventory,1);
 assert.equal(accounts.get('lone-sail.preview.harbour').fishMarket.bait.shrimp,bought.inventory);
 assert.deepEqual(normalNames.map(name=>structuredClone(accounts.get(name))),before);
});

test('stock float, bottom and held lure retain their natural bites; passive lure follows no stern',async()=>{
 const moving=await run(stock), low=await run(stock,{speed:0,sail:0});
 const float=await run(stock,{method:'float',bait:'shrimp'}), bottom=await run(stock,{method:'bottom',bait:'shrimp'});
 const held=await run(stock,{hold:true});
 const originals=[moving,low,float,bottom,held];
 assert.deepEqual(originals.map(r=>r.baitStart-r.inventory),[0,0,1,1,0]);
 for(const r of originals){
   assert.equal(d(moving.land,r.land),0);
   assert.ok(r.entry.wet && r.final.wet && !r.final.grounded);
   assert.equal(r.steering.during,0);assert.equal(r.offSteer,.48);
 }
 assert.ok(d(moving.entry.hull,moving.final.hull)>6);
 assert.ok(d(low.entry.hull,low.final.hull)<.5);
 for(const r of [moving,low]){
   assert.equal(d(r.entry.tip,r.final.tip),0);assert.equal(r.final.interest,0);assert.equal(r.final.depth,.012);
   assert.equal(r.final.take,null);
 }
 assert.deepEqual([float.final.take,float.final.k,float.final.depth],['sardine',343,.5]);
 assert.deepEqual([bottom.firstHolding.k,bottom.laterBottom.take,bottom.laterBottom.k],[250,'marbled-rockfish',487]);
 assert.deepEqual([held.final.take,held.final.k],['scad',376]);assert.ok(at(held,120).depth>.199);
});

test('trolling steers on real water, releases to the old fight, and keeps its live cast through a true rebase',async()=>{
 const active=await run(preview,{trial:true,hook:true,steer:true});
 const shifted=await run(preview,{trial:true,rebase:true});
 assert.deepEqual([active.final.take,active.hooked.phase,active.hooked.fish,active.hooked.troll],['scad','fight','scad',null]);
 assert.ok(at(active,'steered').rudder>.3);
 assert.ok(Math.abs(at(active,60).heading-at(shifted,60).heading)>.007);
 assert.ok(at(active,120).depth>.199 && at(active,120).bend<-.19);
 assert.equal(at(active,120).lineWind,0);
 assert.equal(at(active,120).crank,0);
 assert.equal(active.entry.scope,active.entry.distance);
 assert.equal(active.baitStart,active.inventory);
 const {before,after,tip,localX}=shifted.rebase;
 assert.equal(after[0]-before[0],768);
 assert.ok(Math.abs(localX)<4);
 assert.ok(d(tip.hull,shifted.entry.hull)<1e-7);
 assert.ok(d(tip.tip,shifted.entry.tip)<1e-6);
 assert.equal(tip.scope,shifted.entry.scope);
 // Before rebasing, the rendered grip translation has a Float32 ULP near local x=768m.
 const lineDelta=Math.abs(tip.distance-shifted.entry.distance);
 assert.ok(lineDelta<.0001,'horizontal line delta '+lineDelta+' m');
 assert.ok(d(shifted.entry.target,shifted.final.target)>8);
 assert.ok(shifted.final.scope===tip.scope);
 assert.ok(shifted.final.wet && !shifted.final.grounded);
});

test('trial eligibility, opt-out, slack/reverse and high-speed physical tow without attraction',async()=>{
 const stopped=await run(preview,{trial:true,speed:0,sail:0});
 const reverse=await run(preview,{trial:true,speed:-.65,sail:0});
 const fast=await run(preview,{trial:true,speed:4,sail:.7});
 const ordinary=await run(preview,{trial:true,revert:true});
 const badBait=await run(preview,{trial:true,wrongBait:true,bait:'spoon'});
 const anchored=await run(preview,{trial:true,anchor:true,speed:0,sail:0});
 for(const r of [stopped,reverse]){
   assert.equal(d(r.entry.target,r.final.target),0);assert.equal(r.final.depth,.012);
   assert.equal(r.final.trollWater,0);assert.equal(r.final.interest,0);assert.equal(r.final.take,null);
 }
 assert.ok(reverse.final.throughKeelKnots<-.6);
 assert.ok(at(fast,60).throughKeelKnots>5.3 && d(fast.entry.target,at(fast,60).target)>2.5);
 assert.deepEqual([at(fast,60).depth,at(fast,60).interest,at(fast,60).trollWater],[.012,0,0]);
 assert.ok(at(fast,300).depth>.19 && at(fast,300).trollWater>1);
 assert.deepEqual([ordinary.final.scope,ordinary.steering.during,ordinary.final.interest],[null,0,0]);
 for(const r of [badBait,anchored]) assert.deepEqual([r.disabled,r.off,r.phase],[true,true,'ready']);
 assert.ok(anchored.anchor>7);
 // Exercise the exact pure motion helper without an independently reimplemented formula.
 const pure=await import('../src/fishing/trolling-minnow.js');
 for(const parts of [[0,2,15],[-.8,2,15],[1,0,15],[1,2,12],[1,2,11]]){
   const state=pure.trollMotion(1/60,...parts,12);
   assert.deepEqual([state.travel,state.drive],[0,0]);
 }
 assert.deepEqual(pure.trollMotion(1/60,3,2,15,12),{travel:.05,drive:0,reason:'fast'});
});

test('a held aim or range key cannot recapture helm until released and pressed again',async()=>{
 const keys=['ArrowRight','ArrowUp'];
 const arms=await Promise.all(keys.map(prepareKey=>run(preview,{trial:true,prepareKey})));
 assert.deepEqual(arms.map(r=>[r.adjusted[0]!==r.ready[0],r.adjusted[1]!==r.ready[1]]),[[true,false],[false,true]]);
 assert.deepEqual(arms.map(r=>[r.cast.phase,r.retrieve.phase,r.exited.phase]),
   [['cast','retrieve','off'],['cast','retrieve','off']]);
 assert.deepEqual(arms.map(r=>[r.cast.command,r.retrieve.command,r.exited.command]),
   arms.map(()=>[[0,0],[0,0],[0,0]]));
 for(const [i,r] of arms.entries()){
   const sign=i===0?-1:1;
   for(const p of [r.acquired,r.retained,r.reclaimed])assert.equal(Math.sign(p.command[i]),sign,keys[i]);
 }
});
test('trolling touch holds do not queue sails and end when a real bite takes the helm',async()=>{
 const r=await run(preview,{trial:true,touch:true});
 assert.equal(r.queued,null);
 assert.deepEqual(r.cancelled,[false,true,0]);
 assert.deepEqual([r.bite.phase,r.bite.species,r.bite.sail],['bite','scad',1]);
 assert.ok(r.bite.steer<-.6);
 assert.deepEqual(r.released,[false,false,0,0,null]);
 assert.ok(r.ordinaryOrder>0);
 assert.equal(r.ordinarySail,1);
});