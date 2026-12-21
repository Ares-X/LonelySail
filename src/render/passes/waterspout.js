import { State, draw, stripQuad, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';
import { Globe } from '../../world/geography.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { Sky } from '../../world/sky.js';

export function drawWaterspout(W,sprayAmbient) {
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
