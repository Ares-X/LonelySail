import { angWrap, M4, TAU } from '../core/math.js';
import { SURGE_WAVE } from '../shaders/sky.js';
import { Globe } from '../world/geography.js';
import { foldPole } from '../world/polar-passages.js';

// All inputs belong to the already running voyage. Move no cargo, account
// or local helm state here; the ordinary tick below will save the new chart fix.
function crossPolarFrame({boat,waves,weather,state,camera,fishing,fishingStation,spray,trail,wind,landing},pole) {
  const bx=boat.x,bz=boat.z, x=waves.originX+bx,z=waves.originZ+bz;
  const folded=foldPole({x,z,heading:boat.heading,u:boat.u,v:boat.v,wind},pole);
  const local=(p)=>{p.x=bx*2-p.x;p.z=bz*2-p.z;};
  const localXYZ=(p,i=0)=>{p[i]=bx*2-p[i];p[i+2]=bz*2-p[i+2];};
  const turnXZ=(p,i=0)=>{p[i]=-p[i];p[i+2]=-p[i+2];};
  const turn=(a)=>angWrap(a+Math.PI);
  if(fishing.phase!=='off'){
    // The live line is in absolute chart metres. Only carry attached gear and
    // the hooked fish; a free school or an island does not change meridian.
    const attached=new Set([fishing.target,fishing.castFrom,fishing.castTo,
      fishing.pendingCast?.point,fishing.pursuit,fishing.cover]);
    for(const p of attached)if(p){
      p.x=folded.x-Globe.dx(p.x-x);
      p.z=folded.z-(p.z-z);
    }
    if(fishing.pursuit)fishing.pursuit.yaw=turn(fishing.pursuit.yaw);
    if(fishing.cover)fishing.cover.bearing=turn(fishing.cover.bearing);
    if(fishing.hookAttitude)fishing.hookAttitude.yaw=turn(fishing.hookAttitude.yaw);
    if(fishing.pendingCast)fishing.pendingCast.angle=turn(fishing.pendingCast.angle);
    fishing.angle=turn(fishing.angle);
    fishing.runHeading=turn(fishing.runHeading);
    if(Number.isFinite(fishingStation.fightBearing))fishingStation.fightBearing=turn(fishingStation.fightBearing);
  }
  for(const p of new Set([boat.bowHit,boat.entryPoint,landing,state.pendingHullSound])) if(p)local(p);
  localXYZ(camera.pos); localXYZ(camera.tgt); turnXZ(camera.dir); turnXZ(camera.up);
  for(let i=0;i<spray.p.length/4;i++)if(spray.p[4*i+3]>0){
    localXYZ(spray.p,4*i);turnXZ(spray.v,3*i);
  }
  for(let i=0;i<spray.sheetCount*16;i+=16){
    localXYZ(spray.sheets,i);spray.sheets[i+4]*=-1;spray.sheets[i+5]*=-1;
  }
  for(const burst of spray.deckBursts){
    localXYZ(burst.origin);
    for(const v of [burst.side,burst.fore,burst.velocity,burst.air])turnXZ(v);
    burst.slip[0]*=-1;burst.slip[1]*=-1;
  }
  for(const knot of [...trail.pts,trail.head])if(knot){
    local(knot);
    // In each packed flow angle the zero component is encoded as 128.
    const [east,north]=[knot.flow&255,(knot.flow>>>8)&255];
    knot.flow=(knot.flow&0xffff0000)|((256-east)&255)|(((256-north)&255)<<8);
  }
  boat.heading=folded.heading;boat.tw[0]*=-1;boat.tw[1]*=-1;
  boat.model=M4.trs([bx,boat.y,bz],boat.heading,boat.pitch,boat.roll);
  boat.inv=M4.inv(boat.model);
  // A half-world coordinate change must not be treated as 12 hours of sailing.
  weather.lastSolarX=folded.x+Globe.dx(weather.lastSolarX-x);
  weather.timer=0;
  state.polarCompass=1;
  state.windTravel[0]+=(folded.x-x)/4;
  state.windTravel[1]+=(folded.z-z)/4;
  const phaseOriginX=x+folded.x,phaseOriginZ=z+folded.z;
  // Rotate the spectrum without moving a crest relative to the deck.
  for(let i=0;i<waves.n;i++){
    const d=waves.dir[i], phase=d[0]*phaseOriginX+d[1]*phaseOriginZ;
    waves.phi0[i]=(waves.phi0[i]+waves.k[i]*phase)%TAU;
    if(i===SURGE_WAVE && waves.surge)waves.surge.anchor-=phase;
    d[0]=-d[0];d[1]=-d[1];
  }
  waves.originX=folded.x-bx;waves.originZ=folded.z-bz;
  waves.windAng+=Math.PI;
  waves.update(state.simT);
  return folded.wind;
}

export { crossPolarFrame };
