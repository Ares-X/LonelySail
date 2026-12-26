import { inView } from '../../core/math.js';
import { Tide } from '../../world/tide.js';
import { Waves } from '../../world/waves.js';
import { Whales } from '../../wildlife/whales.js';
import { State, draw, setU } from '../gpu.js';
import { PR } from '../programs.js';
import { lightHide, seaAnimal } from './sea-hide.js';

// Blue and gray weights deform the resting sculpt before the shared spine bends it.
const HIDE={
  humpback:{shape:[0,0],hide:[1,1,1,1],fins:1},
  blue:{shape:[1,0],hide:[.62,.80,.98,.2],fins:.48},
  gray:{shape:[0,1],hide:[1.12,1.08,1,.45],fins:.55}
};
const SHOULDER=[1.72,-.62,1.85];
// Fetched when the first whale of the voyage is near enough to draw.
export const Humpback=seaAnimal('assets/wildlife/humpback.glb',PR.whale);

export function drawWhales(vp,eye,mirrored,omit) {
  if (!Whales.list.length) return;
  Humpback.load();
  if (!Humpback.ready) return;
  const P=PR.whale;
  let bound=false;
  for (const w of Whales.list) {
    if (w===omit || w.y<-14 || !inView(vp,w.x,w.z,9,12)) continue;
    if (!bound) { bound=true; lightHide(P,Humpback,vp,eye,mirrored); setU(P,'uShoulder',SHOULDER); }
    const {shape,hide,fins}=HIDE[w.pod?.species] ?? HIDE.humpback, {body}=w;
    body.fins[3]=fins; setU(P,'uWhaleShape',shape);
    setU(P,'uModel',w.model); setU(P,'uSpine',body.spine); setU(P,'uFins',body.fins); setU(P,'uHide',hide);
    setU(P,'uSea',mirrored ? Tide.level : Waves.height(w.x,w.z)); setU(P,'uRun',body.run); setU(P,'uGlow',w.glow || 0);
    draw(P,Humpback.mesh,State.opaque);
  }
}
