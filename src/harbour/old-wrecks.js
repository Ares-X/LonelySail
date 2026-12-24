// The player's own lost boats, lying where the chart marks them, and what can still be got off them.
import { t } from '../i18n/language.js';
import { M4, TAU, inView } from '../core/math.js';
import { State, draw, setU } from '../render/gpu.js';
import { chartWreckName } from '../i18n/boatyard-card.js';
import { byId, setReadout, toast } from '../ui/dom.js';
import { Boat } from '../vessels/boat-state.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { originalYardText } from '../vessels/shipyard.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { buildWreckedShip, nameBoard, wreckPlan } from '../vessels/wrecked-ship.js';
import { Ledger } from '../storage/ledger.js';
import { wreckFinds as finds } from '../storage/account-records.js';
import { provisionsRecord } from '../storage/provisions-record.js';
import { S } from '../voyage/state.js';
import { Islands } from '../world/coastlines.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Treasury } from './treasury.js';

const word=(key,values)=>t('old-wrecks',key,values);
const sight=620, notice=170, reachSpeed=1.85;
const built=new Map(), boards=new Map();
const modelOf=ship=>{
  if(!built.has(ship))built.set(ship,buildWreckedShip(ship));
  return built.get(ship);
};
const boardOf=(ship,{name})=>{
  if(!boards.has(name))boards.set(name,nameBoard(ship,name));
  return boards.get(name);
};
const local=wreck=>[Globe.dx(wreck.x-Waves.originX),wreck.z-Waves.originZ];
const range=wreck=>Math.hypot(Globe.dx(wreck.x-Weather.absX()),wreck.z-Weather.absZ());
// The purse is a small share of what she was worth, whatever she carried.
const purseOf=wreck=>Math.round(Math.min(90,Math.max(12,.06*(wreck.totalValue || 0))));

export const OldWrecks={
  get nearest() {
    let best=null, least=Infinity;
    for(const wreck of Ledger.state?.navigation?.wrecks || []){
      const away=range(wreck);
      if(away<least){ least=away; best=wreck; }
    }
    return least<sight ? best : null;
  },
  // Nobody runs past her at a fast passage.
  get holdsPace() { const wreck=this.nearest; return !!wreck && wreck.salvaged.length<finds.length && range(wreck)<notice; },
  pose(wreck) {
    const ship=FLEET.find(item=>item.id===wreck.ship), plan=wreckPlan(ship), {keel}=modelOf(ship), [x,z]=local(wreck);
    const yaw=(Math.abs(wreck.x)*.7+Math.abs(wreck.z)*1.3)%TAU, bed=Islands.heightAt(x,z)-keel-.12*ship.depth;
    // In shoal water she sits on the bottom.
    if(bed>-plan.sink)return M4.trs([x,bed,z],yaw,plan.pitch,plan.roll);
    // Over deep water the timber holds her awash at one depth, crest or trough. Her weight tells in what she ignores:
    // she answers the slope of the sea under her whole length, never a short wave.
    const along=.42*ship.length, across=.25*ship.length, sn=Math.sin(yaw), cs=Math.cos(yaw);
    const bow=Waves.height(x+along*sn,z+along*cs), stern=Waves.height(x-along*sn,z-along*cs);
    const starboard=Waves.height(x+across*cs,z-across*sn), port=Waves.height(x-across*cs,z+across*sn);
    // A steep crest amidships goes through her instead of lifting her ends clear.
    const water=Math.min(.5*(bow+stern),.5*(starboard+port),Waves.height(x,z));
    return M4.trs([x,Math.max(bed,water-plan.sink),z],yaw,plan.pitch+.9*Math.atan2(stern-bow,2*along),
      plan.roll+.9*Math.atan2(starboard-port,2*across)+.018*Math.sin(.43*S.simT+yaw));
  },
  draw(P,vp) {
    const wreck=this.nearest;
    if(!wreck)return;
    const [x,z]=local(wreck), ship=FLEET.find(item=>item.id===wreck.ship);
    if(!inView(vp,x,z,ship.length,ship.length))return;
    const {hull,loot}=modelOf(ship), model=this.pose(wreck);
    setU(P,'uLanternOn',0); setU(P,'uWet',Math.max(.5,Boat.wet));
    setU(P,'uModel',model); draw(P,hull,State.opaque);
    for(const id of finds){
      if(wreck.salvaged.includes(id))continue;
      setU(P,'uModel',M4.mul(model,M4.trs(wreckPlan(ship).loot[id],0,0,0))); draw(P,id==='board' ? boardOf(ship,wreck) : loot[id],State.opaque);
    }
    setU(P,'uLanternOn',S.lanternOn); setU(P,'uWet',Boat.wet);
  },
  // The nearest thing still aboard her, and how the player's boat lies to it.
  approach(wreck) {
    const ship=FLEET.find(item=>item.id===wreck.ship), model=this.pose(wreck);
    let best=null;
    for(const id of finds){
      if(wreck.salvaged.includes(id))continue;
      const [x,,z]=M4.xform(model,wreckPlan(ship).loot[id]), dx=x-Boat.x, dz=z-Boat.z;
      const fore=dx*Math.sin(Boat.heading)+dz*Math.cos(Boat.heading), across=dx*Math.cos(Boat.heading)-dz*Math.sin(Boat.heading);
      const off=Math.hypot(Math.max(0,Math.abs(fore)-.42*Boat.ship.length),Math.max(0,Math.abs(across)-.5*Boat.ship.beam-Boat.ship.hullOffset));
      // Of two things in reach, the one abeam.
      const rank=off+.2*Math.abs(fore);
      if(!best || rank<best.rank)best={id,off,rank};
    }
    return best && {...best,inReach:best.off<=3.6,slow:Math.hypot(Boat.u,Boat.v)<=reachSpeed};
  },
  watch(available) {
    const button=this.button??=byId('old-wreck'), wreck=available ? this.nearest : null;
    const near=wreck && range(wreck)<notice && this.approach(wreck);
    button.hidden=!near;
    if(!near){ button.onclick=null; return; }
    const name=chartWreckName(wreck);
    setReadout(button,!near.inReach ? range(wreck)>55 ? word('ahead',{name}) : word('near-'+near.id,{name}) :
      near.slow ? word('take-'+near.id) : word('slow'));
    button.disabled=this.busy || !near.inReach || !near.slow;
    button.onclick=()=>this.salvage(wreck.id,near.id);
  },
  async salvage(id,find) {
    if(this.busy)return;
    this.busy=true;
    try{
      toast(await Ledger.change(draft=>{
        const wreck=draft.navigation.wrecks.find(item=>item.id===id), near=wreck && !wreck.salvaged.includes(find) && this.approach(wreck);
        if(!near || near.id!==find)throw Error(word('gone'));
        if(!near.inReach)throw Error(word('outOfReach'));
        if(!near.slow)throw Error(word('slow'));
        if(find==='crate'){
          if(provisionsRecord.slotsUsed(draft.provisions)>=provisionsRecord.slotCap(Boat.ship))throw Error(word('full'));
          draft.provisions.repairKit++;
        }
        const coins=purseOf(wreck);
        if(find==='purse')Treasury.post(draft,coins,originalYardText('shipLedgerRelic',{name:wreck.name}));
        if(find==='board')ShipHistory.note(draft,draft.fleet.active,'relic');
        wreck.salvaged.push(find);
        return word('got-'+find,{name:chartWreckName(wreck),coins});
      }));
    }catch(error){ toast(error.message); }
    finally{ this.busy=false; }
  }
};
