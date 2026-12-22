import { fishingSpecies } from '../fishing/species.js';
import { mulberry32 } from '../core/math.js';

// Each trading season a regular at either port asks for one fish that only feeds in its own
// water, hour and weather. The asks move outward as the skipper keeps coming home.
const reach=[['coast','cloud-mirror'],['offshore','rose-swell'],['star-tide','flying-fish','squall-passage'],
  ['lantern-gyre','verdant-atoll'],['polar-drift','south-coral','copper-current','roaring-westerlies']];
const bonuses={uncommon:26, rare:48}, trophyBonus=40, distanceBonus=14;

export function wantedFish(season,portId) {
  const tier=Math.min(season,reach.length-1), grounds=reach[tier];
  // The first asks stay within what the starting rod can land.
  const pool=fishingSpecies.filter(fish=>fish.rarity!=='common' && (tier>1 || !fish.trophy) &&
    grounds.some(id=>fish.grounds[id]));
  const roll=mulberry32(season*7919+(portId==='home' ? 11 : 523)), fish=pool[Math.floor(roll()*pool.length)];
  const ground=grounds.filter(id=>fish.grounds[id]).sort((a,b)=>fish.grounds[b]-fish.grounds[a])[0];
  return {season,species:fish.id,ground,bonus:bonuses[fish.rarity]+(fish.trophy ? trophyBonus : 0)+distanceBonus*tier};
}
