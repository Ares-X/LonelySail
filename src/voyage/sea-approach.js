import { Boat } from '../vessels/boat-state.js';
import { Islands } from '../world/coastlines.js';
import { Cam } from './camera.js';

// The follow camera looks across the bow. A bearing relative to the keel
// alone can be well outside the picture. Keep clear of the central sail.
export function waterAhead(random, fore, depth, safe=()=>true) {
  const direction=Boat.fwd(), [fx,fz]=direction, m=Cam.vp;
  const hand=random()<.5?-1:1, spread=.52+.16*random();
  let best=null, score=Infinity;
  for (const ratio of [spread,-spread,.34,-.34,.16,-.16,0]) {
    const side=hand*ratio*fore;
    const x=Boat.x+fx*fore+fz*side, z=Boat.z+fz*fore-fx*side;
    const w=m[3]*x+m[11]*z+m[15];
    if(w<1)continue;
    const u=(m[0]*x+m[8]*z+m[12])/w, v=(m[1]*x+m[9]*z+m[13])/w;
    const cost=Math.abs(Math.abs(u)-.4);
    if(Math.abs(u)>.78 || Math.abs(v)>.78 || cost>=score)continue;
    if(Islands.heightAt(x,z)>=depth || !safe(x,z,direction,side))continue;
    best=[x,z,side]; score=cost;
  }
  return best;
}
