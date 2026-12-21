import { angWrap, clamp, lerp, mix3, smooth, TAU } from '../core/math.js';
import { first, lane, run, treads } from '../world/port-steps.js';
import { shores } from '../world/port-shores.js';

// Use the same surveyed centre lines as the quay, hillside and lighthouse
// stairs. The site endpoints already include eye height.
function between(plan,from,to) {
  const {walks}=plan;
  if (from==='pier' || to==='pier') {
    const via=plan===shores.cape ? walks[1].points : [walks[0].points.at(-1)];
    return from==='pier' ? via : via.slice().reverse();
  }
  if (from!=='lane' && to!=='lane') return [];
  const {points,flight}=walks[2];
  if (from!=='cemetery' && to!=='cemetery') {
    const via=points.slice(0,3);
    return to==='lane' ? via : via.reverse();
  }
  const via=[points[3]], {origin:[x,y,z],scale}=flight;
  for(let i=4;i<treads.length;i+=4) {
    const d=first+run*i, step=lane(d);
    via.push([x+step.x*scale[0],y+step.y*scale[1],z-d*scale[2]]);
  }
  via.push(...points.slice(4,-1));
  return from==='lane' ? via : via.reverse();
}

export function facing([a,b,c],[x,y,z]) {
  return {yaw:Math.atan2(x-a,c-z),pitch:Math.atan2(y-b,Math.hypot(x-a,z-c))};
}

export function shoreWalk(plan,from,to,yaw,pitch) {
  const start=plan.sites[from], end=plan.sites[to];
  const via=between(plan,from,to).map(([x,y,z])=>[x,y+1.6,z]);
  const points=[start.eye,...via,end.eye], lengths=[0];
  for (let i=1;i<points.length;i++) {
    const [x,y,z]=points[i-1],[a,b,c]=points[i];
    lengths.push(lengths[i-1]+Math.hypot(a-x,b-y,c-z));
  }
  const distance=lengths.at(-1);
  const at=u=>{
    const s=distance*clamp(u,0,1);
    let i=1;
    while(lengths[i]<s)i++;
    return mix3(points[i-1],points[i],(s-lengths[i-1])/(lengths[i]-lengths[i-1]));
  };
  const look=facing(end.eye,end.target);
  const hairpins=plan===shores.cape && via.length;
  const axis=facing(start.eye,end.eye).yaw;
  const duration=clamp(1950+distance*10,2000,3000);
  const strides=Math.round(duration/440);
  return {to,duration,step:0,started:performance.now(),sample(t) {
    const u=smooth(0,1,t), eye=at(u), phase=t*strides;
    // Round the corners within the width of the path. Look along a longer
    // section so that the horizon does not whip around on each switchback.
    const radius=Math.min(.1,1.4/distance,u,1-u);
    const pos=mix3(eye,mix3(at(u-radius),at(u+radius),.5),.5);
    const turn=smooth(0,.28,t)*(1-smooth(.7,1,t));
    const ahead=hairpins ? facing(at(u-.047),at(u+.075)) : facing(at(u-.24),at(u+.24));
    // Glance into the bend without spinning round on a short step back.
    const pan=yaw+angWrap(look.yaw-yaw)*u;
    const routeYaw=hairpins
      ? axis+lerp(lerp(angWrap(yaw-axis),angWrap(look.yaw-axis),u),angWrap(ahead.yaw-axis),turn)
      : pan+.9*Math.sin(ahead.yaw-pan)*turn;
    pos[1]+=.032*Math.sin(TAU*phase)*turn;
    return {eye:pos,yaw:routeYaw,pitch:lerp(lerp(pitch,look.pitch,u),ahead.pitch-(hairpins?.18:.045),turn),
      fov:lerp(start.fov,end.fov,u),step:Math.floor(phase+.5),
      planks:from==='pier' && u*distance<lengths[1] || to==='pier' && u*distance>lengths.at(-2)};
  }};
}
