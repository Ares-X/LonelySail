import { Globe } from '../world/geography.js';

const departureCircuit=()=>({away:false,xRun:0,firstPole:0,polar:false});
const validWorldCircuit=trip=>trip==null || typeof trip.away==='boolean' &&
  Number.isFinite(trip.xRun) && [-1,0,1].includes(trip.firstPole) && typeof trip.polar==='boolean';

function advanceWorldCircuit(trip,home,dx,pole) {
  if(!trip || !trip.away && home) return {trip:home?departureCircuit():null,notes:[]};
  const next={...trip,away:true,xRun:trip.xRun+dx};
  if(pole!==null && !next.polar) {
    const side=pole===Globe.zMax?1:-1;
    if(next.firstPole===-side)next.polar=true;
    // Turning around and repeating the same pole is not a circuit.
    next.firstPole=next.firstPole===side?0:side;
  }
  if(!home)return {trip:next,notes:[]};
  // The same berth accepts a return up to two berth-radii from the starting
  // longitude. A big jump at a pole is excluded from xRun by the caller.
  const notes=[];
  if(Math.abs(next.xRun)>=Globe.width-80)notes.push('longitude');
  if(next.polar)notes.push('poles');
  return {trip:departureCircuit(),notes};
}

export { advanceWorldCircuit, validWorldCircuit };
