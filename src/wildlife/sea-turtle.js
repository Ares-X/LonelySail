import { Boat } from '../vessels/boat-state.js';
import { Globe, southCoralTurtleHabitat, turtleHabitat } from '../world/geography.js';
import { storageScale } from '../render/context.js';
import { inView, lerp, smooth, bearingDeg, compassPoint } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Fish } from './flying-fish.js';
import { Storm } from '../world/trail-and-storm.js';
import { S } from '../voyage/state.js';
import { harbourRenderer } from '../render/coordinator.js';

// The two surveyed reef channels are far apart. Keep just the local animal and model.
const withinHabitat=(site,x,z)=>Math.hypot(Globe.dx(x-site.x),z-site.z)<=180;
const SeaTurtle={
  animal:null,habitat:null,
  update(W) {
    const ax=Weather.absX(), az=Weather.absZ();
    const site=withinHabitat(turtleHabitat,ax,az) ? turtleHabitat
      : withinHabitat(southCoralTurtleHabitat,ax,az) ? southCoralTurtleHabitat : null;
    if (site!==this.habitat) {
      // A recovered voyage can change sites before the same animation frame draws.
      if(this.habitat) harbourRenderer?.turtle?.release();
      this.habitat=site;
      this.animal=null;
    }
    if (!site) return;

    const time=S.simT, angle=.86+time*.045;
    const x=Globe.dx(site.x-Waves.originX)+14*Math.cos(angle);
    const z=site.z-Waves.originZ+9*Math.sin(angle);
    const sea=Waves.height(x,z), boatRange=Math.hypot(x-Boat.x,z-Boat.z);
    const phase=time%42;
    const surface=smooth(.45,1.85,phase)*(1-smooth(4.9,7.3,phase))
      *(1-smooth(.45,.82,W.storm))*(1-.85*(1-smooth(4,8,boatRange)));
    const height=lerp(-.78-.18*Math.sin(angle*3),.065+.012*Math.sin(time*1.8),surface);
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
    this.animal={p,sea,slopeX,slopeZ,surface,height,yaw,pitch,roll,time,boatRange};
  },
  frame({vp,omit}) {
    const a=this.animal;
    if (!a) return null;
    const [x,y,z]=a.p;
    const visible=omit!==SeaTurtle && a.height>-.35 && inView(vp,x,z,.8,.34,y);
    return {...a,visible,sky:Sky,weather:Weather.cur,flash:Storm.flash,storageScale:storageScale[0]};
  },
  sighting() {
    const a=this.animal;
    if (!a || a.surface<.62 || harbourRenderer?.turtle?.assetState!=='ready') return null;
    return [a.p[0]+.17*Math.sin(a.yaw),a.p[1]+.10,a.p[2]+.17*Math.cos(a.yaw)];
  },
  cameraClue() {
    const a=this.animal;
    if (!a || a.boatRange>55 || harbourRenderer?.turtle?.assetState!=='ready') return '';
    const bearing=compassPoint(bearingDeg(Math.atan2(Boat.x-a.p[0],a.p[2]-Boat.z)));
    return a.surface>.62 ? bearing+'面的浅水里有海龟换气。' :
      '留意'+bearing+'面的礁边，绿海龟会浮出水面换气。';
  }
};

export { SeaTurtle };
