import sceneLabels from '../core/scene-identifiers.js';
import { MeshGeometry } from './mesh-geometry.js';
import { vesselMaterial } from './materials.js';

// The cloth, running rig and fishing gear are equipment, not interchangeable hull parts.
const orientation = Object.freeze({forward: Object.freeze([0, 0, 1]), up: Object.freeze([0, 1, 0])});
const templates = {
  hull: [sceneLabels['vessel-part-hull'], 'hull-timber', vesselMaterial.planking],
  deck: [sceneLabels['vessel-part-deck'], 'deck-planking', 15],
  cabin: [sceneLabels['vessel-part-cabin'], 'cabin-wood', vesselMaterial.transom],
  carvingWear: [sceneLabels['vessel-part-carving'], 'carving-wear', 15],
  rudderTiller: [sceneLabels['vessel-part-rudder'], 'rudder-timber', 5],
  mastSpars: [sceneLabels['vessel-part-mast'], 'spar-timber', 15],
  hatch: [sceneLabels['vessel-part-hatch'], 'hatch-wood', vesselMaterial.transom],
  lanternCover: [sceneLabels['vessel-part-lantern'], 'lantern-metal', 2],
};
export const SLOOP_PART_IDS = Object.freeze(Object.keys(templates));

// Deterministic FNV-1a 32-bit hash over quantized vertex geometry (positions, normals, colours, materials).
const scratchF32 = new Float32Array(1);
const scratchU32 = new Uint32Array(scratchF32.buffer);
function hashFloat(hash, value) {
  scratchF32[0] = Object.is(value, -0) ? 0 : value;
  const bits = scratchU32[0];
  hash ^= bits & 0xff; hash = Math.imul(hash, 16777619);
  hash ^= (bits >>> 8) & 0xff; hash = Math.imul(hash, 16777619);
  hash ^= (bits >>> 16) & 0xff; hash = Math.imul(hash, 16777619);
  hash ^= (bits >>> 24) & 0xff; hash = Math.imul(hash, 16777619);
  return hash >>> 0;
}

export function measurePartGeometry(geometry, mastZ = 0) {
  // The spars turn about the mast. Measure both pieces in the same rest frame.
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let hash = 2166136261, triangles = 0;
  for (const piece of geometry.spars ? [geometry, geometry.spars] : [geometry]) {
    const {p, n, c, m} = piece;
    triangles += p.length / 9;
    for (let i = 0; i < p.length; i++) {
      const axis = i % 3;
      const v = piece === geometry.spars && axis === 2 ? p[i] + mastZ : p[i];
      min[axis] = Math.min(min[axis], v);
      max[axis] = Math.max(max[axis], v);
      hash = hashFloat(hash, v);
    }
    for (const data of [n, c, m]) for (const v of data) hash = hashFloat(hash, v);
  }
  const bounds = {min: [...min], max: [...max], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) * .5, (min[1] + max[1]) * .5, (min[2] + max[2]) * .5]};
  return {hash: hash.toString(16).padStart(8, '0'), vertices: triangles * 3, triangles, bounds};
}

export function buildSloopPartContract(attach) {
  const contract = {};
  for (const id of SLOOP_PART_IDS) {
    const [label, materialChannel] = templates[id];
    const mountId = 'sloop.' + id;
    const {mesh, at} = attach[mountId];
    const metrics = measurePartGeometry(mesh, at[2]);
    contract[id] = Object.freeze({
      id, shipId: 'sloop', mountId, label, materialChannel, orientation,
      pivot: Object.freeze([...at]),
      origin: Object.freeze([...metrics.bounds.center]),
      size: Object.freeze(metrics.bounds.size.map(v => +v.toFixed(4))),
      bounds: Object.freeze({
        min: Object.freeze(metrics.bounds.min.map(v => +v.toFixed(4))),
        max: Object.freeze(metrics.bounds.max.map(v => +v.toFixed(4))),
      }),
      vertices: metrics.vertices,
      triangles: metrics.triangles,
      hash: metrics.hash,
    });
  }
  return Object.freeze(contract);
}

// Build a clean, bounded procedural placeholder geometry for diagnostic verification (#649).
// Keeps the exact local coordinate space, orientation, and material channel of the target part.
export function buildPartPlaceholderGeometry(spec) {
  const g = new MeshGeometry();
  const {min, max} = spec.bounds;
  const cx = (min[0] + max[0]) * .5, cy = (min[1] + max[1]) * .5, cz = (min[2] + max[2]) * .5;
  const hx = Math.max(.04, (max[0] - min[0]) * .35);
  const hy = Math.max(.04, (max[1] - min[1]) * .35);
  const hz = Math.max(.04, (max[2] - min[2]) * .35);
  g.box(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, [.22, .15, .09], templates[spec.id][2]);
  return g;
}
