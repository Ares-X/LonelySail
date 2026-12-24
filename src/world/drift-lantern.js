import sceneLabels from '../core/scene-identifiers.js';
import { Boat } from '../vessels/boat-state.js';
import { readLocal, writeLocal } from '../storage/keys.js';
import { byId } from '../ui/dom.js';
import { DEPARTURE, Globe } from './geography.js';
import { inView, M4, TAU, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { Waves } from './waves.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { addDriftLanternCage } from '../vessels/parts/drift-lantern-cage.js';
import { addDriftLanternFooting, addDriftLanternPontoons } from '../vessels/parts/drift-lantern-timbers.js';
import { ihash } from '../core/noise.js';
import { Islands } from './coastlines.js';
import { currentAt } from './currents.js';
import { VoyageEncounters } from './voyage-encounters.js';
import { worldPropCollectors } from '../render/harbour-scene.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { unlitSecondLamp } from '../render/harbour-pass.js';
import { seaReflectionView } from '../render/frame.js';

/* An unmoored lamp shares the weather, wave surface and voyage clock. */
const DriftLantern = {
  id:'unmoored-lantern',
  name:sceneLabels['unmoored-lantern'],
  setting:'lone-sail.drift-lantern',
  mode:'standard',
  motion:matchMedia('(prefers-reduced-motion: reduce)'),
  mesh:null,

  init() {
    worldPropCollectors.add((pass,objects,lights)=>this.collect(pass,objects,lights));
    const select=byId('drift-lantern-mode');
    const saved=readLocal(this.setting);
    if (saved==='off' || saved==='quiet') this.mode=saved;
    select.value=this.mode;
    select.addEventListener('change',()=>{
      this.mode=select.value;
      writeLocal(this.setting,this.mode);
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
    const set=currentAt(Waves.originX+Boat.x,Waves.originZ+Boat.z);
    const vx=set[0]+drift*Math.sin(Waves.windAng)+.06*(random()-.5);
    const vz=set[1]+drift*Math.cos(Waves.windAng)+.06*(random()-.5);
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
    addDriftLanternPontoons(b,dark,wood);
    for (const z of [-.96,-.54,-.13,.31,.76,1.03]) {
      b.box(-.86,.18,z-.13,.86,.27,z+.13,wood,0);
    }
    b.cyl([-.81,.29,.81],[-.54,.27,.53],.036,.032,6,[.27,.22,.151],2);
    b.cyl([-.54,.27,.53],[-.23,.27,.59],.032,.024,6,[.27,.22,.151],2);
    addDriftLanternFooting(b,dark);
    b.cyl([.12,.33,-.12],[.12,.94,-.12],.079,.079,8,iron,0);
    b.cyl([.12,.91,-.12],[.12,.98,-.12],.24,.21,10,iron,0,true);
    b.cyl([.12,.98,-.12],[.12,1.23,-.12],.165,.131,10,[.45,.52,.32],3,true);
    b.cyl([.12,1.22,-.12],[.12,1.36,-.12],.21,.086,10,iron,0,true);
    addDriftLanternCage(b,iron);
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
