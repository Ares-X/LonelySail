import { Globe } from './geography.js';
import { TAU, clamp, mulberry32 } from '../core/math.js';
import { LIGHTNING_BRANCH_SEGMENTS, LIGHTNING_SEGMENTS, LIGHTNING_TRUNK_SEGMENTS } from '../shaders/sky.js';
import { Waves } from './waves.js';
import { Sky } from './sky.js';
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

export { Storm, lightningStrokes };
