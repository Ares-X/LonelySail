import { TAU, lerp, smooth } from '../../core/math.js';
import { State, beginPass, draw, endPass, makeMesh, program, setU, targetFormat, vertexLayout } from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { Sky } from '../../world/sky.js';
import { Waves } from '../../world/waves.js';
import { Weather } from '../../world/weather.js';
import { Islands } from '../../world/coastlines.js';
import { distantSeaWeights } from '../../world/geography.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';

// The net of light the sun draws on a shallow bed. A sheet of rays goes down through a small sea of ripples onto a
// repeating tile, once for each of three depths: the deeper the bed, the longer the ripples that focus there and the
// wider the meshes. The tiles' sides in metres; ocean.frag.wgsl (sunNet) reads the same three.
const tiles = [4.6, 9.7, 21], cells = 224, margin = .08, trains = 14;
const cast = program(WGSL['sun-net'], 'sun net');
export const sunNetPipelines = format => [[cast, targetFormat([format]), vertexLayout([{loc:0, size:2}]), State.additive]];

// Whole numbers of waves across the tile, from 5 to 22, spread about one heading.
const scatter = i => { const v = Math.sin(i*127.1 + 11.7)*43758.5453; return v - Math.floor(v); };
const waves = Array.from({length:trains}, (_, i) => {
  const count = 5*(22/5)**((i + .5)/trains), way = .6 + (scatter(i) - .5)*Math.PI;
  const x = Math.round(Math.cos(way)*count), z = Math.round(Math.sin(way)*count);
  return {x, z, count:Math.hypot(x, z), phase:TAU*scatter(i + 40)};
});
const settings = new Float32Array(4*trains*tiles.length);
let sheet = null;
function raySheet() {
  const n = cells + 1, points = new Float32Array(2*n*n), index = new Uint16Array(6*cells*cells);
  const at = i => i/cells*(1 + 2*margin) - margin;
  let v = 0, k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { points[v++] = at(i); points[v++] = at(j); }
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
    const a = j*n + i, b = a + n;
    for (const corner of [a, b, a + 1, a + 1, b, b + 1]) index[k++] = corner;
  }
  return makeMesh([{loc:0, size:2, data:points}], index);
}
// The net blurs into even light 150 m from the eye (ocean.frag.wgsl), so only the coasts within that reach need it.
// The open lagoon is one wide shallow (the third far sea region).
const inSight = () => Sky.sunDir[1] > 0 && (distantSeaWeights[2] > 0 || Islands.active.some(I =>
  Math.hypot(I.x - Waves.originX - Cam.pos[0], I.z - Waves.originZ - Cam.pos[2]) < 1.7*I.R + 150));
// Call outside a pass, before the sea is drawn.
export function castSunNet(target) {
  if (!inSight()) return;
  // Every train bends the light equally; focus is their curvature together, and 1 brings the first folds. In a calm the
  // ripples are flatter and gather only part of the light.
  const focus = .92*lerp(.62, 1, smooth(.4, 3.6, Weather.cur.wind))/Math.sqrt(trains/2);
  tiles.forEach((metres, n) => waves.forEach(({x, z, count, phase}, i) => {
    // A quarter turn between the nets keeps their crests from running together.
    const [a, b] = [[x, z], [-z, x], [-x, -z]][n], k = TAU*count, pace = Math.sqrt(9.81*k/metres);
    settings.set([TAU*a, TAU*b, (phase - pace*S.simT)%TAU, focus/(k*k)], 4*(n*trains + i));
  }));
  setU(cast, 'uTrain', settings);
  const texels = target.width*target.height;
  setU(cast, 'uSheet', [texels, .5*((1 + 2*margin)/cells)**2*texels]);
  beginPass(target, {clear:[0, 0, 0, 0], label:'sun net'});
  draw(cast, sheet ??= raySheet(), State.additive, 0, undefined, tiles.length);
  endPass();
}
