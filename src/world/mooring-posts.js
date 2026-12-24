import { TAU } from '../core/math.js';
import { Globe } from './geography.js';

const seizing=22;   // From here two hands can get a line onto the post ahead.
const standoff=3.5; // A boat lies this far to seaward of the line through the posts.

// Two posts driven into the bed off a landing, and the berth between them. Metres of the world; bearings turn from +z
// towards +x, with the shore a quarter turn further on.
export class MooringPosts {
  constructor({x,z,bearing,gap}) {
    const a=bearing*TAU/360, along=[Math.sin(a),Math.cos(a)];
    this.along=along; this.seaward=[-along[1],along[0]]; this.gap=gap;
    this.ends=[-1,1].map(side=>({x:x+side*along[0]*gap/2,z:z+side*along[1]*gap/2}));
    this.x=x+standoff*this.seaward[0]; this.z=z+standoff*this.seaward[1];
    // In the terms of harbourContact.
    this.pier={x,z,work:{x:0,z:0,halfWidth:gap/2+1,halfLength:gap/2+1,gangway:0,
      fenders:this.ends.map(end=>({x:end.x-x,z:end.z-z,width:.3,length:.3}))}};
  }
  range(x,z) { return Math.hypot(Globe.dx(x-this.x),z-this.z); }
  within(x,z) { return this.range(x,z)<=seizing; }
  // Which post the bow line goes to, and how long each line is once the boat is hauled in.
  lines(heading,bow) {
    const [ax,az]=this.along, head=Math.sin(heading)*ax+Math.cos(heading)*az>=0 ? 1 : 0;
    const length=Math.hypot(this.gap/2-bow,standoff)+.35;
    return [{end:this.ends[head],bow,length},{end:this.ends[1-head],bow:-bow,length}];
  }
}
