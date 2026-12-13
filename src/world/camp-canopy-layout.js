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
