// Shore controls use native buttons for mouse and keyboard activation.
// A touch release can arrive without a browser-generated click after walking.
export function bindShoreButtonTouches(panel) {
  let press = null;
  const cancel = () => { press = null; };
  const moved = (point, start) => Math.hypot(point.clientX - start.x, point.clientY - start.y) > 10;

  panel.addEventListener('touchstart', event => {
    cancel();
    const button = event.target.closest('button');
    if (!button || button.disabled || event.touches.length !== 1 || !event.cancelable) return;
    const point = event.changedTouches[0];
    // Own this tap from its start so the browser cannot issue the same order twice.
    event.preventDefault();
    press = {button, id:point.identifier, x:point.clientX, y:point.clientY};
  }, {passive:false});

  panel.addEventListener('touchmove', event => {
    if (press && (event.touches.length !== 1 || moved(event.touches[0], press))) cancel();
  }, {passive:true});
  panel.addEventListener('touchcancel', cancel);
  panel.addEventListener('contextmenu', cancel);
  panel.addEventListener('touchend', event => {
    const start = press;
    cancel();
    if (!start || event.touches.length || start.button.disabled) return;
    const point = event.changedTouches[0];
    if (point.identifier !== start.id || moved(point, start)) return;
    const target = document.elementFromPoint(point.clientX, point.clientY);
    if (!start.button.contains(target)) return;
    start.button.focus({preventScroll:true});
    start.button.click();
  });
}

export const SHORE_WALK_SPEED=1.75;

export function advanceShoreGait(state,distance,dt,reducedMotion=false) {
  // Advance the gait from accepted terrain displacement, not input intent.
  // A blocked walk retains its phase and settles smoothly to a still eye.
  state.stride+=distance*4.2;
  const target=dt>0?Math.min(1,distance/(SHORE_WALK_SPEED*dt)):0;
  state.gaitAmount=target+(state.gaitAmount-target)*Math.exp(-12*dt);
  state.bob=reducedMotion?0:Math.sin(state.stride)*.022*state.gaitAmount;
}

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

function postGapSquared(pu,pv,au,av,bu,bv) {
  const x=bu-au,z=bv-av, dx=pu-au,dz=pv-av, d=x*x+z*z;
  const t=d>0?Math.max(0,Math.min(1,(dx*x+dz*z)/d)):0;
  return (dx-x*t)**2+(dz-z*t)**2;
}

export function blocksCampPostStep(roof,from,to) {
  // Allow a small camera/player footprint and guard the segment rather than
  // only checking the endpoint. No collider away from the canopy's four poles.
  const pad=.12,guard=.30;
  if (Math.max(from.u,to.u)<roof.uMin-guard || Math.min(from.u,to.u)>roof.uMax+guard ||
      Math.max(from.v,to.v)<roof.vMin-guard || Math.min(from.v,to.v)>roof.vMax+guard) return false;
  const posts=campCanopyPosts(roof);
  for (let i=0; i<posts.length; i++) {
    const {u,v,footU,footV,radius}=posts[i];
    const reach=(pad+radius)**2,
      old=postGapSquared(from.u,from.v,footU,footV,u,v),
      next=postGapSquared(to.u,to.v,footU,footV,u,v);
    if (old<reach) { if (next<=old) return true; continue; } // Permit recovery from an existing overlap.
    if (Math.min(next,postGapSquared(footU,footV,from.u,from.v,to.u,to.v),
      postGapSquared(u,v,from.u,from.v,to.u,to.v))<reach) return true;
    const dx=to.u-from.u,dz=to.v-from.v,x=u-footU,z=v-footV,a=footU-from.u,b=footV-from.v;
    const det=dx*z-dz*x;
    if (det!==0) {
      const t=(a*z-b*x)/det, q=(a*dz-b*dx)/det;
      if (t>=0&&t<=1&&q>=0&&q<=1) return true;
    }
  }
  return false;
}
