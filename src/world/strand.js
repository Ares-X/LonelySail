import sceneLabels from '../core/scene-identifiers.js';
import { bindTexture, makeTexture, setU, writeTexture } from '../render/gpu.js';
import { Globe } from './geography.js';
import { Islands, islHeightJ, strandBed } from './coastlines.js';
import { Tide } from './tide.js';
import { TAU, mix3, smooth } from '../core/math.js';
import { Waves } from './waves.js';

// The bed and the sand around the eye, from which the land and the sea both shade the water's edge (strand.wgsl). Each of
// two maps repeats every SIZE texels, so sailing on replaces only the blocks that come into reach. A texel holds the
// height of the bed, how much of a sandy strand it is, and the red and blue of its dry surface, in that proportion.
// Negative blue marks a hard shelf and negative red marks mud. The shader decodes the colour with abs.
const SIZE = 256, BLOCK = 16, ACROSS = SIZE/BLOCK, REACH = 7;
const maps = [1, 6].map(metres => ({metres, held:new Array(ACROSS**2).fill(''), ready:0}));
// The shader (strandAt) lets a map go by this distance from the eye along either axis, in texels.
const strandReach = 104;
const uniforms = new Float32Array(12);
const cell = new Float32Array(4*BLOCK**2), DEEP = -40;
let texture = null;

// How much sand a coast keeps on its gentle shores, and what sand it is. Basalt, ice, silt, reefs and the worn capes keep none.
const capes = new Set(['arch', 'lighthouse', 'setsail']);
// Two camping beaches keep something else there: black gravel, and grey slush at the foot of the ice cliff.
const strands = {basalt:[.050, .048, .052], ice:[.300, .315, .345]};
// On a low basalt shelf the same surveyed waterline must cross from sea to land.
// Only the flat foot uses it. The steeper face keeps its own run-up and drainage.
const basaltShelf = [.105, .116, -.122], capeShelf = [.19, .18, -.155], iceShelf = [.29, .38, -.47];
const mud = [-.046, .056, .051];
function strandSand(I) {
  const own = strands[I.campBeach?.name];
  if (own) return own;
  if (I.outerSkerry || I.kind === 'needles') return null;
  if (I.silt) return mud;
  if (I.iceCap) return iceShelf;
  if (capes.has(I.kind)) return capeShelf;
  if (I.type === 3) return basaltShelf;
  if (I.kind === 'pines') return [.214, .152, .095];
  if (I.grove) return [.54, .5, .345];
  if (I.sandCay) return [.56, .485, .315];
  return mix3([.32, .3, .27], [.74, .67, .51], I.warm);
}

// Rounding the corners off would sink the narrow foot of an ice cliff.
const bedAt = (I, x, z) => (I.iceCap ? islHeightJ : strandBed)(I, x, z);
function survey(map, column, row) {
  const {metres} = map, side = BLOCK*metres, x0 = column*side, z0 = row*side;
  const near = Islands.active.filter(I => Math.hypot(Globe.dx(I.x - x0 - side/2), I.z - z0 - side/2) < 1.7*I.R + side);
  if (!near.length) { for (let k = 0; k < cell.length; k += 4) { cell[k] = DEEP; cell[k + 1] = cell[k + 2] = cell[k + 3] = 0; } return; }
  const sands = near.map(strandSand);
  for (let j = 0, k = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++, k += 4) {
    const x = x0 + (i + .5)*metres, z = z0 + (j + .5)*metres;
    let height = DEEP, on = 0;
    near.forEach((I, n) => { const h = bedAt(I, Globe.dx(x - I.x), z - I.z); if (h > height) { height = h; on = n; } });
    const sand = sands[on];
    let sandy = sand ? 1 - smooth(3.5, 5, height) : 0;
    if (sand && sand[2] < 0) sandy = smooth(-1.8, -.65, height) * (1 - smooth(.12, .85, height));
    if (sandy && height > -3) {
      // Sand does not lie on a steep face.
      const I = near[on], dx = Globe.dx(x - I.x), dz = z - I.z, e = Math.max(metres, 2);
      const slope = Math.hypot(bedAt(I, dx + e, dz) - height, bedAt(I, dx, dz + e) - height)/e;
      sandy *= 1 - smooth(.2, .38, slope)*smooth(-3, -1.5, height);
    }
    // Away from the beach the ice comes straight down into the sea. The mesh of so large an island lies a little under
    // its ground there, so neither gives way to the other (underStrand, overStrand need more than half).
    const {fire} = near[on].iceCap && near[on].campBeach || {};
    if (sand === iceShelf) sandy *= .49;
    if (fire) sandy *= .49*smooth(52, 30, Math.hypot(Globe.dx(x - fire.x), z - fire.z));
    cell[k] = height; cell[k + 1] = sandy; cell[k + 2] = sandy && sandy*sand[0]; cell[k + 3] = sandy && sandy*sand[2];
  }
}
const slot = i => (i%ACROSS + ACROSS)%ACROSS;
// Blocks from the eye, a share `at` into its own, to the nearest edge of the one `i` further on.
const away = (i, at) => i > 0 ? i - at : i < 0 ? at - i - 1 : 0;

export const Strand = {
  // How brightly the breaking water shines by itself tonight.
  fire: 0,
  // Fill in what has come within reach of the eye, the nearest first, for a few milliseconds a frame. A row comes into the
  // grid before the shader can see it, so a map stands while the row fills. At first sight and after a leap it is filled at
  // once, behind the loading card or the cut.
  survey(eye) {
    const ax = eye[0] + Waves.originX, az = eye[2] + Waves.originZ, end = performance.now() + 2.5;
    // The noise that breaks up the edge repeats only here.
    uniforms.set([Waves.originX%4096, Waves.originZ%4096], 8);
    maps.forEach((map, layer) => {
      const side = BLOCK*map.metres, column = Math.floor(ax/side), row = Math.floor(az/side), missing = [];
      for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) {
        const key = (column + i) + ',' + (row + j), at = slot(row + j)*ACROSS + slot(column + i);
        if (map.held[at] !== key) missing.push({key, at, i:column + i, j:row + j, near:Math.max(away(i, ax/side - column), away(j, az/side - row))});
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
      map.ready = within >= strandReach/BLOCK ? 1 : 0;
      const span = SIZE*map.metres;
      uniforms.set([Waves.originX%span, Waves.originZ%span, 1/span, map.ready], 4*layer);
    });
  },
  bind(P) {
    bindTexture(P, 'uStrandMap', texture); setU(P, 'uStrand', uniforms); setU(P, 'uSeaFire', this.fire);
    setU(P, 'uSwash', Waves.swash); setU(P, 'uSurf', Math.sqrt(Waves.Hs*TAU/Waves.k[0]));
    setU(P, 'uWetMark', Tide.wetMark);
  }
};
