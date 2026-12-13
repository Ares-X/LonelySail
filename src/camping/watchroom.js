import { angWrap, clamp } from '../core/math.js';
import { QS } from '../voyage/catalog.js';
import { Globe } from '../world/geography.js';
import { PineCampSite } from './site.js';

function selectWatchroomMode(query) {
  const scenes=query.getAll('scene'), practice=query.getAll('practice'), media=query.getAll('harbourInterior');
  const test=query.getAll('test');
  if (scenes.length!==1 || scenes[0]!=='08' || practice.length!==1 || practice[0]!=='harbour-interior' ||
      media.length!==1 || test.length>1 || test.length===1 && test[0]!=='') return null;
  return media[0]==='2d' || media[0]==='3d' ? media[0] : null;
}
const watchroomMode=globalThis.__LONELYSAIL_HARBOUR_INTERIOR_QA__ ? selectWatchroomMode(QS) : null;
const sceneKey='rain-watchroom';
// Reusable local room dimensions; west-to-east x, uphill/inside +z, metres.
const room=/* @__PURE__ */ (()=>Object.freeze({halfWidth:2.35,depth:3.8,height:2.68,wall:.15,
  doorHalf:.56,doorHeight:2.18,doorThickness:.064,desk:Object.freeze([-.42,1.81,1.12,2.68]),
  rampHalf:1.32,rampLength:3.15,playerRadius:.20,reach:1.25,lamp:Object.freeze([.80,1.08,2.36])}))();
const {halfWidth:w,depth:d,wall:t,doorHalf:h}=room;
const obstacles=/* @__PURE__ */ (()=>Object.freeze([
  [-w,-.064,-h+.046,t],[h-.046,-.064,w,t],[-w,0,-w+t,d],[w-t,0,w,d],[-w,d-t,w,d],room.desk,
  [-room.rampHalf,-2.75,-room.rampHalf+.085,0],[room.rampHalf-.085,-2.75,room.rampHalf,0]
].map(Object.freeze)))();
const maxDoorAngle=-1.60;
const doorAngle=openness=>maxDoorAngle*openness;
const hitBox=(x,z,[x0,z0,x1,z1])=>Math.hypot(x-clamp(x,x0,x1),z-clamp(z,z0,z1))<room.playerRadius;
function hitsDoor(x,z,openness) {
  const a=doorAngle(openness), c=Math.cos(a), s=Math.sin(a);
  return hitBox(c*(x+h)-s*z,s*(x+h)+c*z,[0,-room.doorThickness*.5,2*h,room.doorThickness*.5]);
}
function blocksWatchroom(x,z,openness) {
  return obstacles.some(box=>hitBox(x,z,box)) || hitsDoor(x,z,openness);
}

// One diagnostic host, not an additional geometry terrain or a formal port landing.
const siteU=4.55, siteV=-3.68;
let placement;
function watchroomPlacement() {
  if (!watchroomMode) return null;
  if (placement) return placement;
  const site=PineCampSite, point=site.world(siteU,siteV), forward=site.world(siteU,siteV+1);
  const heading=Math.atan2(Globe.dx(forward.x-point.x),forward.z-point.z);
  let maxGround=-Infinity, rampGround=-Infinity, low=Infinity;
  for (let j=0;j<=8;j++) for (let i=0;i<=8;i++) {
    const u=siteU-w+2*w*i/8, v=siteV+d*j/8, y=site.ground(u,v);
    maxGround=Math.max(maxGround,y); low=Math.min(low,y);
  }
  for (let i=0;i<=8;i++) rampGround=Math.max(rampGround,
    site.ground(siteU-room.rampHalf+2*room.rampHalf*i/8,siteV-room.rampLength));
  return placement=Object.freeze({x:point.x,z:point.z,heading,y:maxGround+.12,
    rampY:rampGround+.045,foundationY:low-.18});
}
function siteLocal(u,v) {return {x:u-siteU,z:v-siteV};}
function watchroomFootY(u,v,terrainY) {
  const p=watchroomPlacement();
  if (!p) return terrainY;
  const {x,z}=siteLocal(u,v);
  if (z>=0 && z<=d && Math.abs(x)<=w) return p.y;
  if (z>=-room.rampLength && z<0 && Math.abs(x)<=room.rampHalf) {
    const a=1+z/room.rampLength;
    return p.rampY+a*(p.y-p.rampY);
  }
  return terrainY;
}

// No input, progression or storage ownership. CampShore is the only writer.
let state=null;
function startWatchroom(site,player,yaw) {
  if (!watchroomMode || site!==PineCampSite) return;
  state={openness:0,targetOpen:false,tick:0};
  stepWatchroom(site,player,yaw,false,0);
}
function stopWatchroom() {state=null;}
function watchroomBlocksStep(from,to) {
  if (!state) return false;
  const a=siteLocal(from.u,from.v), b=siteLocal(to.u,to.v);
  const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.10));
  for (let i=1;i<=n;i++) {
    const k=i/n;
    if (blocksWatchroom(a.x+k*(b.x-a.x),a.z+k*(b.z-a.z),state.openness)) return true;
  }
  return false;
}
function canToggleWatchroom() {
  return !!state && Math.hypot(state.x,state.z)<=room.reach;
}
function toggleWatchroom() {
  if (!canToggleWatchroom()) return false;
  state.targetOpen=!state.targetOpen;
  return true;
}
function stepWatchroom(site,player,yaw,moving,dt) {
  if (!state) return;
  const {u,v}=site.local(player.x,player.z);
  const {x,z}=siteLocal(u,v);
  const target=+state.targetOpen;
  const delta=clamp(target-state.openness,-2.6*dt,2.6*dt);
  if (delta) {
    const n=Math.ceil(Math.abs(delta)*18);
    for (let i=0;i<n;i++) {
      const next=clamp(state.openness+delta/n,0,1);
      if (hitsDoor(x,z,next)) break;
      state.openness=next;
    }
    if (Math.abs(state.openness-target)<1e-7) state.openness=target;
  }
  Object.assign(state,{x,z,yaw:angWrap(yaw-watchroomPlacement().heading),moving});
  state.tick++;
}
function watchroomDoorOpenness() {return state?.openness ?? 0;}
function harbourInteriorPreview() {
  if (!state) return null;
  const {x,z,yaw,moving,openness,targetOpen,tick}=state;
  const a=watchroomPlacement();
  return Object.freeze({mode:watchroomMode,sceneKey,phase:Math.abs(x)<w && z>t*.5 && z<d ? 'inside' : 'shore',
    walkLocal:Object.freeze({x,z,yaw,moving}),door:Object.freeze({openness,targetOpen}),
    anchor:Object.freeze({x:a.x,z:a.z,heading:a.heading}),tick});
}
export {
  room, sceneKey, watchroomMode, watchroomPlacement, watchroomFootY, doorAngle,
  startWatchroom, stopWatchroom, watchroomBlocksStep, canToggleWatchroom, toggleWatchroom, stepWatchroom,
  watchroomDoorOpenness, harbourInteriorPreview
};
