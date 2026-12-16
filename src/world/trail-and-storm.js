import { Boat } from '../vessels/boat-state.js';
import { Globe } from './geography.js';
import { TAU, clamp, mulberry32, smooth } from '../core/math.js';
import { LIGHTNING_BRANCH_SEGMENTS, LIGHTNING_SEGMENTS, LIGHTNING_TRUNK_SEGMENTS } from '../shaders/sky.js';
import { Foam } from './foam.js';
import { Waves } from './waves.js';
import { Sky } from './sky.js';
import { hullData } from '../vessels/hull-data.js';
import { hullWaterlineAt } from '../vessels/geometry.js';
import { OVR, Weather } from './weather.js';
import { RT } from '../render/targets.js';
import { Cam } from '../voyage/camera.js';
import { voyageRandom } from '../core/voyage-seed.js';
import { Snd } from '../voyage/aboard.js';

// Times and relative strengths of the return strokes, shared by the flash and the sound.
function lightningStrokes(kind, random = voyageRandom) {
  if (kind === 'double') return [[0, .84], [.40+.33*random(), 1]];
  if (kind === 'peel') return [[0, .88], [.23+.10*random(), .56], [.61+.23*random(), 1]];
  return [[0, 1]];
}

/* ---------- small systems ---------- */
// Match the f32 positions and packed stern offsets used by closestEmission.
const f32=Math.fround;
function trailSegmentSides(a,b,hullOffset) {
  const ax=f32(a.x), az=f32(a.z), bx=f32(b.x), bz=f32(b.z);
  const usable=(x0,z0,x1,z1)=>{
    const dx=f32(x1-x0), dz=f32(z1-z0);
    return f32(f32(dx*dx)+f32(dz*dz))>=f32(.000064);
  };
  if (f32(hullOffset)<=f32(.01)) return Number(usable(ax,az,bx,bz));
  const scale=f32(f32(1.5*f32(hullOffset))/127);
  const offset=(flow,shift)=>f32((((flow>>>shift)&255)-128)*scale);
  const apx=offset(a.flow,0), apz=offset(a.flow,8), bpx=offset(b.flow,0), bpz=offset(b.flow,8);
  const port=usable(f32(ax+apx),f32(az+apz),f32(bx+bpx),f32(bz+bpz));
  const star=usable(f32(ax-apx),f32(az-apz),f32(bx-bpx),f32(bz-bpz));
  return Number(port) | (Number(star)<<1);
}

function canFoldWakeHead(head,knot,older,t,hullOffset) {
  const continuous=(a,b)=>f32(f32(t-b.t)-f32(t-a.t))<=f32(1.1);
  if (!continuous(head,knot) || trailSegmentSides(head,knot,hullOffset)) return false;
  return !older || continuous(head,older) &&
    trailSegmentSides(head,older,hullOffset)===trailSegmentSides(knot,older,hullOffset);
}

