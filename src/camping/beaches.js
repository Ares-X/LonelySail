import { clamp, smooth } from '../core/math.js';
import { Globe, chartedWorldLand, pineIsland, pineLandingWater } from '../world/geography.js';
import { islHeightJ } from '../world/coastlines.js';
import { highestTide } from '../world/tide.js';
import { palmTrunks } from '../world/palm-grove.js';
import { campRoof } from '../world/camp-canopy-layout.js';

// A stretch of shore flat and sheltered enough to spend a night on. u runs along the beach and v inland, in chart
// metres from the middle of the level ground. Every depth, slope and lee was sounded before it was written here.
class Beach {
  constructor({id,name,island,water:[x,z],inland,distance,...ground}) {
    const length=Math.hypot(...inland), [vx,vz]=inland.map(n=>n/length);
    Object.assign(this,ground,{id,name,island,axes:[vz,-vx,vx,vz],landingWater:{x,z},fire:{x:x+vx*distance,z:z+vz*distance}});
  }
  world(u,v) { const [ux,uz,vx,vz]=this.axes; return {x:this.fire.x+ux*u+vx*v,z:this.fire.z+uz*u+vz*v}; }
  local(x,z) {
    const [ux,uz,vx,vz]=this.axes, dx=Globe.dx(x-this.fire.x), dz=z-this.fire.z;
    return {u:dx*ux+dz*uz,v:dx*vx+dz*vz};
  }
  ground(u,v) {
    const p=this.world(u,v);
    return islHeightJ(this.island,Globe.dx(p.x-this.island.x),p.z-this.island.z);
  }
  get landing() { return this.world(...this.ashore); }
  get firstLook() { return this.world(1.3,-.7); }
  // What stands on it, once the island's own wood has been planted.
  get trees() { return this.standing ??= this.wood(); }
  // Metres between a plant or a boulder on this island and the open ground of the beach.
  clearance(x,z) {
    const {u,v}=this.local(this.island.x+x,this.island.z+z), {uMin,uMax,vMin,vMax}=this.walk;
    return Math.hypot(Math.max(uMin-u,0,u-uMax),Math.max(vMin-v,0,v-vMax));
  }
  // Can the canvas stand with its fire at u, v? The answer names what is in the way.
  refuses(u,v) {
    const heights=[[0,0],[0,-1.1],[campRoof.uMin,campRoof.vMin],[campRoof.uMax,campRoof.vMin],
      [campRoof.uMin,campRoof.vMax],[campRoof.uMax,campRoof.vMax]].map(([du,dv])=>this.ground(u+du,v+dv));
    const low=Math.min(...heights);
    if (low<this.dry) return 'campWet';
    if (Math.max(...heights)-low>1.7) return 'campSteep';
    const near=(t,du,dv)=>Math.hypot(t.u-u-du,t.v-v-dv);
    const taken=this.trees.some(t=>near(t,0,0)<1.2 ||
      near(t,clamp(t.u-u,campRoof.uMin,campRoof.uMax),clamp(t.v-v,campRoof.vMin,campRoof.vMax))<.45);
    return taken ? 'campTrees' : '';
  }
}

// The same metres with their middle at a fire: the camp's own, or the ring of stones the last one left.
export class CampSite {
  constructor(beach,{u,v}={u:0,v:0}) {
    this.beach=beach; this.u=u; this.v=v; this.id=beach.id; this.axes=beach.axes; this.landingWater=beach.landingWater;
    this.fire=beach.world(u,v);
    this.trees=beach.trees.map(t=>({...t,...this.from(t)}));
  }
  from({u,v}) { return {u:u-this.u,v:v-this.v}; }
  world(u,v) { return this.beach.world(u+this.u,v+this.v); }
  local(x,z) { return this.from(this.beach.local(x,z)); }
  ground(u,v) { return this.beach.ground(u+this.u,v+this.v); }
  sand(u,v) { return this.beach.sand(u+this.u,v+this.v); }
  get landing() { return this.beach.landing; }
  get firstLook() { return this.beach.firstLook; }
}

const island=id=>chartedWorldLand.find(land=>land.id==='charted-'+id);
// Bare sand or shingle as far as the grass.
function shingle(u,v) { return 1-smooth(1.7,2.6,this.ground(u,v)); }
// The trunks of a grove within reach of its beach, as they were planted (coastlines.js).
function planted() {
  const {x,z,trunks}=this.island;
  return trunks.map(t=>({...this.local(x+t.x,z+t.z),h:t.h})).filter(({u,v})=>Math.abs(u)<32 && Math.abs(v)<24);
}
const open={walk:{uMin:-22,uMax:22,vMin:-15,vMax:9},strand:{count:7,from:-17,to:17,top:-1,bottom:-11,level:highestTide+.03},dry:highestTide+.4,sand:shingle,wood:()=>[]};

export const campBeaches=[
  new Beach({id:'windcut-pines', name:'pine', island:pineIsland,
    water:[pineLandingWater.x,pineLandingWater.z], inland:[Globe.dx(pineIsland.x-pineLandingWater.x),pineIsland.z-pineLandingWater.z], distance:64,
    ashore:[2.4,-7], dry:highestTide+.4,
    walk:{uMin:-13,uMax:13,vMin:-11,vMax:11.5},
    // Where the tide leaves timber, and the feet of the trees that drop their dead wood.
    strand:{count:5,from:-9,to:12.5,top:-3,bottom:-11,level:.98},
    wood:()=>pineIsland.scenery.edge,
    sand(u,v) {
      // Follow the worn landing path and the strip of bare ground around the
      // fire ring used by the shore material. Step off them into pine litter.
      const x=u-2.4,z=v+7, along=clamp((-2.65*x+7.2*z)/(2.65**2+7.2**2),0,1);
      const track=Math.hypot(x+2.65*along,z-7.2*along);
      const bare=1-smooth(.36,1,Math.min(track,Math.abs(Math.hypot(u,v)-1)));
      return Math.max(bare,1-smooth(-6.6,-3.1,v));
    }}),
  new Beach({...open, id:'palm-cay', name:'palm', island:island('stray-6'), wood:()=>palmTrunks, water:[-279456.2,48219.0], inland:[.93,.37], distance:64, ashore:[1.5,-3.8]}),
  new Beach({...open, id:'basalt-strand', name:'basalt', island:island('basalt-chain-0'), water:[-267085.0,60013.8], inland:[.85,.52], distance:64, ashore:[1.5,-3.4]}),
  new Beach({...open, id:'mangrove-bay', name:'mangrove', island:island('verdant-grove-4'), wood:planted, water:[-294787.7,53877.4], inland:[-.99,.16], distance:63, ashore:[1.5,-7]}),
  new Beach({...open, id:'ice-foot', name:'ice', island:island('north-ice-7'), water:[-281154.1,73904.8], inland:[.41,.91], distance:61.5, ashore:[1.5,-4]})
];
// Nothing takes root or comes to rest on the open ground of a beach (coastlines.js). The pine clearing was planted round.
for (const beach of campBeaches.slice(1)) beach.island.campBeach=beach;
