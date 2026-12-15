import {campBenchSeat,campCanopyPosts} from '../world/camp-canopy-layout.js';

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
  return button=>{ if (!button || press?.button===button) cancel(); };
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

function postGapSquared(pu,pv,au,av,bu,bv) {
  const x=bu-au,z=bv-av, dx=pu-au,dz=pv-av, d=x*x+z*z;
  const t=d>0?Math.max(0,Math.min(1,(dx*x+dz*z)/d)):0;
  return (dx-x*t)**2+(dz-z*t)**2;
}

const CAMP_POST_PLAYER_PAD=.12;

// Endpoint distances plus interior crossings give the complete swept segment.
function crossesCampEdge(from,to,startU,startV,endU,endV) {
  const dx=to.u-from.u,dz=to.v-from.v,x=endU-startU,z=endV-startV,a=startU-from.u,b=startV-from.v;
  const det=dx*z-dz*x;
  if (det===0) return false;
  const t=(a*z-b*x)/det, q=(a*dz-b*dx)/det;
  return t>=0&&t<=1&&q>=0&&q<=1;
}

function blocksCampBenchStep(from,to) {
  for (const {u,v,endU,endV,radius} of campBenchSeat.boards) {
    const reach=(CAMP_POST_PLAYER_PAD+radius)**2;
    // Sitting puts the player between the two pieces. Standing must allow
    // leaving that existing overlap; a walk begun outside cannot enter it.
    if (postGapSquared(from.u,from.v,u,v,endU,endV)<reach) continue;
    if (Math.min(postGapSquared(to.u,to.v,u,v,endU,endV),
      postGapSquared(u,v,from.u,from.v,to.u,to.v),
      postGapSquared(endU,endV,from.u,from.v,to.u,to.v))<reach ||
      crossesCampEdge(from,to,u,v,endU,endV)) return true;
  }
  return false;
}

function campPostStepBlocker(roof,from,to) {
  // Allow a small camera/player footprint and guard the segment rather than
  // only checking the endpoint. No collider away from the canopy's four poles.
  const guard=.30;
  if (Math.max(from.u,to.u)<roof.uMin-guard || Math.min(from.u,to.u)>roof.uMax+guard ||
      Math.max(from.v,to.v)<roof.vMin-guard || Math.min(from.v,to.v)>roof.vMax+guard) return null;
  const posts=campCanopyPosts(roof);
  for (let i=0; i<posts.length; i++) {
    const {u,v,footU,footV,radius}=posts[i];
    const reach=(CAMP_POST_PLAYER_PAD+radius)**2,
      old=postGapSquared(from.u,from.v,footU,footV,u,v),
      next=postGapSquared(to.u,to.v,footU,footV,u,v);
    if (old<reach) { if (next<=old) return posts[i]; continue; } // Permit recovery from an existing overlap.
    if (Math.min(next,postGapSquared(footU,footV,from.u,from.v,to.u,to.v),
      postGapSquared(u,v,from.u,from.v,to.u,to.v))<reach) return posts[i];
    if (crossesCampEdge(from,to,footU,footV,u,v)) return posts[i];
  }
  return null;
}

export function blocksCampPostStep(roof,from,to) {
  return campPostStepBlocker(roof,from,to)!==null;
}

export function slideCampPostStep(roof,from,to) {
  // Standing keeps the seat position inside the two timbers. While leaving
  // that overlap, accept movement across the seat, not along its length.
  const overlap=campBenchSeat.boards.find(({u,v,endU,endV,radius})=>
    postGapSquared(from.u,from.v,u,v,endU,endV)<(CAMP_POST_PLAYER_PAD+radius)**2);
  if (overlap) {
    const {u,v,endU,endV}=overlap, x=endU-u,z=endV-v;
    const across=((to.v-from.v)*x-(to.u-from.u)*z)/(x*x+z*z);
    if (Math.abs(across)*Math.hypot(x,z)<1e-6) return null;
    to={u:from.u-across*z,v:from.v+across*x};
  }
  const post=campPostStepBlocker(roof,from,to);
  if(!post)return blocksCampBenchStep(from,to)?null:to;
  // Preserve the tangent of the intended walk beside a pole. Recheck the
  // entire adjusted segment: a slide may never enter any pole's footprint.
  const {u,v,footU,footV}=post, x=u-footU,z=v-footV;
  const t=Math.max(0,Math.min(1,((from.u-footU)*x+(from.v-footV)*z)/(x*x+z*z)));
  const nx=from.u-footU-t*x,nz=from.v-footV-t*z;
  const normalSquared=nx*nx+nz*nz;
  // Keep the original recovery rule for a pre-existing overlap.
  if(normalSquared<(CAMP_POST_PLAYER_PAD+post.radius)**2)return null;
  const du=to.u-from.u,dv=to.v-from.v, normalComponent=(du*nx+dv*nz)/normalSquared;
  if(normalComponent>=0)return null;
  const tangentU=du-normalComponent*nx,tangentV=dv-normalComponent*nz;
  if(Math.hypot(tangentU,tangentV)<1e-6)return null;
  const slide={u:from.u+tangentU,v:from.v+tangentV};
  return campPostStepBlocker(roof,from,slide)||blocksCampBenchStep(from,slide)?null:slide;
}
