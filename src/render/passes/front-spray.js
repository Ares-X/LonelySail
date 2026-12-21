import { smooth } from '../../core/math.js';
import { State, draw, stripQuad, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';
import { Globe } from '../../world/geography.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { Sky } from '../../world/sky.js';

// Sample only the advancing arcs. The hull and the spray share the
// displaced surface, including interference between the two trains.
const ridge=new Float32Array(6*80*4);
function drawRidge(W,light) {
  const f=Waves.passageFront, axis=Waves.passageAxis, bands=Waves.prepareHeightBands();
  ridge.fill(0);
  for(let k=0;k<f.length;k+=4){
    const radius=f[k+2], amplitude=f[k+3];
    if(radius<=0 || amplitude<=0)continue;
    const bearing=Math.atan2(axis[k/2],axis[k/2+1]);
    const arc=Math.min(1.28,220/radius);
    for(let i=0;i<80;i++){
      const u=(i-39.5)/40, angle=bearing+u*arc;
      const x=f[k]+radius*Math.sin(angle), z=f[k+1]+radius*Math.cos(angle);
      const range=Math.hypot(x-Cam.pos[0],z-Cam.pos[2]);
      if(range<70 || range>560)continue;
      const gain=smooth(70,150,range)*(1-smooth(420,560,range))*(1-smooth(.65,1,Math.abs(u)));
      // Keep sample identities stable as arcs enter and leave the draw range.
      let n=k*80+4*i;
      ridge[n++]=x;
      ridge[n++]=Waves.height(x,z,null,bands);
      ridge[n++]=z;
      ridge[n]=gain*amplitude;
    }
  }
  const P=PR.ridge;
  setU(P,'uVP',Cam.vp); setU(P,'uEye',Cam.pos);
  setU(P,'uRidge',ridge); setU(P,'uLight',light); setU(P,'uFog',W.fog);
  draw(P,stripQuad,State.blended,0,4,ridge.length/2);
}

export function drawFrontSpray(W,sprayAmbient) {
  if(Waves.rogue)drawRidge(W,sprayAmbient);
  const vortex=Weather.events?.spout;
  if(vortex) {
    const P=PR.waterspout, x=Globe.dx(vortex.x-Waves.originX), z=vortex.z-Waves.originZ;
    setU(P,'uVP',Cam.vp); setU(P,'uEye',Cam.pos);
    setU(P,'uFoot',[x,Waves.height(x,z),z]);
    setU(P,'uFunnel',[S.simT,vortex.height,vortex.strength,W.fog]);
    setU(P,'uLight',sprayAmbient); setU(P,'uHaze',Sky.fogCol);
    draw(P,stripQuad,State.blended,0,4,RT.profile.rain<.7?1800:3200);
  }
}
