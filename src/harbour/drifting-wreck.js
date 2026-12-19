import { serviceWord as word } from '../i18n/harbour-services.js';
const salvage=key=>word('salvage.'+key);

import { M4 } from '../core/math.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { FreeSeaEncounters } from '../voyage/aboard.js';
import { Boat } from '../vessels/boat-state.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { addFleetHull } from '../vessels/hull-geometry.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Ledger } from '../storage/ledger.js';
import { provisionsRecord } from '../storage/provisions-record.js';
import { draw, State, setU } from '../render/gpu.js';

function wreckHull(){
  const b=new MeshBuilder(), wood=[.24,.136,.064], tar=[.055,.05,.047], white=[.84,.79,.62];
  addFleetHull(b,{length:9,beam:3,depth:1.24,sternTaper:.42},0,
    {side:wood,sideAlt:[.17,.10,.06],bottom:tar,deck:[.26,.19,.13],deckAlt:wood});
  b.cyl([0,.64,.7],[1.9,5.13,2],.16,.072,10,wood,15,true);
  for(let i=0;i<5;i++){
    const x=1.84+.026*i;
    b.cyl([x,5.11,2],[x+.09,5.24+.14*Math.sin(i*4),2.06],.03,.004,5,white,15);
  }
  b.cyl([.37,4.43,1.84],[3.24,3.35,1.86],.083,.04,8,wood,15,true);
  b.cord([[1.81,4.91,1.94],[.45,2.1,-1.7],[-1,.89,-3.5]],.022,.46);
  b.cord([[3.24,3.35,1.86],[3.33,1.56,1.81],[3.02,.54,1.68]],.02,.36);
  for(const z of [-3.6,-2.8,-2,-1.2,-.4]){
    const x=-1.36+.025*z*z;
    b.cyl([x,.69,z],[x-.09,1.12+.16*Math.sin(9*z),z+.03],.061,.042,7,wood,15,true);
  }
  b.box(-1.42,1.02,-3.74,-1.27,1.13,-1.25,wood,15);
  // White paint on the transom board spells the wreck’s original name, Sanchuan.
  b.box(-.82,.56,-4.58,.82,1.22,-4.44,[.104,.065,.033],15);
  for(const y of [.58,1.2])b.box(-.86,y-.026,-4.59,.86,y+.026,-4.5,wood,15);
  const stroke=(x,y,u,v)=>b.cyl([x,y,-4.593],[u,v,-4.593],.024,.035,6,white,0,true);
  stroke(.55,1.06,.17,1.08);stroke(.51,.90,.22,.92);stroke(.62,.71,.11,.72);
  stroke(-.18,1.09,-.19,.87);stroke(-.19,.87,-.11,.69);
  stroke(-.36,1.04,-.36,.75);stroke(-.56,1.1,-.57,.68);
  for(const x of [-.73,.73])b.cyl([x,.9,-4.58],[x,.9,-4.61],.026,.02,6,tar,0,true);
  for(const [x,y] of [[1,4.19],[1.39,4.05]]){
    const leg=[.14,.09,.042];
    for(const dx of [-.05,.05])b.cyl([x+dx,y,1.84],[x+dx,y+.13,1.84],.012,.012,5,leg,0);
    b.cyl([x,y+.15,1.61],[x,y+.19,1.96],.023,.095,9,white,0,true);
    b.cyl([x,y+.205,1.56],[x,y+.23,1.89],.021,.068,8,tar,0,true);
    b.cyl([x,y+.17,1.94],[x,y+.31,2],.082,.061,9,white,0,true);
    b.cyl([x,y+.286,2],[x,y+.27,2.17],.026,.004,5,[.91,.46,.09],0);
  }
  return b.build();
}

let hull;
export function drawWreck(P,w){
  hull??=wreckHull();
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
