import { Globe, HARBOURS } from '../world/geography.js';

// A trip counts once she has been this many metres from the port she left.
export const tripsPerSeason=4, tripRange=800;

export function harbourTrip(account) {
  return account.navigation.tradeTrip ?? {count:0,origin:HARBOURS.some(({id})=>id===account.navigation.berth) ? account.navigation.berth : 'home',away:false};
}

// A real return to harbour advances the season, even without a cargo or sale.
export function advanceHarbourTrip(trip,x,z,berth) {
  const origin=HARBOURS.find(port=>port.id===trip.origin);
  const away=trip.away || Math.hypot(Globe.dx(x-origin.x),z-origin.z)>tripRange;
  if (berth && (away || berth!==trip.origin))
    return {count:trip.count+Number(away),origin:berth,away:false};
  return away===trip.away ? trip : {...trip,away};
}
