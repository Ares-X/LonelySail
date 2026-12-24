import { clamp, smooth } from '../core/math.js';
import { Globe, pineIsland, pineLandingWater } from '../world/geography.js';
import { islHeightJ } from '../world/coastlines.js';

// Chart metres. Positive v runs from the landing beach towards the pine woods.
const PineCampSite = (() => {
  const landingWater=pineLandingWater;
  const dx=Globe.dx(pineIsland.x-landingWater.x), dz=pineIsland.z-landingWater.z;
  const length=Math.hypot(dx,dz), vx=dx/length, vz=dz/length;
  const fire={x:landingWater.x+vx*64,z:landingWater.z+vz*64};
  function world(u,v) { return {x:fire.x+vz*u+vx*v,z:fire.z-vx*u+vz*v}; }
  return {
    id:'windcut-pines', axes:[vz,-vx,vx,vz], landingWater, fire, camp:fire, landing:world(2.4,-7), firstLook:world(1.3,-.7), world,
    local(x,z) {
      const dx=Globe.dx(x-fire.x), dz=z-fire.z;
      return {u:dx*vz-dz*vx,v:dx*vx+dz*vz};
    },
    get pines() { return pineIsland.scenery.edge; },
    walk:{uMin:-13,uMax:13,vMin:-11,vMax:11.5},
    // Where the tide leaves timber, and the feet of the trees that drop their dead wood.
    strand:{count:5,from:-9,to:12.5,top:-3,bottom:-11,level:.98},
    get windfalls() { return this.pines.filter(({u,v})=>Math.abs(u)<11 && v<10.5).map(({u,v})=>[u,v]); },
    sand(u,v) {
      // Follow the worn landing path and the strip of bare ground around the
      // fire ring used by the shore material. Step off them into pine litter.
      const x=u-2.4,z=v+7, along=clamp((-2.65*x+7.2*z)/(2.65**2+7.2**2),0,1);
      const track=Math.hypot(x+2.65*along,z-7.2*along);
      const bare=1-smooth(.36,1,Math.min(track,Math.abs(Math.hypot(u,v)-1)));
      return Math.max(bare,1-smooth(-6.6,-3.1,v));
    },
    ground(u,v) {
      const p=world(u,v);
      return islHeightJ(pineIsland,Globe.dx(p.x-pineIsland.x),p.z-pineIsland.z);
    }
  };
})();

export { PineCampSite };
