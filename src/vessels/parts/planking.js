// Long boards bent along a ship: strakes, wales, bulwarks and rails.
import { lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { boardCut, buttedStations, chance, wander } from './aged-timber.js';
import { shapedTimber } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
const board=[[-.5,-.03],[.5,-.03],[.5,-.012],[.47,0],[-.47,0],[-.5,-.012]];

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

/** Lay a deck of long planks. beam(z) is its half-width either side of centre, level(z) its walking surface; walked(x,z) how much it has been trodden, 0-1. wood is her timber, newer that of the odd replaced board. */
export function layDeck(mesh,{from,to,beam,level,walked,lanes,seed:first,spacing=.75,wood,newer,centre=0}) {
  const width=2/lanes, long=to-from;
  for(let i=0;i<lanes;i++){
    const mid=-1+width*(i+.5), jog=.10*wander(i*1.9,71+first);
    const cuts=long<5?[from,to]:[from,...(i%3===0?[.34+jog,.70+jog]:i%3===1?[.20+jog,.55+jog,.86+.4*jog]:[.45+jog,.78+jog]).map(f=>from+long*f),to];
    for(let k=0;k<cuts.length-1;k++){
      const seed=first+13*(4*i+k)+(i*6+k*5)%13, back=chance(seed*.61)>.955, stock=back?newer:wood(.05+.36*chance(seed));
      const start=cuts[k], knots=buttedStations(cuts[k+1]-start,spacing), last=knots.length-1;
      addGeometry(mesh,shapedTimber({section:board,steps:last,frame:(across,depth,t)=>{
        const n=Math.round(t*last), z=lerp(start,cuts[k+1],knots[n]), seam=depth<-.01, sunk=n===0||n===last;
        const x=centre+(mid+across*width)*beam(z), tread=walked(x,z)*(.75+.25*wander(z*.9,i*.4+9));
        const damp=smooth(.74,.99,Math.abs(mid))*(.40+.16*wander(z*1.7,i));
        return {point:[x,level(z)+depth-(sunk&&!seam?.006:0),z],tint:[seam?.9:back?.05:.16+.1*wander(z*.6,seed),seam?-.65:sunk?-.6:tread-damp,stock],cut:boardCut(seed,z,across+.5,depth)};
      }}),white,vesselMaterial.agedDeck);
    }
  }
}
