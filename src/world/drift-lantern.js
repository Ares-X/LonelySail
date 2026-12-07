import { driftLanternId, driftLanternName } from './drift-lantern-identity.js';
import { byId } from '../ui/dom.js';
import { DEPARTURE, Globe } from './geography.js';
import { M4, TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from './waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { ihash } from './weather.js';
import { Islands } from './coastlines.js';
import { Boat } from '../vessels/sailing.js';
import { VoyageEncounters } from './voyage-encounters.js';
import { worldPropCollectors } from '../render/harbour-scene.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/simulation.js';
import { unlitSecondLamp } from '../render/harbour-pass.js';
import { inView } from '../render/passes/surface-objects.js';
import { seaReflectionView } from '../render/frame.js';

/* An unmoored lamp shares the weather, wave surface and voyage clock. */
const DriftLantern = {
  id:driftLanternId,
  name:driftLanternName,
  setting:'lone-sail.drift-lantern',
  mode:'standard',
  motion:matchMedia('(prefers-reduced-motion: reduce)'),
  mesh:null,

  init() {
    worldPropCollectors.add((pass,objects,lights)=>this.collect(pass,objects,lights));
    const select=byId('drift-lantern-mode');
    try {
      const saved=localStorage.getItem(this.setting);
      if (saved==='off' || saved==='quiet') this.mode=saved;
    } catch {}
    select.value=this.mode;
    select.addEventListener('change',()=>{
      this.mode=select.value;
      try { localStorage.setItem(this.setting,this.mode); } catch {}
      if (this.mode==='off' && VoyageEncounters.active?.id===this.id) VoyageEncounters.end();
    });
  },
  quiet() { return this.mode==='quiet' || this.motion.matches; },
  start(W,cellX,cellZ,seed) {
    if (this.mode==='off' || W.fogA<.40 || W.rain>.45 || W.storm>.52 || !Cam.vp) return null;
    const chance=(this.quiet() ? .043 : .095)*lerp(.42,1,smooth(.40,.82,W.fogA));
    if (ihash(cellX,cellZ,seed+387)>=chance) return null;
    const random=mulberry32(Math.floor(ihash(cellZ,cellX,seed+719)*4294967296));
    const fore=90+random()*46, cross=165+random()*39, sign=random()<.5?-1:1;
    const [fx,fz]=Boat.fwd();
    const drift=.12+.07*clamp(W.wind,0,4);
    const vx=drift*Math.sin(Waves.windAng)+.06*(random()-.5);
    const vz=drift*Math.cos(Waves.windAng)+.06*(random()-.5);
    for (const side of [sign,-sign]) {
      const x=Boat.x+fx*fore+fz*cross*side, z=Boat.z+fz*fore-fx*cross*side;
      if (this.inView(x,z,5)) continue;
      if ([0,60,120,180].some(age=>Islands.heightAt(x+vx*age,z+vz*age)>-14)) continue;
      return {id:this.id,x:Globe.xNear(Waves.originX+x,DEPARTURE.x),z:Waves.originZ+z,
        vx,vz,yaw:random()*TAU,startedAt:S.simT,expiresAt:S.simT+180,cued:false};
    }
    return null;
  },
  position(event) {
    const age=S.simT-event.startedAt;
    return [Globe.dx(event.x-Waves.originX+age*event.vx),event.z-Waves.originZ+age*event.vz];
  },
  inView(x,z,radius) {
    if (inView(Cam.vp,x,z,radius,8)) return true;
    return inView(seaReflectionView(Cam.vp),x,z,radius,8);
  },
  leaves(event) {
    const [x,z]=this.position(event);
    const range=Math.hypot(x-Boat.x,z-Boat.z);
    if (range>480) return true;
    const second=Math.floor(S.simT);
    // A sailor who follows closely can take time to observe the lamp.
    if (range<85 || (range<380 && S.simT<event.expiresAt) || event.checkedAt===second) return false;
    event.checkedAt=second;
    return !this.inView(x,z,4);
  },
  pose(event,x,z) {
    if (event.pose?.time===S.simT && event.pose.x===x && event.pose.z===z) return event.pose;
    const y=Waves.height(x,z), span=1.12;
    const slopeX=(Waves.height(x+span,z)-Waves.height(x-span,z))/(2*span);
    const slopeZ=(Waves.height(x,z+span)-Waves.height(x,z-span))/(2*span);
    const c=Math.cos(event.yaw),s=Math.sin(event.yaw), tilt=this.quiet() ? .34 : .78;
    const model=M4.trs([x,y,z],event.yaw,-tilt*Math.atan(slopeX*s+slopeZ*c),tilt*Math.atan(slopeX*c-slopeZ*s));
    return event.pose={time:S.simT,x,z,model,light:M4.xform(model,[.12,1.10,-.12])};
  },
  build() {
    const b=new MeshBuilder(), dark=[.085,.063,.043], wood=[.23,.16,.097], iron=[.13,.153,.127];
    // Broken mooring rope, slatted float and a single caged navigation lamp.
    for (const side of [-1,1]) {
      const x=side*.59;
      b.box(x-.24,-.22,-1.23,x+.24,.16,1.26,dark,0);
      b.box(x-.29,.09,-1.15,x+.29,.22,1.12,wood,0);
    }
    for (const z of [-.96,-.54,-.13,.31,.76,1.03]) {
      b.box(-.86,.18,z-.13,.86,.27,z+.13,wood,0);
    }
    b.cyl([-.81,.29,.81],[-.54,.27,.53],.036,.032,6,[.27,.22,.151],2);
    b.cyl([-.54,.27,.53],[-.23,.27,.59],.032,.024,6,[.27,.22,.151],2);
    b.box(-.15,.23,-.35,.36,.35,.11,dark,0);
    b.cyl([.12,.33,-.12],[.12,.94,-.12],.079,.079,8,iron,0);
    b.cyl([.12,.91,-.12],[.12,.98,-.12],.24,.21,10,iron,0,true);
    b.cyl([.12,.98,-.12],[.12,1.23,-.12],.165,.131,10,[.45,.52,.32],3,true);
    b.cyl([.12,1.22,-.12],[.12,1.36,-.12],.21,.086,10,iron,0,true);
    for (const [x,z] of [[-.19,0],[.19,0],[0,-.19],[0,.19]]) {
      b.cyl([.12+x,.95,-.12+z],[.12+.76*x,1.26,-.12+.76*z],.024,.022,6,iron,0);
    }
    return b.build();
  },
  collect({vp,mirrored,omit},objects,lights) {
    const event=VoyageEncounters.active;
    if (event?.id!==this.id || event===omit) return null;
    const [x,z]=this.position(event);
    if (!inView(vp,x,z,3,6)) return null;
    this.mesh ??= this.build();
    const {model,light}=this.pose(event,x,z), colour=[.73,.81,.43];
    const range=Math.hypot(x-Boat.x,z-Boat.z);
    const reach=1-smooth(335,440,range);
    const intensity=(this.quiet() ? .48 : .82)*lerp(.35,1,smooth(0,3,S.simT-event.startedAt))*reach;
    objects.push({key:this.id,name:this.name,mesh:this.mesh,model,
      light:{colour,lamp:light,intensity,secondLamp:unlitSecondLamp}});
    if (!mirrored) lights.push({p:light,colour,intensity,vessel:true});
  },
  sighting(event) {
    const [x,z]=this.position(event);
    if (Math.hypot(x-Boat.x,z-Boat.z)>94) return null;
    return this.pose(event,x,z).light;
  }
};

export { DriftLantern };
