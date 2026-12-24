import { Boat, maxBrace } from '../vessels/boat-state.js';
import { Globe } from '../world/geography.js';
import { communityV1 } from './world-v1.js';
import { inView, M4, TAU, angWrap, clamp, lerp, smooth } from '../core/math.js';
import { setU } from '../render/gpu.js';
import { drawVessel } from '../render/passes/vessels.js';
import { Waves } from '../world/waves.js';
import { FLEET } from '../vessels/fleet.js';
import { Weather } from '../world/weather.js';

// The other player's own meshes: the running rigging is laid out for one trim at a time, even when both sail the same ship.
const met=new Map();
function shipMet(ship) {
  if (!met.has(ship)) met.set(ship,ship.build(ship));
  return met.get(ship);
}

/** Only position, heading and the share of sail set come over the wire. The rest is trimmed here to the wind both boats share. */
function trimmed(ship,heading,area) {
  const wind=Waves.windAng-heading, air=Weather.cur.wind, apparent=[Math.sin(wind)*air,Math.cos(wind)*air];
  const off=Math.acos(clamp(-Math.cos(wind),-1,1)), lee=apparent[0]<0 ? -1 : 1;
  const eased=clamp(ship.squareRig ? Math.max(off*.62-.38,Math.min(.87,off-.34)) : off-.34,.14,1.45);
  const fill=.55*smooth(.5,9,air)*smooth(.35,.8,off);
  return {ship,apparent,aws:air,area,spill:0,rudder:0,luff:0,jibLuff:0,sternLanternCover:true,canvasDye:{},
    boom:-lee*eased,jib:-lee*clamp(off-.34,0,.85),yard:lee*clamp(Math.PI/2-eased,0,maxBrace),
    billow:(ship.squareRig ? 1 : lee)*fill,jibBillow:lee*fill};
}

// Interpolate in public v1, but only draw absolute coordinates the new chart
// actually has. Neither public boat nor wake should hop across the new seam.
function peerChartOffset(x) {
  const here=Globe.xNear(Weather.absX(),communityV1.datumX);
  const dx=x-here;
  return Globe.xNear(x,communityV1.datumX)===x && Math.abs(dx)<Globe.width/2 ? dx : null;
}
const EncounterVessel = {
  samples:[], visible:false, framePose:null, frameTime:-Infinity, model:null,
  receive({x,z,heading,ship,sail}, now=performance.now()) {
    if (![x,z,heading,sail,now].every(Number.isFinite) || !FLEET.some(known=>known.id===ship) ||
        Math.abs(heading)>TAU || sail<0 || sail>1 || communityV1.xNear(x)!==x ||
        !communityV1.contains(z)) return;
    const latest=this.samples.at(-1);
    if (latest && now<latest.now) return;
    // A new hull or a large discontinuity can come from the other player's
    // local travel. Never sail an interpolated line across that discontinuity.
    if (latest && (latest.ship!==ship || now-latest.now>3500 ||
        Math.hypot(communityV1.dx(x-latest.x),z-latest.z)>120)) this.clear();
    this.samples.push({x,z,heading,ship,sail,now});
    if (this.samples.length>4) this.samples.shift();
  },
  clear() {
    this.samples.length=0;
    this.visible=false; this.framePose=null; this.frameTime=-Infinity; this.model=null;
  },
  wake(now) {
    const newest=this.samples.at(-1), previous=this.samples.at(-2);
    if (!previous || now-newest.now>1450) return null;
    const dt=(newest.now-previous.now)*.001;
    if (dt<.15 || dt>1.45) return null;
    const speed=Math.min(7.5,Math.hypot(communityV1.dx(newest.x-previous.x),newest.z-previous.z)/dt);
    if (speed<.65) return null;
    const pose=this.sample(now);
    return peerChartOffset(pose.x)===null ? null : {...pose,speed};
  },
  sample(now=performance.now()) {
    const rows=this.samples, newest=rows.at(-1);
    if (!newest || now-newest.now>3500) return null;
    const target=now-550;
    let a=rows[0], b=a;
    if (target<=a.now || rows.length===1) return a;
    for (let i=1;i<rows.length;i++) {
      a=b; b=rows[i];
      if (target<=b.now) break;
    }
    const time=b.now-a.now;
    if (time<=0) return b;
    // Pose output lags the 2 Hz packet stream. A late packet can use at
    // most 250 ms of capped prediction before the boat holds its position.
    const dx=communityV1.dx(b.x-a.x), dz=b.z-a.z;
    const between=clamp((target-a.now)/time,0,1);
    const beyond=clamp(target-b.now,0,250)/Math.max(time,250);
    const prediction=Math.min(beyond,5/Math.max(1,Math.hypot(dx,dz)));
    return {x:communityV1.xNear(a.x+dx*(between+prediction)),
      z:clamp(a.z+dz*(between+prediction),communityV1.zMin,communityV1.zMax),
      heading:angWrap(a.heading+angWrap(b.heading-a.heading)*between),
      ship:b.ship,sail:lerp(a.sail,b.sail,between)};
  },
  draw(P,vp,eye,frameTime,mirrored) {
    if (!this.samples.length) return;
    if (this.frameTime!==frameTime) {
      this.frameTime=frameTime;
      this.framePose=this.sample(frameTime);
      this.model=null;
    }
    if (!mirrored) this.visible=false;
    const pose=this.framePose;
    if (!pose) { this.clear(); return; }
    const ship=FLEET.find(ship=>ship.id===pose.ship);
    const dx=peerChartOffset(pose.x);
    if(dx===null) return;
    const x=Boat.x+dx,z=pose.z-Waves.originZ;
    const fromBoat=Math.hypot(x-Boat.x,z-Boat.z);
    if (fromBoat<.31*(Boat.ship.length+ship.length) || Math.hypot(x-eye[0],z-eye[2])>1550 ||
        !inView(vp,x,z,ship.length*.61,ship.rigHeight || ship.length*1.35)) return;
    if (!this.model) {
      const sn=Math.sin(pose.heading), cs=Math.cos(pose.heading), length=ship.length*.42, beam=ship.beam*.46+ship.hullOffset;
      const bow=Waves.height(x+length*sn,z+length*cs), stern=Waves.height(x-length*sn,z-length*cs);
      const star=Waves.height(x+beam*cs,z-beam*sn), port=Waves.height(x-beam*cs,z+beam*sn);
      const pitch=clamp(Math.atan2(stern-bow,2*length),-.28,.28), roll=clamp(Math.atan2(star-port,2*beam),-.33,.33);
      this.model=M4.trs([x,(bow+stern+star+port)*.25-.12*ship.depth,z],pose.heading,pitch,roll);
    }
    setU(P,'uWet',Weather.cur.rain*.62);
    drawVessel(P,shipMet(ship),{...trimmed(ship,pose.heading,lerp(.13,1,pose.sail)*(pose.sail>.015)),model:this.model});
    if (!mirrored) this.visible=true;
  }
};

export { EncounterVessel };
