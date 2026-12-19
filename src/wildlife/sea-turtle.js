import { Boat } from '../vessels/boat-state.js';
import { Globe, turtleHabitat } from '../world/geography.js';
import { placePoint } from '../world/layout.js';
import { storageScale } from '../render/context.js';
import { inView, lerp, smooth, bearingDeg, compassPoint } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Fish } from './flying-fish.js';
import { Storm } from '../world/trail-and-storm.js';
import { S } from '../voyage/state.js';
import { harbourRenderer } from '../render/coordinator.js';

const breatheEvery=42, riseStart=.45, riseEnd=1.85, visibleDepth=-.35;
const watchRange=55, verdantLongBreathAfter=7200;

// A resident turtle forages in the sheltered, charted reef channel.
const SeaTurtle={
  animal:null,
  update(W, site=turtleHabitat, late=false) {
    const dx=Globe.dx(Weather.absX()-site.x), dz=Weather.absZ()-site.z;
    if (Math.hypot(dx,dz)>180) { this.animal=null;return; }

    const time=S.simT, angle=.86+time*.045;
    const x=Globe.dx(site.x-Waves.originX)+14*Math.cos(angle);
    const z=site.z-Waves.originZ+9*Math.sin(angle);
    const sea=Waves.height(x,z), boatRange=Math.hypot(x-Boat.x,z-Boat.z);
    const phase=time%breatheEvery, breathCycle=Math.floor(time/breatheEvery);
    // Start a longer breath on a normal rise, not partway through a dive when the sailing clock passes the threshold.
    const longBreath=late && (this.animal?.breathCycle===breathCycle ? this.animal.longBreath : phase<=riseStart);
    const swell=1-smooth(.45,.82,W.storm), space=1-.85*(1-smooth(4,8,boatRange));
    const surface=smooth(riseStart,riseEnd,phase)*(1-smooth(longBreath?13:4.9,longBreath?15.4:7.3,phase))
      *swell*space;
    const diveHeight=-.78-.18*Math.sin(angle*3), breathHeight=.065+.012*Math.sin(time*1.8);
    const height=lerp(diveHeight,breathHeight,surface);
    const peakHeight=lerp(diveHeight,breathHeight,swell*space);
    const yaw=Math.atan2(-14*Math.sin(angle),9*Math.cos(angle));
    const slopeX=(Waves.height(x+.40,z)-Waves.height(x-.40,z))/.80;
    const slopeZ=(Waves.height(x,z+.40)-Waves.height(x,z-.40))/.80;
    const foreSlope=Math.sin(yaw)*slopeX+Math.cos(yaw)*slopeZ;
    const sideSlope=Math.cos(yaw)*slopeX-Math.sin(yaw)*slopeZ;
    const pitch=lerp(.09*Math.cos(angle*3),.17+Math.atan(foreSlope),surface);
    const roll=lerp(.14+.04*Math.sin(time*.95),Math.atan(sideSlope),surface);
    const p=[x,sea+height,z];
    if (this.animal && boatRange<64 && surface>.68 && this.animal.surface<=.68) {
      Fish.surfaceRing(x,z,Math.sin(yaw),Math.cos(yaw),false,2.4,1.02);
    }
    this.animal={p,sea,slopeX,slopeZ,surface,height,peakHeight,yaw,pitch,roll,time,boatRange,late,breathCycle,longBreath};
  },
  frame({vp,omit}) {
    const a=this.animal;
    if (!a) return null;
    const [x,y,z]=a.p;
    const visible=omit!==SeaTurtle && a.height>visibleDepth && inView(vp,x,z,.8,.34,y);
    return {...a,visible,sky:Sky,weather:Weather.cur,flash:Storm.flash,storageScale:storageScale[0]};
  },
  sighting() {
    const a=this.animal;
    if (!a || a.surface<.62 || harbourRenderer?.turtle?.assetState!=='ready') return null;
    return [a.p[0]+.17*Math.sin(a.yaw),a.p[1]+.10,a.p[2]+.17*Math.cos(a.yaw)];
  },
  passingObservation() {
    const a=this.animal;
    if (!a?.late || a.boatRange>watchRange || a.boatRange<8 || Boat.u<=0 ||
        a.peakHeight<=visibleDepth || harbourRenderer?.turtle?.assetState!=='ready') return false;
    const phase=a.time%breatheEvery;
    // Give the helm time to ease just before the rise, not throughout the dive.
    const aboutToRise=phase>=breatheEvery-riseStart;
    const showing=a.longBreath && (phase<=riseEnd || a.height>visibleDepth);
    if (!aboutToRise && !showing) return false;
    return (a.p[0]-Boat.x)*Math.sin(Boat.heading)+(a.p[2]-Boat.z)*Math.cos(Boat.heading)>=0;
  },
  cameraClue() {
    const a=this.animal;
    if (!a || a.boatRange>watchRange || harbourRenderer?.turtle?.assetState!=='ready') return '';
    const bearing=compassPoint(bearingDeg(Math.atan2(Boat.x-a.p[0],a.p[2]-Boat.z)));
    return a.surface>.62 ? bearing+'面的浅水里有海龟换气。' :
      '留意'+bearing+'面的礁边，绿海龟会浮出水面换气。';
  }
};

// Only playable voyages need to select a resident reef, not the sea-only observer.
let southHabitat, activeHabitat;
const withinHabitat=(site,x,z)=>Math.hypot(Globe.dx(x-site.x),z-site.z)<=180;
function updateResidentTurtle(W,sailingSeconds) {
  if(!southHabitat) {
    const coral=placePoint('south-coral');
    southHabitat={x:coral.x+45,z:coral.z+430};
  }
  const ax=Weather.absX(), az=Weather.absZ();
  const site=withinHabitat(turtleHabitat,ax,az) ? turtleHabitat
    : withinHabitat(southHabitat,ax,az) ? southHabitat : null;
  if (site!==activeHabitat) {
    // A recovered voyage can change sites before the same animation frame draws.
    if(activeHabitat) harbourRenderer?.turtle?.release();
    activeHabitat=site;
    SeaTurtle.animal=null;
  }
  if (site) SeaTurtle.update(W,site,site===turtleHabitat && sailingSeconds>=verdantLongBreathAfter);
}

export { SeaTurtle, updateResidentTurtle };
