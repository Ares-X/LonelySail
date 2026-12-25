import { fitted, northernTowers } from '../world/northern-lighthouse-sites.js';

// Stores for a tower that burns again. They are bought outright and earn no freight. One consignment goes to one tower and
// holds a lot for each job there. A lot is lashed down, lost and used as one piece; the last one loaded goes over first.
export const towerStores='tower-stores';
export const storesTower=cargo=>northernTowers.find(({sea})=>sea===cargo.destination);
export const storesLots=cargo=>cargo.parts.slice(0,cargo.parts.length-(cargo.lost || 0))
  .map(id=>storesTower(cargo).fittings.find(lot=>lot.id===id));
export const storesKg=cargo=>storesLots(cargo).reduce((kg,lot)=>kg+lot.kg,0);

// What a burning tower still wants, less what is already on its way there.
const wanted=(tower,story,cargo)=>!tower.fittings || !story.facts[tower.relight] ? [] :
  tower.fittings.filter(({id})=>!fitted(tower,id,story) && !cargo?.parts.includes(id));

// The lots a port can sell this captain now. A hold with a consignment in it only takes more for the same tower.
export function storesOnOffer(account,cargo=account.freight.cargo) {
  if (cargo && cargo.kind!==towerStores) return [];
  return northernTowers.filter(({sea})=>!cargo || sea===cargo.destination)
    .flatMap(tower=>wanted(tower,account.story,cargo).map(lot=>({tower,lot})));
}

export const validStores=({destination,parts,lost=0})=>{
  const lots=northernTowers.find(({sea})=>sea===destination)?.fittings;
  return !!lots && Array.isArray(parts) && lost<parts.length && new Set(parts).size===parts.length &&
    parts.every(part=>lots.some(({id})=>id===part));
};
