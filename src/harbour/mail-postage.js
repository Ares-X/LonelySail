import { Globe, HARBOURS, chartLeg } from '../world/geography.js';

const quotes=new Map();
export function quoteMailMinutes(origin) {
  if (quotes.has(origin)) return quotes.get(origin);
  const from=HARBOURS.find(p=>p.id===origin), to=HARBOURS.find(p=>p!==from);
  const course=Globe.passage(from.x,from.z,to.x,to.z);
  if (!course?.length) return null;
  let mark=from, meters=0;
  for (const next of course) {
    meters+=chartLeg(mark.x,mark.z,next.x,next.z).range;
    mark=next;
  }
  // Postal allowance on this coast: one sailing minute for 40 metres of
  // charted passage (an hour on the original 2.4 km crossing). Not a helmsman's ETA.
  const minutes=Math.round(meters/40);
  quotes.set(origin,minutes);
  return minutes;
}

// A letter already aboard was promised the time printed at the sending quay.
// Letters written before the time was recorded were all sold on a one-hour promise.
export const dueMailMinutes=cargo=>cargo.mailMinutes??60;
