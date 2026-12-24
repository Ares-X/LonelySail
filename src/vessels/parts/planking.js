// Long boards bent along a ship: strakes, wales, bulwarks and rails.
import { lerp } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { boardCut, buttedStations } from './aged-timber.js';
import { shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];

/** Run a section along the ship between two stations. at(offset,share,z) returns the point and its history. Its butts sink into their seams. */
export function runPlank(mesh,section,{from,to,side,seed,spacing=.2,butts=[true,true]},at,material=vesselMaterial.agedPlanking) {
  const knots=buttedStations(to-from,spacing), last=knots.length-1;
  addGeometry(mesh,shapedTimber({section,steps:last,frame:(offset,share,t)=>{
    // Stations run aft to forward on the port-hand mould only, which keeps the faces outward on both sides.
    const n=Math.round((side>0?t:1-t)*last), z=lerp(from,to,knots[n]);
    const sunk=n===0&&butts[0] || n===last&&butts[1];
    const {point,history,across=share}=at(offset,share,z);
    if(sunk){ point[0]-=side*.006; history[1]=-.8; }
    return {point,tint:history,cut:boardCut(seed,z,across,offset)};
  }}),white,material);
}