const Trail = {
  sternHead: new Float32Array(2),
  pts: [], head: null, u: new Float32Array(160), flow: new Uint32Array(40), bounds: new Float32Array(4), n: 0,
  reset() {
    Foam.reset();
    this.pts.length = 0; this.head = null; this.n = 0;
    this.u.fill(0); this.flow.fill(0); this.bounds.fill(0); this.sternHead.fill(0);
  },
  update(dt, t) {
    const ship=Boat.ship, m=Boat.model, z=-.489*ship.length;
    const forward=Boat.u-Boat.waterFlow[5];
    const across=Boat.v+Boat.yawRate*z-Boat.waterFlow[4];
    const speed=Math.hypot(forward,across);
    while (this.pts.length && t - this.pts[this.pts.length-1].t >= 18) this.pts.pop();
    if (this.head && t - this.head.t >= 18) this.head = null;
    this.sternHead.fill(0);
    if (Boat.waterborne && Boat.u>.16 && forward>.12) {
      const span = ship.hullOffset || .47*hullData(ship).halfBeam(z);
      const keel = hullData(ship).keel(z);
      // Intersect each transom's tilted section with its own patch of water.
      // Heel and a crossing wave can leave one canoe lightly loaded or airborne.
      const sternContact = (side, index) => {
        const x = side*span;
        const guess=(Boat.hullSea[4+index]-m[13]-m[1]*x-m[9]*z)/m[5];
        const parcel=[0,0,0], contact=hullWaterlineAt(m,x,z,guess,parcel);
        const wet=smooth(-.04*ship.depth,.19*ship.depth,contact.localY-keel);
        const localSpeed=forward-side*Boat.yawRate*span;
        const loading=clamp((localSpeed+.55*side*across)/Math.max(.35,speed),0,1.65);
        parcel[2]=wet*loading*clamp(.78+.20*ship.depth,.82,1.16);
        return parcel;
      };
      const port=sternContact(1,0), star=sternContact(-1,1);
      // Bow slamming can continue at anchor. Only flow past a wetted stern
      // displaces the new wake, with each float carrying its own load.
      const headLimit=.13+.12*ship.beam+.095*ship.depth;
      const head=-headLimit*Math.expm1(-forward*forward/(2*9.81*headLimit));
      this.sternHead[0]=head*port[2]; this.sternHead[1]=head*star[2];
      const sx=.5*(port[0]+star[0]), sz=.5*(port[1]+star[1]);
      // Each stern has its own water parcel and local loading in a turn.
      const axisByte = (a,b) => 128+Math.round(127*clamp((a-b)/(3*span),-1,1));
      const loadByte = load => Math.round(127.5*clamp(load,0,2));
      const flow=axisByte(port[0],star[0]) | axisByte(port[1],star[1])<<8 |
        loadByte(port[2])<<16 | loadByte(star[2])<<24;
      const h=this.head || (this.head={});
      Object.assign(h,{x:sx,z:sz,t,s:speed,flow,load:(port[2]+star[2])*.5});
      const last=this.pts[0];
      if (!last || (t-last.t>=.45 && Math.hypot(sx-last.x,sz-last.z)>.06)) {
        this.pts.unshift({...h});
        if (this.pts.length>39) this.pts.pop();
      }
    }
    // Freeze the last emission when hove to. Old waves keep travelling by age.
    if (!this.head) { this.n=0; return; }
    // A freshly recorded knot already is the live stern, including while stopped.
    // Sending both copies would start the GPU track with a zero-length segment.
    const [latest,older]=this.pts;
    const headCount=latest?.t===this.head.t ? 0 : 1;
    // Refs #633. An invalid first segment can suppress the wake for a frame on iOS.
    // Keep the live stern for this upload and retain the knot for the next update.
    const fold=headCount===1 && latest!==undefined && canFoldWakeHead(this.head,latest,older,t,ship.hullOffset);
    const pointCount=this.pts.length+headCount;
    this.n=pointCount-Number(fold);
    // Include the bow crest outside the quarters and keep folded knots in the culling bounds.
    const margin=ship.hullOffset+Math.max(ship.beam+4,.48*ship.length+.38*ship.beam+2);
    this.bounds.set([Infinity,Infinity,-Infinity,-Infinity]);
    for (let i=0, slot=0; i<pointCount; i++) {
      const p=i<headCount?this.head:this.pts[i-headCount], age=t-p.t;
      if (!fold || i!==1) {
        const o=4*slot;
        this.u[o]=p.x; this.u[o+1]=p.z; this.u[o+2]=age; this.u[o+3]=p.s;
        this.flow[slot++]=p.flow;
      }
      const pad=margin+.45*p.s*age;
      this.bounds[0]=Math.min(this.bounds[0],p.x-pad); this.bounds[1]=Math.min(this.bounds[1],p.z-pad);
      this.bounds[2]=Math.max(this.bounds[2],p.x+pad); this.bounds[3]=Math.max(this.bounds[3],p.z+pad);
    }
  },
  shift(dx,dz) {
    for (const p of this.pts) { p.x-=dx; p.z-=dz; }
    if (this.head) { this.head.x-=dx; this.head.z-=dz; }
  }
};
function lightningExposure(strokes, decay, begin, end) {
  let energy=0;
  for (const [offset,strength] of strokes) {
    const a=Math.max(0,begin-offset), b=Math.min(5*decay,end-offset);
    if (b>a) energy+=strength*decay*Math.exp(-a/decay)*-Math.expm1(-(b-a)/decay);
  }
  return energy/Math.max(1e-6,end-begin);
}
function thunderDelay(source, eye) {
  return Math.hypot(Globe.dx(source.x-eye.x),source.y-eye.y,source.z-eye.z)/343;
}
const Storm = {
  timer:6, departureTimer:2.3, motion:matchMedia('(prefers-reduced-motion: reduce)'),
  strike:null, flash:0, pending:null, kind:null, remainingKinds:[],
  light:new Float32Array(4), segments:new Float32Array(8*LIGHTNING_SEGMENTS), segmentCount:0,
  nextKind() {
    if (!this.remainingKinds.length) this.remainingKinds = ['crack', 'double', 'roll', 'peel'];
    // Draw without replacement; also avoid repeating the last strike across two draws.
    const choices = this.remainingKinds.filter(kind => kind !== this.kind);
    const kind = choices[Math.floor(voyageRandom()*choices.length)];
    this.remainingKinds.splice(this.remainingKinds.indexOf(kind), 1);
    this.kind = kind;
    return kind;
  },
  generateChannel(strike) {
    const random=mulberry32(strike.seed), cloud=strike.kind==='roll';
    const yaw=random()*TAU, dx=Math.sin(yaw), dz=Math.cos(yaw);
    let count=0;
    const append=(a,b,weight)=>{
      const i=count++*8, out=this.segments;
      out[i]=a[0]; out[i+1]=a[1]; out[i+2]=a[2]; out[i+3]=weight;
      out[i+4]=b[0]; out[i+5]=b[1]; out[i+6]=b[2]; out[i+7]=0;
    };
    const path=[[0,0,0]], trunk=LIGHTNING_TRUNK_SEGMENTS;
    for (let i=1;i<=trunk;i++) {
      const t=i/trunk, bow=Math.sin(t*Math.PI), along=t*(cloud?420:104)+(random()-.5)*65*bow;
      const cross=(random()-.5)*66*bow, fall=cloud?-.08*strike.y:-strike.y+2;
      const point=[along*dx+cross*dz, fall*t+(random()-.5)*23*bow, along*dz-cross*dx];
      append(path[i-1],point,cloud?.39:1);
      path.push(point);
    }
    for (let branch=0;branch<2;branch++) {
      const root=path[6+5*branch], sign=branch?1:-1;
      let last=root;
      for (let i=1;i<=LIGHTNING_BRANCH_SEGMENTS;i++) {
        const t=i/LIGHTNING_BRANCH_SEGMENTS, drift=t*(108+80*random())*sign;
        const fall=(cloud?.14:.25)*strike.y;
        const next=[root[0]+drift*dz+t*42*dx,root[1]-fall*t+(random()-.5)*18*t,root[2]-drift*dx+t*42*dz];
        append(last,next,(cloud?.14:.45)*(1-.75*t));
        last=next;
      }
    }
    this.segmentCount=count;
  },
  listener() {
    return {x:Waves.originX+Cam.pos[0], y:Cam.pos[1], z:Waves.originZ+Cam.pos[2]};
  },
  playThunder(strike, wait) {
    const direction=()=>{
      const eye=this.listener();
      return Snd.directionPan(Globe.dx(strike.x-eye.x),strike.z-eye.z);
    };
    Snd.thunder(strike.delay,strike.level,direction,wait,strike.kind,strike.strokes);
  },
  resumeThunder() {
    const strike=this.pending;
    if (!strike || Snd.ctx?.state!=='running') return;
    this.pending=null;
    const remaining=(strike.due-performance.now())/1000;
    if (remaining>=0) this.playThunder(strike,remaining);
  },
  discharge(charge, offset, frameTime, inView=false) {
    const kind=inView?'crack':this.nextKind(), strokes=lightningStrokes(kind);
    let range,bearing;
    if (inView) {
      // Put a distant single channel in the open sky beside the rig, accounting
      // for the harbour camera's asymmetric lens in both orientations.
      const aspect=RT.w/RT.h, screenX=aspect<.9 ? .47 : -.06;
      range=clamp((Sky.cloudBase+55)/.30,1000,2000);
      bearing=Math.atan2(Cam.dir[0],Cam.dir[2])-
        Math.atan((screenX+Cam.proj[8])*Math.tan(Cam.fov*.5)*aspect);
    } else {
      range=275+voyageRandom()*1450;
      bearing=Waves.windAng+(voyageRandom()-.5)*TAU;
    }
    const strike={
      x:Weather.absX()+Math.sin(bearing)*range, y:Math.max(160,Sky.cloudBase)+(kind==='roll'?180:40)+130*voyageRandom(),
      z:Weather.absZ()+Math.cos(bearing)*range, seed:Math.floor(voyageRandom()*0xffffffff),
      kind, strokes, age:-offset, decay:inView?.16:kind==='roll'?.145:.059,
      strength:inView?.68:.9*(.4+.6*charge), level:.63+.37*charge
    };
    this.generateChannel(strike);
    this.strike=strike;
    if (inView) return strike;
    strike.delay=thunderDelay(strike,this.listener());
    const wait=Math.max(0,strike.delay-(frameTime-offset));
    strike.due=performance.now()+1000*wait;
    if (Snd.ctx?.state==='running') this.playThunder(strike,wait);
    else this.pending=strike;
    return strike;
  },
  prepareLight() {
    const strike=this.strike;
    if (!strike || this.flash<=.001) { this.light[3]=0; return; }
    this.light[0]=Globe.dx(strike.x-Waves.originX);
    this.light[1]=strike.y;
    this.light[2]=strike.z-Waves.originZ;
    this.light[3]=this.flash;
  },
  update(dt, W, wallDt=dt, departure=false) {
    this.flash=0;
    const charge=W.lightning;
    let until=Infinity;
    if (departure) {
      if (this.motion.matches) { this.strike=null; return; }
      if (OVR[Weather.ovr]?.f.electric) {
        until=Math.max(0,this.departureTimer);
        this.departureTimer-=Math.min(wallDt,2);
      }
    } else {
      if (charge>0) until=Math.max(0,this.timer/charge);
      this.timer-=dt*charge;
    }
    let strike=this.strike;
    // The audio clock keeps running through a visible render stall. Let an
    // existing flash expire there without triggering unseen new strikes.
    if (strike) strike.age+=Math.max(0,wallDt-dt);
    if (until<=dt) {
      if (departure) this.departureTimer=6.2;
      else this.timer=5+voyageRandom()*14;
      strike=this.discharge(charge,until,dt,departure);
    }
    if (!strike) return;
    const begin=strike.age, end=begin+dt;
    this.flash=strike.strength*lightningExposure(strike.strokes,strike.decay,begin,end);
    strike.age=end;
    // The final partly exposed frame still needs the position and geometry.
    if (this.flash===0 && end>strike.strokes[strike.strokes.length-1][0]+5*strike.decay) this.strike=null;
  }
};

export { Storm, Trail, lightningStrokes };
