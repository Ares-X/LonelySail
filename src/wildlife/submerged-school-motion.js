import { TAU, lerp, smooth } from '../core/math.js';

// The underwater silhouette can keep a species' stroke without changing its track,
// surface contacts, or the exact mesh submitted when it breaks the film.
const submergedStrokes = {
  'atlantic-mackerel': { hz:.22, cruise:.68, turn:1.08, accent:.23 },
  sardine: { hz:-.08, cruise:.91, turn:1.32, accent:.34 }
};
export function writeSubmergedSchoolMotion(poses, offset, turn, id, source, surfaceDepth, time) {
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
