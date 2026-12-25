// The two hands of whoever steers by a wheel.
import { TAU, clamp, lerp, smooth } from '../core/math.js';

const spoke=TAU/8, resting=.80, quickest=3.6;
// How far a hand may go from its easy place: outward and down, and up over the top.
const worry=gone=>gone>0 ? gone/.44 : gone/-.80;
/** His hands on a wheel. They keep hold of a spoke as it turns, and pass one at a time to another when it has gone too far. */
export class WheelHands {
  version=0; still=0; // seconds the wheel has stood
  // A heavy wheel cannot be spun as fast as the player changes his mind, so it is seen to follow the rudder at the pace of a man's arms.
  turn=0;
  hands=[1,-1].map(side=>({side,held:-side*spoke,from:0,passing:1,pace:1,angle:-side*spoke}));
  update(towards,dt) {
    const step=clamp(towards-this.turn,-dt*quickest,dt*quickest), pace=Math.abs(step)/Math.max(dt,1e-3);
    this.turn+=step; this.still=pace<.03 ? this.still+dt : 0;
    let moved=step!==0;
    // Either hand may have to wait while the other passes, so both look that far ahead.
    const time=lerp(.32,.15,clamp(pace/quickest,0,1)), landing=this.turn+step/Math.max(dt,1e-3)*time;
    const strain=hand=>-hand.side*(landing+hand.held)-resting;
    if(this.hands.every(hand=>hand.passing>=1)){
      const [hand]=[...this.hands].sort((a,b)=>worry(strain(b))-worry(strain(a))), gone=strain(hand), other=this.hands.find(h=>h!==hand);
      const idle=this.still>.5 && Math.abs(gone)>.42;
      if(worry(gone)>1 || idle){
        // He reaches for where the spoke will be when his hand gets there.
        const aim=idle ? 0 : gone>0 ? -.45 : .05;
        let next=Math.round((-hand.side*(resting+aim)-landing)/spoke)*spoke;
        if(Math.abs(next-other.held)<.1)next-=hand.side*spoke;
        if(Math.abs(next-hand.held)>.1){ hand.from=hand.angle; hand.held=next; hand.passing=0; hand.pace=1/time; }
      }
    }
    for(const hand of this.hands){
      if(hand.passing<1){ hand.passing=Math.min(1,hand.passing+dt*hand.pace); moved=true; }
      hand.angle=lerp(hand.from,this.turn+hand.held,smooth(0,1,hand.passing));
    }
    if(moved)this.version++;
  }
}
let stillHands=new WheelHands();
/** Hands on a wheel that stands at an angle and has no history, as on a ship seen from another. */
export function restingHands(turn) {
  if(stillHands.turn!==turn){
    const next=new WheelHands();
    next.version=stillHands.version+1; next.turn=turn;
    for(const hand of next.hands){ hand.held=Math.round((-hand.side*resting-turn)/spoke)*spoke; hand.angle=turn+hand.held; }
    stillHands=next;
  }
  return stillHands;
}
