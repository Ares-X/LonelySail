// The lookout names one storm crest within 13 s. A crest already at the hull
// comes first; otherwise the highest one, and the sooner of two equal crests.
// Two wave trains cross in a storm sea: a low crest just ahead must not hide
// a higher one close behind it, or the higher crest arrives with no warning.
export function readStormCrest(result,found,id,dx,dz,crest,reach,speed,height) {
  const seconds=Math.max(0,crest-reach)/Math.max(.8,speed);
  const impact=crest>=-2 && crest<=reach;
  if (crest<-2 || seconds>13) return found;
  if (found && (result.impact!==impact ? result.impact :
    result.height>height || (result.height===height && result.seconds<=seconds))) return true;
  Object.assign(result,{id,bearing:Math.atan2(-dx,-dz),seconds,height,impact});
  return true;
}
