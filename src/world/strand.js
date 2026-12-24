import sceneLabels from '../core/scene-identifiers.js';
import { bindTexture, makeTexture, setU, writeTexture } from '../render/gpu.js';
import { Globe } from './geography.js';
import { Islands, strandBed } from './coastlines.js';
import { Tide } from './tide.js';
import { TAU, clamp, mix3, smooth } from '../core/math.js';
import { Waves } from './waves.js';

// The bed and the sand around the eye, from which the land and the sea both shade the water's edge (strand.wgsl). Each of
// two maps repeats every SIZE texels, so sailing on replaces only the blocks that come into reach. A texel holds the
// height of the bed, how much of a sandy strand it is, and the red and blue of its dry sand, in that proportion.
const SIZE = 256, BLOCK = 16, ACROSS = SIZE/BLOCK, REACH = 7;
const maps = [1, 6].map(metres => ({metres, held:new Array(ACROSS**2).fill(''), ready:0}));
// The shader (strandAt) lets a map go between these distances from the eye, in texels.
const strandReach = [80, 104];
const uniforms = new Float32Array(12);
const cell = new Float32Array(4*BLOCK**2), DEEP = -40;
let texture = null;

// How much sand a coast keeps on its gentle shores, and what sand it is. Basalt, ice, silt, reefs and the worn capes keep none.
const bare = new Set(['arch', 'needles', 'lighthouse', 'setsail']);
function strandSand(I) {
  if (I.type === 3 || I.iceCap || I.glacier || I.silt || I.outerSkerry || bare.has(I.kind)) return null;
  if (I.kind === 'pines') return [.214, .152, .095];
  if (I.grove) return [.54, .5, .345];
  if (I.sandCay) return [.56, .485, .315];
  return mix3([.32, .3, .27], [.74, .67, .51], I.warm);
}

function survey(map, column, row) {
  const {metres} = map, side = BLOCK*metres, x0 = column*side, z0 = row*side;
  const near = Islands.active.filter(I => Math.hypot(Globe.dx(I.x - x0 - side/2), I.z - z0 - side/2) < 1.7*I.R + side);
  if (!near.length) { for (let k = 0; k < cell.length; k += 4) { cell[k] = DEEP; cell[k + 1] = cell[k + 2] = cell[k + 3] = 0; } return; }
  const sands = near.map(strandSand);
  for (let j = 0, k = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++, k += 4) {
    const x = x0 + (i + .5)*metres, z = z0 + (j + .5)*metres;
    let height = DEEP, on = 0;
    near.forEach((I, n) => { const h = strandBed(I, Globe.dx(x - I.x), z - I.z); if (h > height) { height = h; on = n; } });
    const sand = sands[on];
    let sandy = sand ? 1 - smooth(3.5, 5, height) : 0;
    if (sandy && height > -3) {
      // Sand does not lie on a steep face.
      const I = near[on], dx = Globe.dx(x - I.x), dz = z - I.z, e = Math.max(metres, 2);
      const slope = Math.hypot(strandBed(I, dx + e, dz) - height, strandBed(I, dx, dz + e) - height)/e;
      sandy *= 1 - smooth(.2, .38, slope)*smooth(-3, -1.5, height);
    }
    cell[k] = height; cell[k + 1] = sandy; cell[k + 2] = sandy && sandy*sand[0]; cell[k + 3] = sandy && sandy*sand[2];
  }
}
const slot = i => (i%ACROSS + ACROSS)%ACROSS;

export const Strand = {
  // Fill in what has come within reach of the eye, the nearest first, for a few milliseconds a frame. A map is not used
  // until all of it is there; at first sight and after a leap it is filled at once, behind the loading card or the cut.
  survey(eye) {
    const ax = eye[0] + Waves.originX, az = eye[2] + Waves.originZ, end = performance.now() + 2.5;
    // The noise that breaks up the edge repeats only here.
    uniforms.set([Waves.originX%4096, Waves.originZ%4096], 8);
    maps.forEach((map, layer) => {
      const side = BLOCK*map.metres, column = Math.floor(ax/side), row = Math.floor(az/side), missing = [];
      for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) {
        const key = (column + i) + ',' + (row + j), at = slot(row + j)*ACROSS + slot(column + i);
        if (map.held[at] !== key) missing.push({key, at, i:column + i, j:row + j, near:Math.hypot(i, j)});
      }
      const leap = missing.length > REACH*(2*REACH + 1);
      missing.sort((a, b) => a.near - b.near);
      let within = Infinity;
      for (const m of missing) {
        if (!leap && performance.now() > end) { within = m.near; break; }
        texture ||= makeTexture({label:sceneLabels['strand-soundings'], size:[SIZE, SIZE, maps.length], format:'rgba16float', view:'2d-array',
          filter:{magFilter:'linear', minFilter:'linear', addressModeU:'repeat', addressModeV:'repeat'}});
        survey(map, m.i, m.j);
        writeTexture(texture, new Float16Array(cell), [BLOCK, BLOCK, 1], [slot(m.i)*BLOCK, slot(m.j)*BLOCK, layer]);
        map.held[m.at] = m.key;
      }
      map.ready = within > strandReach[1]/BLOCK + 1.5 ? 1 : 0;
      const span = SIZE*map.metres;
      uniforms.set([Waves.originX%span, Waves.originZ%span, 1/span, map.ready], 4*layer);
    });
  },
  bind(P) {
    bindTexture(P, 'uStrandMap', texture); setU(P, 'uStrand', uniforms);
    setU(P, 'uSwash', Waves.swash); setU(P, 'uSurf', Math.sqrt(Waves.Hs*TAU/Waves.k[0]));
    setU(P, 'uWetMark', Tide.wetMark);
  }
};
