import { serviceWord as word } from '../i18n/harbour-services.js';
const salvage=key=>word('salvage.'+key);

import { M4 } from '../core/math.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { FreeSeaEncounters } from '../voyage/aboard.js';
import { Boat } from '../vessels/boat-state.js';
import { buildDriftingHulk } from '../vessels/drifting-hulk.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Ledger } from '../storage/ledger.js';
import { provisionsRecord } from '../storage/provisions-record.js';
import { draw, State, setU } from '../render/gpu.js';

let hull;
export function drawWreck(P,w){
  hull??=buildDriftingHulk();
  const x=Globe.dx(w.x-Waves.originX), z=w.z-Waves.originZ;
  const dx=3*Math.sin(w.yaw), dz=3*Math.cos(w.yaw);
  const bow=Waves.height(x+dx,z+dz), stern=Waves.height(x-dx,z-dz);
  const roll=Math.atan2(Waves.height(x+dz/2,z-dx/2)-Waves.height(x-dz/2,z+dx/2),3);
  setU(P,'uModel',M4.trs([x,(bow+stern)*.5-.63,z],w.yaw,.108+Math.atan2(stern-bow,6),-.39+roll*.56));
  draw(P,hull,State.opaque);
}

function distance(w) {
  return Math.hypot(Globe.dx(w.x-Weather.absX()),w.z-Weather.absZ());
}
function canStrip(w) {
  return FreeSeaEncounters.active?.wreck===w && !w.stripped && distance(w)<=11 && Math.hypot(Boat.u,Boat.v)<=1.5;
}

export function wreckWatch(w,available) {
  const button=byId('wreck-timber');
  button.hidden=!available || !w || w.stripped || distance(w)>26;
  if(button.hidden){button.onclick=null;return;}
  setReadout(button,distance(w)>11?salvage('stripNear'):canStrip(w)?salvage('stripTake'):salvage('stripSlow'));
  button.disabled=w.busy || !canStrip(w);
  if(!button.onclick)button.onclick=async()=>{
    if(w.busy || !canStrip(w))return;
    w.busy=true;
    try{
      await Ledger.change(d=>{
        if(!canStrip(w))throw Error(salvage('stripOut'));
        if(provisionsRecord.slotsUsed(d.provisions)>=provisionsRecord.slotCap(Boat.ship))throw Error(salvage('stripFull'));
        d.provisions.firestarter++;
      },()=>{w.stripped=true;});
      toast(salvage('stripFound'));
    }catch(error){toast(error.message);}
    finally{w.busy=false;}
  };
}
