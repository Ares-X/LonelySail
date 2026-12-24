// Spars, ropes and canvas long out of anyone's care: the ship in the fog and the player's own wrecks.
import { clamp, lerp, mix3, scale3, smooth } from '../../core/math.js';
import { shoreCanvas } from '../../shaders/vessels.js';
import { addSpar, agedCord, chance, wander } from './aged-timber.js';

export const hemp=[.075,.062,.043];
export const spar=(mesh,from,to,r0,r1,seed,bare=.2)=>addSpar(mesh,{from,to,radius:t=>lerp(r0,r1,t),seed,sides:12,steps:14,crook:.02,
  finish:t=>[clamp(.35+.3*wander(5*t,seed),0,1),bare+.3*wander(9*t,seed+2),.16]});
export function rope(mesh,a,b,radius,slack=.01) {
  const long=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  agedCord(mesh,{points:[0,.25,.5,.75,1].map(t=>{ const p=mix3(a,b,t); p[1]-=4*t*(1-t)*slack*long; return p; }),radius,segments:slack>.02?14:6,sides:5,tint:hemp});
}
// A parted end hangs from aloft and curls where it was cut.
export function looseEnd(mesh,[x,y,z],length,seed) {
  agedCord(mesh,{points:[0,.3,.6,.85,1].map(t=>[x+.35*t*wander(t*2,seed)+.25*t*t,y-length*t+.18*length*t**6,z-.4*t*t+.2*t*wander(t*2,seed+4)]),radius:.022,segments:14,sides:5,tint:hemp});
}

/** A width of rotten canvas, sound at the head and torn free below. point(u,v): v runs 0 at the head to 1 at the foot. */
export function rag(mesh,point,from,to,end,seed,held=.25,[sound,rotten]=[[.285,.254,.194],[.118,.096,.066]]) {
  const rows=[],tints=[],across=5,down=18;
  for(let i=0;i<=down;i++){
    const t=i/down, free=smooth(held,1,t), mid=(from+to)/2+.35*(to-from)*free*wander(t*2.3,seed);
    const gap=side=>clamp(.03+.24*free+.34*Math.max(0,wander(t*4.6,seed+side))*smooth(.1,.4,t)+.1*wander(t*13,seed+side*3)*free,0,.46);
    const a=lerp(from,mid,2*gap(1)),b=lerp(to,mid,2*gap(5)), row=[],tint=[];
    for(let j=0;j<=across;j++){
      const w=j/across, short=1-.42*free**3*chance(seed*3+j);
      const p=point(lerp(a,b,w),end*t*short), curl=free*free;
      p[0]+=curl*(.30*wander(t*2.1+w*.6,seed+11)+.22*(w-.5)); p[2]+=curl*(.26*wander(t*2.4+w*.8,seed+17)-.18);
      row.push(p);
      const rot=.5+.5*wander(3*w+t*4,seed+23);
      tint.push(scale3(mix3(sound,rotten,clamp(.55*t+.42*rot-.1,0,1)),.86+.2*chance(seed)+.10*wander(t*9+w*5,seed+29)));
    }
    rows.push(row);tints.push(tint);
  }
  mesh.grid(rows,tints,shoreCanvas,false); mesh.grid(rows,tints,shoreCanvas,true);
}
