import { TAU, clamp } from '../core/math.js';
import { Globe } from './geography.js';

// The stub of a breakwater under the Storm Strait tower. It curls round one berth on the side the seas come from.
// Metres of the world. Bearings turn from +z towards +x.
const x=-263025, z=61640, radius=24, from=60, to=165, crest=4.2, reach=3.4, turn=TAU/360;
const at=bearing=>[radius*Math.sin(bearing*turn),radius*Math.cos(bearing*turn)];
const line=Array.from({length:16},(_,i)=>at(from+(to-from)*i/15));

export const oldMole={
  x,z,radius,from,to,crest,
  // What a hull runs into: boxes along the line, in the terms of harbourContact.
  work:{x:0,z:0,halfWidth:radius+reach,halfLength:radius+reach,gangway:0,
    fenders:line.map(([x,z])=>({x,z,width:reach*.8,length:reach*.8}))},
  // Behind it the wind loses its bite too.
  shelters:point=>Math.hypot(Globe.dx(point.x-x),point.z-z)<14,
  // How steeply its crest stands over the horizon from a point, looking along (dx, dz). Nothing past 245 m counts.
  skyline(point,dx,dz) {
    const px=Globe.dx(point.x-x), pz=point.z-z;
    if (Math.hypot(px,pz)>245+radius) return 0;
    let nearest=Infinity;
    for (let i=1;i<line.length;i++) {
      const [ax,az]=line[i-1], ex=line[i][0]-ax, ez=line[i][1]-az, turned=dz*ex-dx*ez;
      if (Math.abs(turned)<1e-9) continue;
      const along=((az-pz)*ex-(ax-px)*ez)/turned, share=(dx*(az-pz)-dz*(ax-px))/turned;
      if (along>0 && share>=0 && share<=1) nearest=Math.min(nearest,along);
    }
    return nearest>245 ? 0 : (crest-1)/clamp(nearest,20,245);
  }
};
