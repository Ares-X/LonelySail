import { TAU, lerp, smooth } from '../core/math.js';

// Species choose a motion strategy and its parameters; they never change the
// catalogue shape, which also drives feeding and surface contact.
const motionProfiles = {
  bluefin: {
    state:'patrol', family:'axial', cadenceHz:.98, glideTime:.42
  },
  yellowfin: {
    state:'patrol', family:'axial', cadenceHz:1.15, glideTime:.50
  },
  albacore: {
    state:'patrol', family:'axial', cadenceHz:1.28, glideTime:.38
  },
  skipjack: {
    state:'patrol', family:'axial', cadenceHz:1.52, glideTime:.31
  },
  'striped-eel-catfish': {
    state:'escape', family:'continuous', neutral:.14,
    stroke:{ gain:.125, window:[.035,.22,.55,1.03] },
    coast:{ gain:.092, window:[.50,1.20,1.82,2.17] }
  }
};
// The rod's existing strike gesture also carries the pursuing fish's visual effort.
function strikeGesture(elapsed) {
  return 1-smooth(.04,.46,elapsed);
}
function windowGain({gain,window:[start,open,close,end]}, elapsed) {
  return gain*smooth(start,open,elapsed)*(1-smooth(close,end,elapsed));
}

// Sample the existing event clock without moving the fish or advancing its
// phase. A strike on the same axial fish carries the last visible effort.
function applyFishMotion(species, pose, state) {
  const profile=motionProfiles[species.id];
  if (state.kind==='strike') {
    if (profile?.family==='axial') pose.amplitude=lerp(pose.amplitude,state.effort,state.blend);
    return pose;
  }
  if (profile?.state!==state.kind) return pose;

  if (profile.family==='axial') {
    const { elapsed, crest, riseRate, forwardRate, seed }=state;
    const descent=Math.max(0,elapsed-crest), fade=profile.glideTime;
    const beats=profile.cadenceHz*(Math.min(elapsed,crest)-fade*Math.expm1(-descent/fade));
    pose.pitch=-Math.atan2(riseRate,forwardRate);
    pose.swim=seed+TAU*beats;
  } else if (profile.family==='continuous') {
    // The same amplitude is read by the existing body-and-fin membrane wave
    // and by the water shadow. Do not treat the membrane as a separate tail fan.
    pose.amplitude=profile.neutral+windowGain(profile.stroke,state.elapsed)-windowGain(profile.coast,state.elapsed);
  }
  return pose;
}

export { applyFishMotion, strikeGesture };
