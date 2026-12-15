'use strict';
// Scoped CampShore + real roof, fire and dry-standing contract. No Chromium or GPU.
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {createRequire}=require('node:module');
const vm=require('node:vm'), path=require('node:path');
const {build}=require('esbuild');
const root=process.cwd();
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
  const window={LoneSailCover:{setReportSource(){},bootRoot:node,bootQuery:query,voyageStoragePrefix:'camp-layout-test.',
    bootWork:()=>new Promise(()=>{}),getAssetsReady:()=>new Promise(()=>{}),getModelFiles:()=>new Promise(()=>{}),isOnDemandModel:()=>false},
    addEventListener(){},location:url,matchMedia};
  return {module,exports:module.exports,require,window,location:url,navigator:{userAgent:'LonelySail camp layout CPU'},
    matchMedia, AbortController, ResizeObserver:class{observe(){}}, addEventListener(){}, removeEventListener(){},
    document:{documentElement:node,getElementById:()=>node,getElementsByTagName:()=>[],querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}},
    performance, URL, URLSearchParams, TextEncoder, TextDecoder, crypto, console};
}


const cpu={host,syntheticGPU,cpuContext};const gpu='src/render/gpu.js', context='src/render/context.js';
function cpuSources(){
 return {name:'camp-layout-cpu-boundaries',setup(b){
  b.onResolve({filter:/^\./},({path:p,importer})=>importer.includes('/node_modules/') ? null : ({path:path.posix.normalize(path.posix.join(path.posix.dirname(path.isAbsolute(importer)?path.relative(root,importer):importer),p)),namespace:'exact'}));
  b.onResolve({filter:/^[^.]/,namespace:'exact'},({path:p})=>({path:p,external:true}));
  b.onLoad({filter:/.*/,namespace:'exact'},({path:p})=>{
   if( p===gpu) return {contents:cpu.syntheticGPU};
   if( p===context) return {contents:cpu.cpuContext.replace('clientHeight:720','clientHeight:720,focus(){},addEventListener(){}')};
   if (p==='src/camping/life.js' && process.env.CAMP_LAYOUT_FAULT==='rain') {
    const s=source(p),key='local.rain*(1-listener.roof)'; assert(s.includes(key));
    return {contents:s.replace(key,'local.rain')};
   }
   if( p==='src/render/static-targets.js') return {contents:source(p)+'\ncoastMaterials={ready:false,texture:null};\n'};
   return {contents:source(p),loader:p.endsWith('.json')?'json':/\.m?js$/.test(p)?'js':'text'};
  });
 }};
}
const probe=String.raw`import { CampShore } from './src/camping/shore.js';
import { CampLife } from './src/camping/life.js';
import { PineCampSite as site } from './src/camping/site.js';
import { campCanopyPosts } from './src/world/camp-canopy-layout.js';
import { makeCampFurniture } from './src/render/scene/camp-furniture.js';
import { FLEET } from './src/vessels/junk-and-catamaran.js';
import { initializeWaterplanes } from './src/vessels/hull-dynamics.js';
import { selectVesselMesh } from './src/render/scene-resources.js';
import { boardVoyage } from './src/startup/aboard.js';
import { installHelmInput } from './src/input/helm.js';
import { openVoyageLedger } from './src/startup/ledger.js';
import { Ledger } from './src/storage/ledger.js';
import { PortOffice } from './src/harbour/port-office.js';
import { Anchorage } from './src/voyage/anchorage.js';
import { voyagePosition, returnToVoyage } from './src/voyage/position.js';
import { advanceVoyageSea, advanceVoyageHull } from './src/voyage/simulation.js';
import { S, setUnderway, presentFirstFrame } from './src/voyage/state.js';
import { Globe } from './src/world/geography.js';
import { Weather, OVR } from './src/world/weather.js';
import { Waves } from './src/world/waves.js';
import { Boat } from './src/vessels/boat-state.js';
import { Cam } from './src/voyage/camera.js';
import { RT } from './src/render/targets.js';

const dt=1/60, neutral={steer:0,sail:0,sheet:0,spill:false,ahead:false};
const must=(c,msg)=>{if(!c)throw Error(msg);};
const byId=id=>document.getElementById(id);
function fireButton(id) { return CampLife.controls.group.children.find(n=>n.id===id); }
function tick(n) {
 for(let i=0;i<n;i++) {
  S.simT+=dt;S.t+=dt;
  advanceVoyageSea(dt);
  advanceVoyageHull(dt,dt,Weather.cur,neutral);
  if(CampShore.active)CampShore.update(dt,dt);
  Cam.update(dt);
 }
}
function walkMark(u,v) {
 const to=site.world(u,v), from=CampShore.player;
 CampShore.look((CampShore.yaw-Math.atan2(Globe.dx(to.x-from.x),to.z-from.z))/.004,0);
 globalThis.testKey('keydown','KeyW');
 try {
  for(let i=0;i<600;i++) {
   const p=CampShore.player;
   if (!p) throw Error('walk lost legal anchor');
   if(Math.hypot(Globe.dx(to.x-p.x),to.z-p.z)<.044)return;
   tick(1);
  }
  throw Error('blocked target: '+JSON.stringify({to:[u,v],end:site.local(CampShore.player.x,CampShore.player.z)}));
 } finally { globalThis.testKey('keyup','KeyW'); }
}
function roofAt(p,u,v,hi=32*32*6,lo=0) {
 let y=-Infinity;
 for(let i=lo;i<hi;i+=3) {
  const a=p.getX(i),b=p.getZ(i),dx=p.getX(i+1)-a,dz=p.getZ(i+1)-b,
    ex=p.getX(i+2)-a,ez=p.getZ(i+2)-b,det=dx*ez-dz*ex;
  if(Math.abs(det)<1e-9)continue;
  const s=((u-a)*ez-(v-b)*ex)/det,t=(dx*(v-b)-dz*(u-a))/det;
  if(s<-.00002||t<-.00002||s+t>1.00002)continue;
  const h=p.getY(i);
  y=Math.max(h+s*(p.getY(i+1)-h)+t*(p.getY(i+2)-h),y);
 }
 return Number.isFinite(y)?y:null;
}
export async function run(){
 boardVoyage();setUnderway(true);presentFirstFrame();RT.w=1280;RT.h=720;
 const ship=FLEET.find(f=>f.id==='sloop');
 initializeWaterplanes(FLEET);Boat.ship=ship;selectVesselMesh(ship);
 S.wt=200;S.t=S.simT=0;S.windTravel=[0,0];S.cloudOff=[0,0];S.gust={dir:0,k:1};
 Weather.hour=9;Weather.paused=true;
 // The CPU host starts with a loaded ledger instead of opening IndexedDB.
 Ledger.open=(name,schema)=>{Ledger.name=name;Ledger.state=schema.fresh();Ledger.loaded=true;Ledger.ready=Promise.resolve();};
 Ledger.change=async edit=>edit(Ledger.state);
 PortOffice.panel=byId('port-office');
 openVoyageLedger();
 CampShore.init();Anchorage.init();installHelmInput();
 // Same sand basin from the existing browser smoke; this is a legal staged
 // anchor, not a claim of having sailed that smoke's approach.
 const a={x:-275107.4,z:53682.6};
 const at={...voyagePosition(),x:a.x,z:a.z-Anchorage.bow,heading:0,u:0,v:0,area:0,ship:ship.id,hour:9,hourTgt:null,sheet:.7,autoTrim:true};
 Waves.originX=at.x;Waves.originZ=at.z;
 returnToVoyage(at); Weather.init(OVR.find(p=>p.name==='晨间薄雾'));
 Waves.init(154);Waves.windAng=Weather.windBearing(Weather.cur.storm);Waves.update(0);
 byId('anchor-drop').onclick();
 const anchor=Anchorage.point;
 must(anchor?.kind==='sand' && CampShore.canLand(),'official survey rejected staged wet sand '+JSON.stringify({anchor,note:byId('toast').textContent,origin:[at.x,at.z]}));
 must(byId('shore-land').onclick() && CampLife.site===site,'actual landing button did not mount original camp');
 tick(74);
 must(!CampShore.crossing,'landing not settled');
 const wet=OVR.find(p=>p.name==='中雨');
 must(wet,'existing mid-rain preset missing');
 Weather.init(wet); // Actual authored preset, not a synthetic number injected into rain.
 tick(64);
 const fire=CampLife.fire, visit=CampLife.sample().visit;
 const geom=makeCampFurniture((u,v)=>site.ground(u,v),CampLife.roof).furniture.geometry;
 const P=geom.attributes.position, root=CampLife.roof;
 const records=[];
 const added=CampLife.controls.add;
 const track=name=>{
  const {u,v}=site.local(CampShore.player.x,CampShore.player.z), c={};CampShore.camera(c);
  const s=CampLife.sample(), l=s.listener;
  const q={name,u,v,eye:c.pos[1],ground:site.ground(u,v),cloth:roofAt(P,u,v),covered:l.roof,
   rain:l.rain,worldRain:s.weather.rain,wetOpen:s.weather.wetOpen,wetCovered:s.weather.wetCovered,
   fire:s.fire.state,heat:s.fire.heat,distance:l.distance,visit:s.visit,seated:CampShore.seated,fireButtonsHidden:CampLife.controls.group.hidden};
  must(fire===CampLife.fire&&visit===s.visit,'actual camp/fire changed between steps');
  must(Anchorage.point===anchor&&CampShore.anchor===anchor&&Boat.ship===ship,'same actual anchor or ship lost ashore');
  records.push(q);return q;
 };
 const open=track('beach');
 must(open.cloth===null&&open.covered===0&&open.worldRain>.1&&open.rain===open.worldRain,'outside shelter negative failed '+JSON.stringify(open));
 must(CampLife.controls.group.hidden,'fire controls shown on beach');
 fireButton('camp-ignite').onclick();
 must(CampLife.sample().fire.state==='out','out-of-range button bypassed physics');
 walkMark(3.8,-2);walkMark(1.3,-.8);
 must(!CampLife.controls.group.hidden,'fire never became reachable');
 // In real mid-rain, zero stock must not ignite or start a debit.
 must(Ledger.state.provisions.firestarter===0,'fresh voyage must have no staged dry kindling');
 fireButton('camp-ignite').onclick();
 must(CampLife.sample().fire.state==='out'&&!CampLife.igniting,'rain ignition bypassed dry kindling');
 // Stage one existing consumable only in this CPU fixture's ledger.
 await Ledger.change(draft=>{draft.provisions.firestarter=1;});
 fireButton('camp-ignite').onclick();
 must(CampLife.igniting,'legal rain ignition did not start the original debit');
 for(let i=0;i<8&&CampLife.igniting;i++)await Promise.resolve();
 must(!CampLife.igniting&&Ledger.state.provisions.firestarter===0&&CampLife.sample().fire.state==='small',
   'legal rain ignition did not consume one dry kindling and light the hearth');
 tick(15);
 added.onclick();tick(15);
 const hot=track('lit fire');
 must(hot.heat>0&&hot.fire!=='out','real fuel/hearth missing');
 // The west side bypass stays clear of the bench and of the four original
 // posts. This test does not attempt the earlier bench crossing witness.
 walkMark(1.3,1.43);walkMark(-2.75,1.43);walkMark(-2.75,3.24);walkMark(-2.10,3.24);
 const covered=track('west bypass standing under cover');
 must(covered.covered>.99&&covered.cloth>covered.eye&&covered.rain<.01&&covered.wetCovered<covered.wetOpen,'no actual roof/listener alignment');
 must(CampLife.controls.group.hidden,'outside reach under roof, expected controls hidden');
 must(!byId('shore-seat').hidden,'seat not reachable from safe middle');
 byId('shore-seat').onclick();tick(2);
 const seated=track('seat under real cloth');
 must(CampLife.inReach()&&!CampLife.controls.group.hidden,'actual seated position should still be in fire reach');
 must(seated.seated&&seated.cloth>seated.eye&&seated.covered>.99&&seated.rain<.01,'seat/roof alignment lost');
 byId('shore-seat').onclick();tick(2);
 const stood=track('button rise same foothold');
 must(!stood.seated&&Math.hypot(stood.u-seated.u,stood.v-seated.v)<1e-7&&stood.eye>seated.eye+.10&&stood.cloth>stood.eye&&stood.rain===seated.rain,'standing under native cloth changed foot / entered roof / lost rain shelter');
 must(stood.fire!=='out'&&stood.heat>0,'fire reset from seating');
 // Vertically check rendered cloth at all four pole corners and the original
 // nine-sided support trunk against the same island bed. Don't add railings.
 const posts=campCanopyPosts(root).map((p,i)=>{
  const off=32*32*6+i*(9*24*5+5*24*2), end=off+9*24;
  let low=Infinity,high=-Infinity;
  for(let j=off;j<end;j++){low=Math.min(low,P.getY(j));high=Math.max(high,P.getY(j));}
  const cloth=roofAt(P,p.u,p.v),ground=site.ground(p.footU,p.footV);
  must(cloth!==null&&low<=ground+.015&&high>=cloth&&high-cloth<.16,'stock support does not connect real ground and canvas '+JSON.stringify({p,low,high,cloth,ground}));
  return {id:i+1,ground,cloth,baseEmbeddedM:ground-low,tipAboveClothM:high-cloth};
 });
 must(byId('shore-return').onclick()&&Anchorage.point===anchor&&Boat.ship===ship&&!CampShore.active&&!CampLife.sample()&&CampLife.lastGround.site===site,'normal return did not clear camp / keep boat and same anchor');
 geom.dispose();
 return {fixture:'Pine actual controls, 60 Hz, stock map and Three, CPU browser boundary; stationary anchor approach, no UI/GPU smoke',
   anchor:{x:anchor.x,z:anchor.z,depth:anchor.depth,radius:anchor.radius},water:{time:S.simT,h:Waves.Hs},records,posts,rainIgnition:{emptyStockRejected:true,consumed:1},returnedSameHullAndAnchor:true};
}
`;
async function main(){
 const payload=await build({absWorkingDir:root,stdin:{contents:probe,sourcefile:'camp-layout-cpu.mjs',resolveDir:root},bundle:true,
    format:'cjs',platform:'node',write:false,plugins:[cpuSources()],loader:{'.wgsl':'text'},
    define:{STORY_CONTENT:'{}',CAPE_SHORE_QA:'false'}});
 const qs='?practice&scene=08&seed=154';
   const h=host(qs),nodes=new Map(),handlers={},rootNode=h.document.documentElement;
   const eventTable=(target,type,fun)=>(handlers[type]??=[]).push(fun);
   h.addEventListener=h.window.addEventListener=(n,f)=>eventTable(null,n,f);
   const make=(id,tagName='DIV')=>{
    const x={id,tagName,textContent:'',hidden:false,disabled:false,style:{setProperty(){},removeProperty(){}},dataset:{},
     classList:{add(){},remove(){},toggle(){},contains(){return false;}}, children:[],setAttribute(){},removeAttribute(){},toggleAttribute(){},hasAttribute(){return false;},
     addEventListener(n,f){eventTable(x,n,f);}, removeEventListener(){},
     append(n){x.appendChild(n);},appendChild(n){n.parentNode=x;x.children.push(n);return n;},prepend(n){n.parentNode=x;x.children.unshift(n);},animate(){},replaceChildren(...v){x.children=v;},
     setPointerCapture(){},hasPointerCapture(){return false;},releasePointerCapture(){},
     remove(){if(x.parentNode)x.parentNode.children=x.parentNode.children.filter(n=>n!==x);},
     focus(){},closest(){return null;},matches(){return false;},contains(n){return x===n;},
     getContext(){return null;},querySelector(sel){return id==='shore-controls'&&sel==='header strong'?node('shore-title'):null;},
     querySelectorAll(){return [];}, getBoundingClientRect(){return {width:1280,height:720};},
     getAttribute(){return null;}, showPopover(){},hidePopover(){},showModal(){x.open=true;},close(){x.open=false;},
    };return x;
   };
   const node=id=>{if(!nodes.has(id))nodes.set(id,make(id));return nodes.get(id);};
   const attrs=new Set();
   Object.assign(rootNode,{dataset:{boot:'ready'},hasAttribute:n=>attrs.has(n),toggleAttribute(n,v){if(v)attrs.add(n);else attrs.delete(n);},setAttribute:n=>attrs.add(n),removeAttribute:n=>attrs.delete(n)});
   h.document={documentElement:rootNode,getElementById:node,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:(n,f)=>eventTable(null,n,f),
     createElement:tag=>make('',tag),getElementsByTagName:()=>[]};
   node('shore-header').appendChild(node('shore-title'));node('shore-controls').appendChild(node('shore-header'));
   Object.assign(h,{localStorage:{getItem(){return null;},setItem(){},removeItem(){},length:0},
     sessionStorage:{getItem(){return null;},setItem(){},removeItem(){}},history:{state:null,replaceState(s){this.state=s;}},
     requestAnimationFrame(){}, testKey:(type,code,repeat=false)=>{
       const key=code==='Escape'?'Escape':code.slice(-1).toLowerCase();
       for(const fn of handlers[type]??[])fn({key,code,repeat,target:node('c'),preventDefault(){},stopPropagation(){}});
     },
   });
   vm.runInNewContext(payload.outputFiles[0].text,h,{filename:'real-camp-layout-compiled.cjs'});
 process.stdout.write(JSON.stringify(await h.module.exports.run(),null,2)+'\n');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
