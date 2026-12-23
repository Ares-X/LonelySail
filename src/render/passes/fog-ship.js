import { M4, clamp, inView, smooth } from '../../core/math.js';
import { buildFogShip, fogShip, lampAt } from '../../vessels/fog-ship.js';
import { S } from '../../voyage/state.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { State, draw, setU } from '../gpu.js';

const lampColour=[1,.50,.17];
let ship;

// A heavy hull answers the long seas and rides through the short ones.
function pose(x,z,heading) {
  const s=Math.sin(heading), c=Math.cos(heading), reach=fogShip.length*.36, half=fogShip.beam*.42;
  const at=(along,across)=>Waves.height(x+along*s+across*c,z+along*c-across*s);
  const bow=.5*(at(reach,half)+at(reach,-half)), waist=.5*(at(0,half)+at(0,-half)), stern=.5*(at(-reach,half)+at(-reach,-half));
  const right=(at(reach,half)+at(0,half)+at(-reach,half))/3, left=(at(reach,-half)+at(0,-half)+at(-reach,-half))/3;
  // What wind her rags still hold leans her a few degrees.
  const lean=.075*Math.sin(heading-Waves.windAng)*clamp(Weather.cur.wind/8,.4,1.2);
  return M4.trs([x,(bow+waist+stern)/3-.56,z],heading,clamp(Math.atan2(stern-bow,2*reach),-.24,.24),
    clamp(.8*Math.atan2(right-left,2*half)+lean,-.3,.3));
}

/** Draws the ship in the fog and returns her stern lamp, or nothing when she is out of the picture. */
export function drawFogShip(P,vp,eye,sighting) {
  const e=sighting.active;
  if (e.clear<=0) return;
  const [x,z]=sighting.local(e);
  if (!inView(vp,x,z,11,15)) return;
  ship ??= buildFogShip();
  const model=pose(x,z,e.heading), lamp=M4.xform(model,lampAt), density=sighting.density;
  // An old wick, low on oil.
  const flame=(.40+.35*S.lanternOn)*(1+.10*Math.sin(S.simT*2.3)+.07*Math.sin(S.simT*5.9));
  setU(P,'uFogDen',density); setU(P,'uVeil',sighting.veil); setU(P,'uWet',.35);
  setU(P,'uLanternPos',lamp); setU(P,'uLanternOn',flame); setU(P,'uLanternCol',lampColour);
  setU(P,'uModel',model); draw(P,ship.hull,State.opaque);
  const shear=M4.ident();
  for (const {mesh,line:[height,rise],across,rate} of ship.sails) {
    // Each sail swings from the line it is bent to: the cloth below moves, the head stays put.
    const sway=.028*Math.sin(S.simT*rate)+.016*Math.sin(S.simT*rate*2.37+1), axis=across?0:2;
    shear[4]=shear[6]=shear[8]=shear[12]=shear[14]=0; shear[10]=1;
    shear[4+axis]=-sway;
    if (across) shear[8]=sway*rise;
    shear[12+axis]=sway*height;
    setU(P,'uModel',M4.mul(model,shear)); draw(P,mesh,State.opaque);
  }
  setU(P,'uFogDen',Weather.cur.fog); setU(P,'uVeil',0);
  const range=Math.hypot(x-eye[0],lamp[1]-eye[1],z-eye[2]);
  // The glow is drawn against the fog of the open sea. A flame carries through it further than the hull it hangs on,
  // so the lamp is there before the ship and a little after her.
  return {vessel:true,p:lamp,colour:lampColour,intensity:2.6*flame*smooth(0,.35,e.clear)*Math.exp(-range*(density-Weather.cur.fog))};
}
