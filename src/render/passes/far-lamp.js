import { inView, scale3 } from '../../core/math.js';
import { nightSea } from '../../voyage/aboard.js';
import { Globe } from '../../world/geography.js';
import { Waves } from '../../world/waves.js';
import { S } from '../../voyage/state.js';
import { Tide } from '../../world/tide.js';
import { Cam } from '../../voyage/camera.js';
import { State, drawPoints, fullscreen, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { RT } from '../targets.js';

/** A fishing boat's lamp on the horizon off a camping beach, and the broken light it leaves on the water. */
export function drawFarLamp(W) {
  const seen=nightSea();
  if (seen?.kind!=='lamp' || seen.strength<.02) return;
  const x=Globe.dx(seen.x-Waves.originX), z=seen.z-Waves.originZ;
  if (!inView(Cam.vp,x,z,20,seen.y)) return;
  const P=PR.glow, away=[x-Cam.pos[0],z-Cam.pos[2]], haze=Math.exp(-Math.hypot(...away)*W.fog*.6), px=RT.h/900;
  setU(P,'uVP',Cam.vp); setU(P,'uEye',Cam.pos); setU(P,'uFocal',.5*RT.h/Math.tan(Cam.fov*.5)); setU(P,'uBeam',[0,0,0]); setU(P,'uHaze',Math.max(W.fogA,.15));
  const spot=(p,size,level)=>{ setU(P,'uP',p); setU(P,'uSize',size*px); setU(P,'uCol',scale3([1,.60,.25],level*haze*seen.strength)); drawPoints(P,fullscreen,State.additiveTested,0,1); };
  const breath=.86+.14*Math.sin(S.simT*3.1)*Math.sin(S.simT*1.7);
  spot([x,seen.y,z],15,1.5*breath);
  // Each face that catches it is lit for a moment, thinner toward the shore.
  for (let i=0;i<7;i++) {
    const along=.90-.105*i, flash=Math.max(0,Math.sin(S.simT*(1.3+.37*i)+i*2.4)), aside=(.4+.5*i)*Math.sin(S.simT*.6+i*1.9);
    if (flash>.05) spot([Cam.pos[0]+away[0]*along+aside,Tide.level+.35,Cam.pos[2]+away[1]*along],5+.5*i,(.42-.045*i)*flash);
  }
}
