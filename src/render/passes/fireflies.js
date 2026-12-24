import { inView, mulberry32, scale3, smooth, TAU } from '../../core/math.js';
import { Globe } from '../../world/geography.js';
import { Waves } from '../../world/waves.js';
import { Cam } from '../../voyage/camera.js';
import { CampLife } from '../../voyage/aboard.js';
import { State, drawPoints, fullscreen, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { RT } from '../targets.js';

const SWARM=84, BEAT=1.32;
let swarm=null;
// They sit in the crowns nearest the beach, most of them on the side of the clearing.
function settle(beach) {
  const r=mulberry32(40417), trees=beach.trees.filter(({v})=>v<24).sort((a,b)=>Math.hypot(a.u,a.v)-Math.hypot(b.u,b.v)).slice(0,14);
  const flies=Array.from({length:SWARM},(_,i)=>{
    const tree=trees[Math.floor(trees.length*r()**1.4)], a=r()*TAU, out=1.1+2.6*r();
    const u=tree.u+out*Math.cos(a), v=tree.v+out*Math.sin(a);
    return {...beach.world(u,v),y:beach.ground(tree.u,tree.v)+tree.h*(.34+.5*r()),late:.045*Math.hypot(u,v)/4+.05*r(),phase:r()*TAU,power:.55+.6*r(),stray:i%9===0};
  });
  return {beach,flies};
}
/** The fireflies of the mangroves on a still, dry night. A whole tree lights at one beat, and the beat runs along the shore. */
export function drawFireflies(W) {
  const sample=CampLife.current, {beach}=CampLife;
  if (!sample || beach?.name!=='mangrove') return;
  const {weather,elapsed}=sample, night=1-smooth(-.17,-.07,weather.sunElevation);
  const out=night*(1-smooth(.04,.3,weather.rain))*(1-smooth(6.5,12,weather.wind));
  if (out<.02) return;
  if (swarm?.beach!==beach) swarm=settle(beach);
  const P=PR.glow, focal=.5*RT.h/Math.tan(Cam.fov*.5);
  setU(P,'uVP',Cam.vp); setU(P,'uEye',Cam.pos); setU(P,'uFocal',focal); setU(P,'uBeam',[0,0,0]); setU(P,'uHaze',Math.max(W.fogA,.2));
  for (const {x,y,z,late,phase,power,stray} of swarm.flies) {
    const beat=stray ? (elapsed*.83+phase)%BEAT : (elapsed-late)%BEAT, flash=smooth(0,.07,beat)*Math.exp(-5.2*Math.max(0,beat-.09));
    const level=out*power*flash;
    if (level<.03) continue;
    const drift=stray ? 1.1 : .12, p=[Globe.dx(x-Waves.originX)+drift*Math.sin(elapsed*.31+phase),y+drift*.4*Math.sin(elapsed*.47+2*phase),z-Waves.originZ+drift*Math.cos(elapsed*.27+phase)];
    if (!inView(Cam.vp,p[0],p[2],1,20)) continue;
    const range=Math.max(1.5,Math.hypot(p[0]-Cam.pos[0],p[1]-Cam.pos[1],p[2]-Cam.pos[2]));
    setU(P,'uP',p); setU(P,'uSize',Math.min(.05*RT.h,3+focal*.34/range));
    setU(P,'uCol',scale3([.62,1,.20],level*.62*Math.exp(-range*W.fog)));
    drawPoints(P,fullscreen,State.additiveTested,0,1);
  }
}
