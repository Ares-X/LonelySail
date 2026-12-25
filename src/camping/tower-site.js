import { Tide, highestTide } from '../world/tide.js';

const shoulder=.28;

// The ground around one of the northern towers. u and v are metres from its axis, u towards the landing.
export function towerSite(keeper) {
  const {form,tower,berth}=keeper, {ring}=form;
  const dry={};
  return {
    id:tower.sea+'-tower',
    landingWater:{x:berth[0],z:berth[1]},
    // The crew steps out of the boat above the highest tide, onto the boat steps where there are any.
    get landing() {
      const at=keeper.moorings ? 'stairs' : 'landing';
      if (!dry[at]) {
        let [u,v]=form[at];
        const back=.5/Math.hypot(u,v);
        while (keeper.footing(u,v)<highestTide+.2) { u-=back*u; v-=back*v; }
        dry[at]=keeper.world(u,v);
      }
      return dry[at];
    },
    firstLook:keeper.world(0,0),
    world:(u,v)=>keeper.world(u,v), local:(x,z)=>keeper.local(x,z), ground:(u,v)=>keeper.footing(u,v),
    // Try the whole step, then either half of it, so a wall is walked along and not stuck to.
    // The water's edge moves with the tide; uphill is always open, so nobody is caught by the flood.
    step(from,to) {
      const edge=Math.min(Math.max(.55,Tide.level+.15),keeper.footing(from.u,from.v));
      for (const [u,v] of [[to.u,to.v],[to.u,from.v],[from.u,to.v]]) {
        if (!form.solid(u,v,shoulder) && Math.hypot(u,v)<form.landing[0]+90 && keeper.footing(u,v)>=edge) return {u,v};
      }
      return null;
    },
    // Between the furniture of the keeper's room, a wall or a table edge is slid along the same way.
    room(from,to) {
      for (const [u,v] of [[to.u,to.v],[to.u,from.v],[from.u,to.v]]) if (!form.room.solid(u,v,.19)) return {u,v};
      return null;
    },
    // The gallery runs all the way round between the lantern and the rail.
    gallery({u,v}) {
      const a=Math.atan2(v,u), r=Math.min(ring[1],Math.max(ring[0],Math.hypot(u,v)));
      return {u:r*Math.cos(a),v:r*Math.sin(a)};
    }
  };
}
