import { campBenchSeat, campCanopyPosts } from '../world/camp-canopy-layout.js';
import { CampLife, CampShore } from '../voyage/aboard.js';
import { setU } from './gpu.js';

// What stands between a camp's fire and the ground and things it lights (fire-shade.wgsl).
const BEARINGS=32, rim=new Float32Array(BEARINGS*2), screens=new Float32Array(6*4);
const hearth=[0,0,0,0], everywhere=[1,0,0,1], bare=new Float32Array(BEARINGS*2), open=new Float32Array(6*4);
// The fire's own point is a hand above its ground.
const LIFT=.11;

// How high the ring stands on each bearing and how far out its crest is, from the stones themselves.
// They hang in a group laid out in metres from the hearth.
function measureRim(object) {
  rim.fill(0);
  if(!object)return;
  object.updateMatrixWorld(true);
  const toSite=object.parent.matrixWorld.clone().invert(), points=[];
  object.traverse(node=>{
    if(!node.isMesh)return;
    const at=node.geometry.getAttribute('position'), {elements:e}=toSite.clone().multiply(node.matrixWorld);
    for(let i=0;i<at.count;i++) {
      const x=at.getX(i), y=at.getY(i), z=at.getZ(i), u=e[0]*x+e[4]*y+e[8]*z+e[12], v=e[2]*x+e[6]*y+e[10]*z+e[14], far=Math.hypot(u,v);
      if(far>.45)points.push([Math.round((Math.atan2(v,u)/(2*Math.PI)+1)*BEARINGS)%BEARINGS,e[1]*x+e[5]*y+e[9]*z+e[13],far]);
    }
  });
  for(const [k,height] of points)rim[k*2]=Math.max(rim[k*2],height);
  const crest=new Float32Array(BEARINGS);
  for(const [k,height,far] of points)if(height>.8*rim[k*2]) { crest[k]++;rim[k*2+1]+=far; }
  crest.forEach((n,k)=>{if(n)rim[k*2+1]/=n;});
}

// The poles of the canvas and the two rounds under the bench.
function placeScreens(lift) {
  if(!CampLife.up) { screens.fill(0);return; }
  const {u,v}=campBenchSeat, {roof}=CampLife;
  [...campCanopyPosts(roof).map(post=>[post.u,post.v,post.radius,lift*roof.backHeight]),[u-.58,v,.19,.37*lift],[u+.61,v,.19,.37*lift]]
    .forEach((screen,i)=>screens.set(screen,i*4));
}

function bindFireShade(P) {
  const fire=CampShore.fire, camp=fire && !fire.hearth;
  if(camp) {
    const {firePoint:[x,y,z],light}=fire;
    // Coals alone light no more than the inside of the ring.
    hearth.splice(0,4,x,y-LIFT,z,Math.max(.16,1.15*light.height));
    placeScreens(fire.lift);
  } else hearth[3]=0;
  setU(P,'uHearth',hearth);setU(P,'uHearthAxes',camp ? fire.axes : everywhere);
  setU(P,'uRim',camp ? rim : bare);setU(P,'uScreens',camp ? screens : open);
}

export { bindFireShade, measureRim };
