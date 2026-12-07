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
    id:'windcut-pines', landingWater, fire, camp:fire, landing:world(2.4,-7), world,
    local(x,z) {
      const dx=Globe.dx(x-fire.x), dz=z-fire.z;
      return {u:dx*vz-dz*vx,v:dx*vx+dz*vz};
    },
    ground(u,v) {
      const p=world(u,v);
      return islHeightJ(pineIsland,Globe.dx(p.x-pineIsland.x),p.z-pineIsland.z);
    }
  };
})();

export { PineCampSite };
