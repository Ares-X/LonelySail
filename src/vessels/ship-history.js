import { harbourAt } from '../harbour/port.js';
import { shipHistoryRecord } from '../storage/account-records.js';
import { SeaRegions } from '../world/geography.js';
import { Weather } from '../world/weather.js';
import { standardFit } from './fleet-catalog.js';

// The work that settles into a hull, and how much of it that takes.
const habits={shoal:['shoal',2000], seas:['crests',10], cargo:['deliveries',6], passage:['metres',60000]};
const temperLimit=2;

/* What each hull has been through, kept with her fit so that it leaves with her. Every call
   writes into the caller's ledger draft. */
export const ShipHistory={
  of(draft,ship) {
    const fit=draft.shipyard[ship]??={...standardFit};
    return fit.history??=shipHistoryRecord.fresh();
  },
  // The journal's own count of days.
  day:draft=>(draft.logbook.days?.length || 0)+1,
  // A harbour, a named sea, or null on uncharted water.
  water:(x=Weather.absX(),z=Weather.absZ())=>SeaRegions.at(x,z)?.name ?? null,
  note(draft,ship,kind,{water=harbourAt()?.name ?? this.water(),cargo}={}) {
    const {notes}=this.of(draft,ship), day=this.day(draft), last=notes.at(-1);
    if (last?.kind===kind && last.day===day && last.water===water && last.cargo===cargo) return;
    notes.push({kind,day,water,...(cargo && {cargo})});
    if (notes.length>shipHistoryRecord.noteLimit) notes.shift();
  },
  // She stays where she went down, and her accounts close with her.
  lost(draft,wreck,history) {
    const {wrecks}=draft.navigation;
    wrecks.push({day:this.day(draft),...wreck,salvaged:[],history:history ?? null});
    if (wrecks.length>24) wrecks.shift();
  },
  // One leg under way, with the seas that struck on it. Returns the temper it finished, if any.
  sail(draft,ship,{metres,shoal,height,crests}) {
    const history=this.of(draft,ship), day=this.day(draft), water=this.water();
    history.metres+=metres;
    if (shoal) history.shoal+=metres;
    history.crests+=crests.length;
    const highest=Math.round(10*Math.max(height,...crests))/10;
    if (highest>(history.wave?.height ?? 0)) history.wave={height:highest,day,water};
    if (water && !history.seas.some(sea=>sea.water===water)) history.seas.push({water,day});
    const {tempers}=history;
    const grown=tempers.length<temperLimit && Object.keys(habits).find(id=>!tempers.includes(id) && history[habits[id][0]]>=habits[id][1]);
    if (grown) tempers.push(grown);
    return grown || null;
  }
};
