import { clamp, lerp, radiansPerDegree, smooth } from '../core/math.js';
import { drawingAngle } from '../vessels/boat-state.js';

// Flat-water trials with sweeps, auto sheets and pilot reefing. Each row gives the
// true-wind angle in degrees and settled speed (m/s) at each wind speed.
// Discrete headings keep a safe layline stable through small puffs.
const windScale=[2.2,4,7,11,15];
const polar={
  'sloop': [
    [40, 3.17, 3.46, 3.44, 2.87, 2.38],
    [45, 3.25, 3.57, 3.56, 2.98, 2.47],
    [50, 3.32, 3.67, 3.68, 3.10, 2.55],
    [53, 3.36, 3.73, 3.76, 3.17, 2.60],
    [58, 3.43, 3.82, 3.88, 3.29, 2.74],
    [61, 3.47, 3.88, 3.96, 3.36, 2.87],
    [64, 3.51, 3.93, 4.04, 3.44, 2.96],
    [67, 3.55, 3.99, 4.11, 3.52, 3.04],
  ],
  'junk': [
    [40, 3.40, 3.71, 3.66, 3.05, 2.55],
    [45, 3.48, 3.82, 3.79, 3.17, 2.65],
    [50, 3.56, 3.93, 3.92, 3.29, 2.74],
    [53, 3.60, 3.99, 4.00, 3.37, 2.79],
    [58, 3.68, 4.09, 4.13, 3.50, 3.00],
    [61, 3.72, 4.15, 4.21, 3.58, 3.12],
    [64, 3.77, 4.21, 4.29, 3.66, 3.21],
    [67, 3.81, 4.27, 4.37, 3.74, 3.29],
  ],
  'catamaran': [
    [40, 4.75, 5.07, 4.85, 4.03, 3.59],
    [45, 4.85, 5.21, 5.02, 4.19, 3.73],
    [50, 4.96, 5.36, 5.19, 4.36, 3.86],
    [53, 5.02, 5.44, 5.30, 4.46, 3.93],
    [58, 5.12, 5.59, 5.47, 4.64, 4.06],
    [61, 5.18, 5.67, 5.58, 4.75, 4.13],
    [64, 5.23, 5.75, 5.68, 4.86, 4.26],
    [67, 5.29, 5.83, 5.79, 4.97, 4.37],
  ],
  'corsair': [
    [45, 3.90, 4.25, 4.16, 3.47, 2.96],
    [50, 3.99, 4.37, 4.30, 3.62, 3.12],
    [55, 4.07, 4.49, 4.46, 3.76, 3.54],
    [60, 4.15, 4.61, 4.61, 3.91, 3.74],
    [64, 4.22, 4.69, 4.74, 4.04, 3.85],
    [67, 4.26, 4.76, 4.83, 4.13, 3.93],
    [70, 4.31, 4.82, 4.92, 4.23, 3.99],
    [72, 4.34, 4.86, 4.98, 4.29, 4.04],
    [76, 4.40, 4.95, 5.10, 4.43, 4.11],
  ],
  'black-pearl': [
    [45, 5.92, 6.22, 5.85, 4.88, 4.51],
    [50, 6.05, 6.39, 6.06, 5.08, 4.67],
    [55, 6.18, 6.57, 6.26, 5.29, 4.98],
    [60, 6.31, 6.74, 6.48, 5.50, 5.37],
    [64, 6.40, 6.88, 6.66, 5.68, 5.55],
    [67, 6.48, 6.99, 6.80, 5.82, 5.64],
    [70, 6.55, 7.09, 6.94, 5.96, 5.74],
    [72, 6.59, 7.16, 7.03, 6.05, 5.80],
    [76, 6.68, 7.29, 7.22, 6.24, 5.90],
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
    const speed=lerp(row[i],row[i+1],blend);
    const apparent=Math.atan2(wind*Math.sin(a),wind*Math.cos(a)+speed);
    // Sweeps keep steerage even when the boat outruns a light breeze.
    // Split the pointing allowance between true and apparent wind; a
    // canvas-only limit would reject every track in the lightest airs.
    if((a+apparent)*.5<limit) continue;
    // Once the mark can be laid, steer directly. A faster reach past
    // it would cost an extra turn to get back onto the same track.
    if(Math.abs(offset)>=a) return a;
    const madeGood=speed*Math.cos(a-Math.abs(offset));
    if(madeGood>best) { best=madeGood; course=row[0]; }
  }
  return course*radiansPerDegree;
}
