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

const benchU=-1.3, benchV=2.25;
export const campBenchSeat=Object.freeze({
  u:benchU,v:benchV,
  boards:Object.freeze([[-.10,.106],[.085,.117]].map(([offset,radius])=>{
    const v=benchV+offset;
    return Object.freeze({u:benchU-.98,v,endU:benchU+.98,endV:v+.016,
      y:.43-radius,radius,tipRadius:radius*.93});
  }))
});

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
