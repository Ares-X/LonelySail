import { MeshGeometry } from './mesh-geometry.js';
import { vesselMaterial } from './materials.js';

// Runtime vessel part contract (#649 Gate 1 Step 1):
// Six addressable parts on the starter sloop, each with stable mount ID, real hull-local
// dimensions, orientation, material channel, and deterministic geometry hash.
const orientation = Object.freeze({forward: Object.freeze([0, 0, 1]), up: Object.freeze([0, 1, 0])});
const templates = {
  hull: ['船肋', 'hull-timber'],
  sail: ['船帆', 'sail-cloth'],
  rudder: ['舵叶', 'rudder-timber'],
  deck: ['甲板', 'deck-planking'],
  cabin: ['船舱', 'cabin-wood'],
  tackle: ['钓具', 'fishing-tackle'],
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

export function measurePartGeometry(geometry) {
  const p = geometry.p, n = geometry.n, c = geometry.c, m = geometry.m;
  let triangles = p.length / 9;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  let hash = 2166136261;
  for (let i = 0; i < p.length; i++) {
    const v = p[i], axis = i % 3;
    if (v < min[axis]) min[axis] = v;
    if (v > max[axis]) max[axis] = v;
    hash = hashFloat(hash, v);
  }
  for (let i = 0; i < n.length; i++) hash = hashFloat(hash, n[i]);
  for (let i = 0; i < c.length; i++) hash = hashFloat(hash, c[i]);
  for (let i = 0; i < m.length; i++) hash = hashFloat(hash, m[i]);
  for (const v of geometry.battens || []) hash = hashFloat(hash, v);
  if (geometry.stays) {
    for (const stay of geometry.stays) {
      // appendStayTriangles expands each stay to a cylinder at upload.
      triangles += stay[4] * (stay[7] ? 4 : 2);
      for (const v of [...stay[0], ...stay[1], stay[2], stay[3], stay[4], ...stay[5], stay[6], +!!stay[7]]) {
        hash = hashFloat(hash, v);
      }
    }
  }
  const bounds = {min: [...min], max: [...max], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) * .5, (min[1] + max[1]) * .5, (min[2] + max[2]) * .5]};
  return {hash: hash.toString(16).padStart(8, '0'), vertices: triangles * 3, triangles, bounds};
}

export function buildSloopPartContract(shipId, geometries, pivots) {
  const contract = {};
  for (const id of SLOOP_PART_IDS) {
    const [label, materialChannel] = templates[id];
    const metrics = measurePartGeometry(geometries[id]);
    const pivot = pivots[id] ? [...pivots[id]] : [0, 0, 0];
    contract[id] = Object.freeze({
      id, shipId, mountId: shipId + '.' + id, label, materialChannel, orientation,
      pivot: Object.freeze(pivot),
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
  if (spec.id === 'sail') {
    // Minimal 2x2 gaff-compatible sail quad carrying valid (u, v, 0) canvas coordinates so
    // boat.vert sail billow/reefing uniforms run cleanly with zero NaN.
    const y0 = min[1], y1 = max[1], z0 = max[2], z1 = min[2];
    const grid = [
      [[0, y0, z0], [0, y1, z0]],
      [[0, y0, z1], [0, y1, z1]],
    ];
    const uv = [
      [[0, 0, 0], [0, 1, 0]],
      [[1, 0, 0], [1, 1, 0]],
    ];
    g.grid(grid, uv, 1, false);
    return g;
  }
  const cx = (min[0] + max[0]) * .5, cy = (min[1] + max[1]) * .5, cz = (min[2] + max[2]) * .5;
  const hx = Math.max(.04, (max[0] - min[0]) * .35);
  const hy = Math.max(.04, (max[1] - min[1]) * .35);
  const hz = Math.max(.04, (max[2] - min[2]) * .35);
  const toneByPart = {
    hull: [.18, .12, .07],
    deck: [.24, .18, .11],
    cabin: [.20, .14, .09],
    rudder: [.15, .10, .06],
    tackle: [.22, .17, .10],
  };
  const matByPart = {
    hull: vesselMaterial.planking,
    deck: 15,
    cabin: vesselMaterial.transom,
    rudder: 5,
    tackle: 2,
  };
  g.box(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, toneByPart[spec.id], matByPart[spec.id]);
  return g;
}
