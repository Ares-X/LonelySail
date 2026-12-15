// This is the post-deform mesh the renderer consumes when this rod step is presented.
// Positions are 15 ordered, already-transformed caudal vertices relative to the wave origin.
function sampleRailCaudal(previous, frame, fish, rail, simT, dt, waves, globe) {
  if (!frame || frame.fish !== fish || frame.rail !== rail || frame.simT !== simT ||
      frame.continuity == null || frame.xyz?.length !== 45) return null;
  const {xyz, continuity} = frame, {originX, originZ} = waves;
  const bands = waves.prepareHeightBands();
  const sample = previous ?? {points:new Float64Array(45)};
  const {points} = sample;
  const consecutive = previous && previous.fish === fish && previous.rail === rail &&
    previous.continuity === continuity && Math.abs(simT - previous.simT - dt) < 1e-7;
  const shiftX = consecutive ? globe.dx(previous.originX - originX) : 0;
  const shiftZ = consecutive ? previous.originZ - originZ : 0;
  let first = 1, hit = -1, beforeX, beforeZ;
  for (let i = 0; i < points.length; i += 3) {
    const x = xyz[i], y = xyz[i + 1], z = xyz[i + 2];
    const gap = y - waves.height(x, z, null, bands);
    const before = points[i + 2];
    if (consecutive && before >= 0 && gap < 0) {
      const fraction = before / (before - gap);
      if (fraction < first) {
        first = fraction; hit = i;
        beforeX = points[i]; beforeZ = points[i + 1];
      }
    }
    points[i] = x; points[i + 1] = z; points[i + 2] = gap;
  }
  // Interpolate only the winning crossing, after every slot has been sampled.
  let ringAt;
  if (hit >= 0) {
    const prevX = beforeX + shiftX, prevZ = beforeZ + shiftZ;
    ringAt = [prevX + first * globe.dx(xyz[hit] - prevX), prevZ + first * (xyz[hit + 2] - prevZ)];
  }
  return Object.assign(sample,{fish,rail,simT,continuity,originX,originZ,ringAt});
}

export { sampleRailCaudal };
