import { TAU, lerp, smooth } from '../core/math.js';

// Species choose a motion strategy and its parameters; they never change the
// catalogue shape, which also drives feeding and surface contact.
const freeMotionProfiles = {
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
function windowGain({gain,window:[start,open,close,end]}, elapsed) {
  return gain*smooth(start,open,elapsed)*(1-smooth(close,end,elapsed));
}

// Free-pose adapter: sample the existing event clock. Repeated calls by the
// mesh and the water pass cannot advance a clock or move the fish or its jaw.
function applyFreeFishMotion(pose, state) {
  const profile=freeMotionProfiles[pose.species.id];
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

// The underwater silhouette can keep a species' stroke without changing its track,
// surface contacts, or the exact mesh submitted when it breaks the film.
const submergedStrokes = {
  'atlantic-mackerel': { hz:.22, cruise:.68, turn:1.08, accent:.23 },
  sardine: { hz:-.08, cruise:.91, turn:1.32, accent:.34 }
};
function writeSubmergedSchoolMotion(poses, offset, turn, id, source, surfaceDepth, time) {
  const profile=submergedStrokes[id];
  const phase=turn.swim%TAU, magnitude=turn.amplitude;
  const blend=profile ? smooth(surfaceDepth,surfaceDepth+.08,turn.depth) : 0;
  poses[offset]=turn.depth;
  poses[offset+1]=turn.roll;
  if (!blend) {
    poses[offset+2]=phase;
    poses[offset+3]=magnitude;
    return;
  }
  const effort=Math.max(source.boatAlarm||0,smooth(.18,.9,Math.abs(source.turnRate||0)));
  const stroke=(phase+TAU*profile.hz*time+profile.accent*effort*Math.sin(phase))%TAU;
  const strength=magnitude*lerp(profile.cruise,profile.turn,effort);
  // Blend the wave, not wrapped angles. Two matching silhouettes meet at the surface.
  const x=lerp(magnitude*Math.cos(phase),strength*Math.cos(stroke),blend);
  const y=lerp(magnitude*Math.sin(phase),strength*Math.sin(stroke),blend);
  poses[offset+2]=Math.atan2(y,x);
  poses[offset+3]=Math.hypot(x,y);
}

export { applyFreeFishMotion, writeSubmergedSchoolMotion };
