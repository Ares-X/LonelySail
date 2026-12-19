import { noGoAngle } from '../vessels/boat-state.js';
import { angWrap } from '../core/math.js';

// Two seconds to take the helm, then allow for the bow to come round. With the
// ordinary helm keys a 7 m sloop going 3.2 m/s took about 9 s after the key
// press to turn into a 97 degree sea. Less way means less flow over the blade.
// Use the hull's own helm and yaw response; these are estimates, not helm inputs.
export function crestNotice({ship,heading,u,tw},bearing) {
  const way=Math.min(1,Math.abs(u)/ship.hullSpeed);
  const turnRate=(.12+.06*way)*ship.helm/Math.sqrt(ship.inertia*ship.length/7);
  const turn=angWrap(bearing-heading), arc=Math.abs(turn);
  // When the bow crosses the wind the sail stops driving and the rudder
  // loses most of its flow. Count just the part of this turn spent in irons.
  let luff=0;
  if (tw && Math.hypot(...tw)>.6) {
    const upwind=angWrap(Math.atan2(-tw[0],-tw[1])-heading-turn*.5);
    const limit=noGoAngle(ship);
    luff=Math.max(0,Math.min(arc*.5,upwind+limit)-Math.max(-arc*.5,upwind-limit));
  }
  return 2+(arc+1.25*luff)/turnRate;
}

// The lookout normally names one storm crest within 13 s. A crest already at the hull
// comes first; otherwise the highest one, and the sooner of two equal crests.
// Two wave trains cross in a storm sea: a low crest just ahead must not hide
// a higher one close behind it, or the higher crest arrives with no warning.
export function readStormCrest(result,found,id,dx,dz,crest,reach,speed,height,boat,minimum,forecast,watch) {
  const seconds=Math.max(0,crest-reach)/Math.max(.8,speed);
  const impact=crest>=-2 && crest<=reach;
  const bearing=Math.atan2(-dx,-dz), required=crestNotice(boat,bearing);
  // A fast watch scans before the normal turn window. Estimate the
  // earliest arrival with the bow already turned into the oncoming sea.
  const lead=watch?.fast ? 15 : 0;
  const earliest=(crest-2-boat.ship.length*.39)/Math.max(speed,watch?.closing || 0);
  if (crest<-2 || (seconds>Math.max(13,required+.5) && (!lead || earliest>lead+1))) return found;
  // A growing wave may only reach the dangerous height after the helm
  // must turn. At contact use only the height in the actual water.
  if (height<minimum) {
    if (impact) return found;
    height=forecast(seconds);
    if (height<minimum) return found;
  }
  if (found && (result.impact!==impact ? result.impact :
    result.height>height || (result.height===height && result.seconds<=seconds))) return true;
  Object.assign(result,{id,bearing,distance:crest,seconds,height,impact,required:Math.max(required,lead)});
  return true;
}
