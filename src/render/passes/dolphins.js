import { inView } from '../../core/math.js';
import { Tide } from '../../world/tide.js';
import { Waves } from '../../world/waves.js';
import { State, draw, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { lightHide, seaAnimal } from './sea-hide.js';

const SHOULDER=[.84,-.87,2.9];
const Dolphin=seaAnimal('assets/wildlife/common-dolphin.glb',PR.dolphin);

export function drawDolphins(animals,vp,eye,mirrored,omit) {
  Dolphin.load();
  if (!Dolphin.ready) return;
  const P=PR.dolphin;
  let bound=false;
  for (const d of animals) {
    const [x,,z]=d.p;
    if (d===omit || d.clearance<-1.1 || !inView(vp,x,z,1.5,3)) continue;
    if (!bound) { bound=true; lightHide(P,Dolphin,vp,eye,mirrored); setU(P,'uShoulder',SHOULDER); }
    setU(P,'uModel',d.model); setU(P,'uSpine',d.body.spine); setU(P,'uFins',d.body.fins);
    setU(P,'uSea',mirrored ? Tide.level : Waves.height(x,z)); setU(P,'uRun',d.body.run); setU(P,'uSelf',d.self);
    draw(P,Dolphin.mesh,State.opaque);
  }
}
