const shoulder=.28;

// The ground around one of the northern towers. u and v are metres from its axis, u towards the landing.
export function towerSite(keeper) {
  const {form,tower,berth}=keeper, {ring}=form;
  return {
    id:tower.sea+'-tower',
    landingWater:{x:berth[0],z:berth[1]}, landing:keeper.world(...form.landing), firstLook:keeper.world(0,0),
    world:(u,v)=>keeper.world(u,v), local:(x,z)=>keeper.local(x,z), ground:(u,v)=>keeper.ground(u,v),
    // Try the whole step, then either half of it, so a wall is walked along and not stuck to.
    step(from,to) {
      for (const [u,v] of [[to.u,to.v],[to.u,from.v],[from.u,to.v]]) {
        if (!form.solid(u,v,shoulder) && Math.hypot(u,v)<form.landing[0]+90 && keeper.ground(u,v)>=.55) return {u,v};
      }
      return null;
    },
    // The gallery runs all the way round between the lantern and the rail.
    gallery({u,v}) {
      const a=Math.atan2(v,u), r=Math.min(ring[1],Math.max(ring[0],Math.hypot(u,v)));
      return {u:r*Math.cos(a),v:r*Math.sin(a)};
    }
  };
}
