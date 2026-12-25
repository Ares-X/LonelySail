import { clamp, mix3, scale3, smooth } from '../../core/math.js';
import { Boat } from '../../vessels/boat-state.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';
import { Sky } from '../../world/sky.js';
import { State, draw, setU, stripQuad } from '../gpu.js';
import { PR } from '../programs.js';
import { RT } from '../targets.js';

// What a keeper's house (world/keepers-tower.js) shows of being lived in, among the frame's lighthouse beacons.

// The lamps behind the sea windows of the houses that are lived in, as points of light like a harbour's.
const windowGlow=[1,.56,.20];
export function windowLamps(beacons,eye) {
  const dusk=1-smooth(-.09,.10,Sky.sunDir[1]);
  if (dusk<=.02) return [];
  return beacons.flatMap(({key})=>{
    const pane=key.keeper?.window(eye);
    return pane ? [{harbour:true,p:pane.at,colour:windowGlow,intensity:.62*dusk*smooth(0,.3,pane.facing)}] : [];
  });
}

const noLamps=new Float32Array(12*4);
// The banked fire of a keeper's house (world/keepers-tower.js) sends up a thin smoke that leans with the wind.
export function drawChimneySmoke(W,beacons) {
  for (const {key} of beacons) {
    const flue=key?.keeper?.flue;
    if (!flue || Math.hypot(...flue.map((v,i)=>v-Cam.pos[i]))>1500) continue;
    const P=PR.shoreRain, lee=Boat.tw.map(v=>clamp(.62*v,-7,7));
    setU(P,'uVP',Cam.vp); setU(P,'uViewport',[RT.w,RT.h]); setU(P,'uCam',Cam.pos); setU(P,'uEye',Cam.pos);
    setU(P,'uLights',noLamps); setU(P,'uWeather',[S.simT%4096,0,0,0]);
    // Two runs of puffs out of the one pot, half a puff apart.
    setU(P,'uFlues',[...flue,flue[0]+.036,flue[1],flue[2]]); setU(P,'uSmokeCount',28);
    setU(P,'uSmoke',[lee[0],4.6-.14*Math.min(18,W.wind),lee[1],.9*(1-.6*W.rain)]);
    setU(P,'uSmokeColor',scale3(mix3(Sky.ambTop,Sky.fogCol,.5),.2));
    draw(P,stripQuad,State.blended,0,4,28);
  }
}
