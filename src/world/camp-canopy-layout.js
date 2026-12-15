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
