import { clamp, lerp, radiansPerDegree, smooth } from '../core/math.js';
import { drawingAngle } from '../vessels/boat-state.js';

// Flat-water trials, auto sheets and pilot reefing. Each row gives the
// true-wind angle in degrees and settled speed (m/s) at each wind speed.
// Discrete headings keep a safe layline stable through small puffs.
const windScale=[2.2,4,7,11,15];
const polar={
  'sloop': [
    [53, 0.62, 1.20, 2.06, 2.48, 2.44],
    [58, 0.68, 1.32, 2.25, 2.73, 2.74],
    [61, 0.71, 1.38, 2.35, 2.84, 2.87],
    [64, 0.74, 1.44, 2.45, 2.93, 2.96],
    [67, 0.77, 1.49, 2.54, 3.01, 3.04],
  ],
  'junk': [
    [53, 0.66, 1.28, 2.23, 2.70, 2.70],
    [58, 0.73, 1.41, 2.44, 2.96, 3.00],
    [61, 0.76, 1.47, 2.55, 3.07, 3.12],
    [64, 0.79, 1.53, 2.65, 3.16, 3.21],
    [67, 0.82, 1.58, 2.75, 3.24, 3.29],
  ],
  'catamaran': [
    [53, 0.78, 1.52, 2.67, 3.30, 3.54],
    [58, 0.86, 1.66, 2.92, 3.61, 3.91],
    [61, 0.90, 1.74, 3.06, 3.78, 4.11],
    [64, 0.94, 1.81, 3.18, 3.94, 4.26],
    [67, 0.97, 1.87, 3.29, 4.10, 4.37],
  ],
  'corsair': [
    [60, 0.92, 1.73, 2.94, 3.57, 3.76],
    [64, 0.98, 1.87, 3.16, 3.71, 3.87],
    [67, 1.03, 1.95, 3.29, 3.79, 3.94],
    [70, 1.05, 2.01, 3.39, 3.86, 4.00],
    [72, 1.06, 2.05, 3.43, 3.90, 4.04],
    [76, 1.11, 2.09, 3.50, 3.98, 4.11],
  ],
  'black-pearl': [
    [60, 1.31, 2.42, 3.95, 4.75, 5.33],
    [64, 1.43, 2.63, 4.29, 5.07, 5.52],
    [67, 1.51, 2.78, 4.51, 5.25, 5.62],
    [70, 1.58, 2.90, 4.72, 5.39, 5.72],
    [72, 1.61, 2.98, 4.84, 5.46, 5.78],
    [76, 1.68, 3.11, 5.06, 5.60, 5.88],
  ],
};

// Compare like-for-like steady tracks. Using the instantaneous speed here
// makes the helmsman pinch as she slows, then bear off again as she fills.
export function beatAngle(ship, wind, offset, swell) {
  const rows=polar[ship.id];
  let i=1;
  while(i<windScale.length-1 && wind>windScale[i]) i++;
  const blend=clamp((wind-windScale[i-1])/(windScale[i]-windScale[i-1]),0,1);
  // In a steep sea leave room for the bow to yaw. A fully braced
  // square sail develops peak lift at .32 rad incidence.
  const margin=smooth(0,ship.length*.12,swell);
  const limit=drawingAngle(ship)+margin*(ship.squareRig ? .15 : .12);
  let best=-Infinity, course=rows.at(-1)[0];
  for(const row of rows) {
    const a=row[0]*radiansPerDegree;
    const speed=lerp(row[i],row[i+1],blend)*Math.min(1,wind/windScale[0]);
    const apparent=Math.atan2(wind*Math.sin(a),wind*Math.cos(a)+speed);
    if(apparent<limit) continue;
    // Once the mark can be laid, steer directly. A faster reach past
    // it would cost an extra turn to get back onto the same track.
    if(Math.abs(offset)>=a) return a;
    const madeGood=speed*Math.cos(a-Math.abs(offset));
    if(madeGood>best) { best=madeGood; course=row[0]; }
  }
  return course*radiansPerDegree;
}
