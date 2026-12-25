const canopyPostCache=new WeakMap();

/** The four authored support poles, in the same camp-local metres as the canopy. */
export function campCanopyPosts(roof) {
  const cached=canopyPostCache.get(roof);
  if (cached) return cached;
  const posts=[];
  for (const u of [roof.uMin,roof.uMax]) for (const v of [roof.vMin,roof.vMax]) {
    const front=v===roof.vMin, side=u===roof.uMin?-1:1;
    posts.push(Object.freeze({u,v,footU:u-.10*side,footV:v+.12,front,side,radius:front?.042:.034,tipRadius:.029}));
  }
  Object.freeze(posts);
  if (Object.isFrozen(roof)) canopyPostCache.set(roof,posts);
  return posts;
}

// A sail that has done its years, cut down to a fly. Its low back is to the weather, its open side to the fire and the sea.
export const campRoof=Object.freeze({uMin:-3.6,uMax:.3,vMin:1.85,vMax:4.65,frontHeight:2.05,backHeight:1.22});

// Where no canvas stands: a sheet out of everybody's reach.
export const openSky=Object.freeze({uMin:900,uMax:901,vMin:900,vMax:901,frontHeight:0,backHeight:0});

const benchU=-.85, benchV=2.25;
export const campBenchSeat=Object.freeze({
  u:benchU,v:benchV,
  boards:Object.freeze([[-.10,.106],[.085,.117]].map(([offset,radius])=>{
    const v=benchV+offset;
    return Object.freeze({u:benchU-.85,v,endU:benchU+.85,endV:v+.016,
      y:.43-radius,radius,tipRadius:radius*.93});
  }))
});
// The bedroll lies clear of the bench, its foot towards the fire. The wood is stacked at the dry end of the seat.
export const campBed=Object.freeze({u:-2.85,v:3.45,length:1.85,width:.74});
export const campStack=Object.freeze({u:-.35,v:2.95});
// The wood on the fire, each piece laid across the last: its two ends in plan, how high it lies, how thick it is. The flames rise from these.
export const campBillets=Object.freeze(Array.from({length:5},(_,i)=>{
  const angle=.43+i*1.94, reach=.30+.03*(i%3), u=reach*Math.cos(angle), v=reach*Math.sin(angle);
  return Object.freeze({u:-u,v:-v,endU:u+.04,endV:v,y:.075+i*.034,radius:.044+.007*Math.sin(i*2.3)});
}));
export const campCreel=Object.freeze({u:.12,v:2.42});

// Same bias-cut canvas for the eye and the visible mesh. Sample the four
// anchors once, then evaluate the sag and creases in normalised coordinates.
export function campCanvasHeight(roof,ground) {
  const leftFront=ground(roof.uMin,roof.vMin),rightFront=ground(roof.uMax,roof.vMin);
  const leftBack=ground(roof.uMin,roof.vMax),rightBack=ground(roof.uMax,roof.vMax);
  return (u,v)=>{
    const front=(1-u)*leftFront+u*rightFront+roof.frontHeight;
    const back=(1-u)*leftBack+u*rightBack+roof.backHeight;
    const span=Math.sin(Math.PI*u), belly=span*(.115+.19*Math.sin(Math.PI*v));
    const crease=.018*Math.sin(37*v+9*u)*(1-span)**3*Math.sin(Math.PI*v);
    return front*(1-v)+back*v-belly+crease;
  };
}
