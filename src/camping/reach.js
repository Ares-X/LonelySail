import { byId, setReadout } from '../ui/dom.js';
import { Cam } from '../voyage/camera.js';
import { canvas } from '../render/context.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { clamp } from '../core/math.js';

const KEYS={KeyE:'act',KeyQ:'also'};
// A mouse picks out what it points at. Otherwise it is what the captain faces, within this cosine of the line of sight.
const POINTER=64, FACING=Math.cos(.42);

function project(point) {
  const m=Cam.vp, [x,y,z]=point, w=m[3]*x+m[7]*y+m[11]*z+m[15];
  if (w<=.05) return null;
  return {x:(.5+.5*(m[0]*x+m[4]*y+m[8]*z+m[12])/w)*canvas.clientWidth,
    y:(.5-.5*(m[1]*x+m[5]*y+m[9]*z+m[13])/w)*canvas.clientHeight};
}

// What the captain can put a hand to. A place ashore lists its things: where each stands in site metres (u, v and h above
// the ground, or above its own floor), its size r, from how far it can be reached, and one or two orders, each a [label, action]. An order without an
// action only says how things stand. The one looked at carries its order beneath it.
export const Reach={
  thing:null, pointer:null, pointed:false,
  init() {
    this.panel=byId('shore-order'); this.buttons={act:byId('shore-act'),also:byId('shore-also')};
    for (const [slot,button] of Object.entries(this.buttons)) button.onclick=()=>{ this.order(slot); canvas.focus({preventScroll:true}); };
  },
  hover(x,y) { this.pointer={x,y}; },
  leave() { this.pointer=null; this.pointed=false; this.show(null); },
  place(site,thing) {
    const p=site.world(thing.u,thing.v);
    return [Globe.dx(p.x-Waves.originX),(thing.floor ?? site.ground(thing.u,thing.v))+thing.h,p.z-Waves.originZ];
  },
  sync(site,from,things,otherwise) {
    let best=null, score=Infinity;
    for (const thing of things) {
      if (Math.hypot(from.u-thing.u,from.v-thing.v)>thing.reach) continue;
      const at=this.place(site,thing), sight=project(at);
      if (!sight) continue;
      const to=at.map((v,i)=>v-Cam.pos[i]), range=Math.hypot(...to);
      const spread=thing.r/range*canvas.clientHeight/(2*Math.tan(Cam.fov/2));
      const away=this.pointer ? Math.max(0,Math.hypot(sight.x-this.pointer.x,sight.y-this.pointer.y)-spread) : Infinity;
      const facing=(to[0]*Cam.dir[0]+to[1]*Cam.dir[1]+to[2]*Cam.dir[2])/range;
      if (away>=POINTER && facing+.5*thing.r/range<FACING) continue;
      const rank=away<POINTER ? away-1000 : 1000*(1-facing);
      if (rank<score) { score=rank; best={thing,sight,spread}; }
    }
    this.pointed=score<0;
    this.show(best?.thing ?? otherwise,best);
  },
  show(thing,seen) {
    this.thing=thing;
    if (!this.panel) return;
    if (this.panel.hidden!==!thing) this.panel.hidden=!thing;
    canvas.style.cursor=this.pointed && thing?.act?.[1] ? 'pointer' : '';
    if (!thing) return;
    for (const slot of ['act','also']) {
      const button=this.buttons[slot], order=thing[slot];
      if (button.hidden!==!order) button.hidden=!order;
      if (!order) continue;
      setReadout(button.lastElementChild,order[0]);
      if (button.disabled!==!order[1]) button.disabled=!order[1];
    }
    // Hang the order under the thing, never over it.
    const x=seen ? clamp(seen.sight.x,110,canvas.clientWidth-110) : canvas.clientWidth*.5;
    const y=seen ? clamp(seen.sight.y+seen.spread+16,70,canvas.clientHeight-64) : canvas.clientHeight-96;
    this.panel.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`;
  },
  order(slot) {
    const act=this.thing?.[slot]?.[1];
    if (!act) return false;
    act();
    return true;
  },
  key(code) { return code in KEYS && this.order(KEYS[code]); }
};
