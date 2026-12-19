import placesEn from './world-places.en.js';
import placesZh from './world-places.zh.js';
import portsEn from './port-office.en.js';
import portsZh from './port-office.zh.js';
import fishingEn from './fishing-journal.en.js';
import fishingZh from './fishing-journal.zh.js';

// Only the visible name changes. Ports and fishing grounds already have agreed
// names; a mark from a contract or another chart may carry its own name.
export function chartedPlaceName(place,language=globalThis.document?.documentElement?.dataset?.gameLanguage) {
  if (language==='zh') return place.name;
  const {id,name}=place;
  if (place.kind==='harbour' && (id==='home' || id==='cape') && portsZh[id]===name)
    return portsEn[id];
  if (place.kind==='sea') {
    const key='ground.'+id;
    return fishingZh[key]===name && Object.hasOwn(fishingEn,key) ? fishingEn[key] : name;
  }
  const key=place.landGroup==='basalt-chain' ? place.landGroup : id;
  return Object.hasOwn(placesEn,key) && placesZh[key]===name ? placesEn[key] : name;
}
