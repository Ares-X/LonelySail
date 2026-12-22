import { clamp, lerp, smooth } from '../core/math.js';

// The paths the swell takes over a surveyed shoal, all of them started side by side on the incoming edge of the survey
// and cut at equal steps of phase. Step j of every ray therefore lies on one crest line, and a crest passes from step to
// step at RAY_STEP seconds each. Coordinates are metres along and across the offshore swell from the site's centre.
const RAY_GAP = 1.5, RAY_STEP = .2;

// Phase in radians and the share of the offshore sea that arrives, at a place of the grid solveShoreField filled.
function readField(field, n, step, kDeep, along, across, out) {
  const px = clamp(along / step + .5 * n - .5, 0, n - 1.001), pz = clamp(across / step + .5 * n - .5, 0, n - 1.001);
  const i = Math.floor(px), j = Math.floor(pz), fx = px - i, fz = pz - j, p = 4 * (j * n + i), row = 4 * n;
  const at = c => lerp(lerp(field[p + c], field[p + c + 4], fx), lerp(field[p + c + row], field[p + c + row + 4], fx), fz);
  // The delay fades out at the rim of the survey, as it does where the sea is drawn (ShorePropagation.at).
  const u = along / (n * step) + .5, v = across / (n * step) + .5, edge = Math.min(u, v, 1 - u, 1 - v);
  out[0] = kDeep * along + at(0) * smooth(.035, .19, edge);
  out[1] = Math.min(1, at(1)) * at(3);
}

// depthAt(along, across): metres of water. A row of points a ray, each (along, across, depth, share of the sea). A ray that
// has come ashore stays at the waterline with no depth.
export function* traceShoreRays(depthAt, field, n, step, kDeep) {
  const span = n * step, omega = Math.sqrt(9.81 * kDeep), turn = omega * RAY_STEP;
  const count = Math.floor(.9 * span / RAY_GAP), start = -.48 * span, here = [0, 0], a = [0, 0], b = [0, 0];
  const read = (x, z, out) => readField(field, n, step, kDeep, x, z, out);
  // Long enough for the slowest crest to cross the survey twice over: the shoals hold it back by less than that.
  const steps = Math.ceil(2 * kDeep * span / turn), points = new Float32Array(4 * count * steps);
  read(start, 0, here);
  const first = here[0];
  let used = 0;
  for (let ray = 0; ray < count; ray++) {
    let x = start, z = (ray - .5 * (count - 1)) * RAY_GAP, ashore = false;
    for (let j = 0; j < steps; j++) {
      const depth = ashore ? 0 : Math.max(0, depthAt(x, z)), p = 4 * (ray * steps + j);
      if (depth <= 0 || x > .47 * span || Math.abs(z) > .47 * span) ashore = true;
      read(x, z, here);
      points[p] = x; points[p + 1] = z; points[p + 2] = ashore ? 0 : depth; points[p + 3] = here[1];
      if (ashore) continue;
      used = Math.max(used, j + 2);
      const e = step;
      read(x + e, z, a); read(x - e, z, b); const gx = (a[0] - b[0]) / (2 * e);
      read(x, z + e, a); read(x, z - e, b); const gz = (a[0] - b[0]) / (2 * e);
      // Aim at the phase of the next step, so errors of one step do not add up along the ray.
      const ahead = (first + (j + 1) * turn - here[0]) / Math.max(gx * gx + gz * gz, .25 * kDeep * kDeep);
      const reach = Math.hypot(gx, gz) * ahead, limit = Math.min(1, 3.2 / Math.max(reach, 1e-6));
      x += gx * ahead * limit; z += gz * ahead * limit;
    }
    yield;
  }
  return {count, steps, first, turn, points, used: Math.min(used, steps)};
}
export { RAY_GAP, RAY_STEP };
