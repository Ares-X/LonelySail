import { M4, angWrap, clamp } from '../core/math.js';
import { Boat } from './boat-state.js';
import { Spray } from './sailing.js';
import { S } from '../voyage/state.js';
import { WheelHands } from './wheel-hands.js';

// The skipper balances against the hull, ducks a bow sea and keeps a lookout.
// Each angle follows its aim through the same damped spring, so the body lags the boat.
const joint=()=>({at:0,rate:0});
const side=joint(), fore=joint(), look=joint(), nod=joint();
let shown=[0,0,0,0];
const watch=7.4, fraction=x=>x-Math.floor(x);

function follow(j,aim,stiffness,damping,dt) {
  j.rate+=(stiffness*(aim-j.at)-damping*j.rate)*dt;
  j.at+=j.rate*dt;
}
// Mostly ahead, sometimes up at the luff or out to windward.
function glance(time) {
  const turn=Math.floor(time/watch), pick=fraction(Math.sin(turn*12.9898)*43758.5453);
  if (pick<.45) return [0,0];
  if (pick<.75) return [.12*Boat.lee,-.30];
  const windward=clamp(angWrap(Math.atan2(-Boat.tw[0],-Boat.tw[1])-Boat.heading),-.7,.7);
  return [windward,-.04];
}

export const CrewMotion={
  version:0, side:0, fore:0, torso:M4.ident(), head:M4.ident(), hands:new WheelHands(),
  /** wheel is the part he steers by, where the ship has one. */
  update(dt,wheel) {
    if (wheel) this.hands.update(Boat.rudder*wheel.gain,dt);
    const sea=Spray.strikes.at(-1), age=sea ? S.simT-sea.born : Infinity;
    const duck=age<1.5 ? clamp(sea.strength,0,1)*Math.sin(Math.PI*age/1.5) : 0;
    const [yaw,pitch]=glance(S.t);
    const turning=clamp(1.5*Boat.yawRate,-.65,.65);
    for (let left=Math.min(dt,.25);left>1e-6;left-=1/60) {
      const step=Math.min(left,1/60);
      follow(side,clamp(-.62*Boat.roll,-.30,.30),26,6.4,step);
      follow(fore,clamp(-.55*Boat.pitch,-.16,.20)+.20*duck,26,6.4,step);
      follow(look,Math.abs(turning)>.12 ? turning : yaw,14,6.8,step);
      follow(nod,pitch*(1-duck)+.30*duck,18,7.2,step);
    }
    // Redraw the figure only once the change is big enough to see.
    const aims=[side.at,fore.at,look.at,nod.at];
    if (aims.every((angle,i)=>Math.abs(angle-shown[i])<.004)) return;
    shown=aims; this.side=side.at; this.fore=fore.at;
    this.torso=M4.trs([0,0,0],0,fore.at,side.at);
    this.head=M4.trs([0,0,0],look.at,nod.at,-.4*side.at);
    this.version++;
  }
};
