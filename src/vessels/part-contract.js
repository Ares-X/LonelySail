import { MeshGeometry } from './mesh-geometry.js';
import { vesselMaterial } from './materials.js';

// Runtime vessel part contract (#649 Gate 1 Step 1):
// Six addressable parts on the starter sloop, each with stable mount ID, real hull-local
// dimensions, orientation, material channel, and deterministic geometry hash.
export const SLOOP_PART_IDS = Object.freeze(['hull', 'sail', 'rudder', 'deck', 'cabin', 'tackle']);

const FORWARD = Object.freeze([0, 0, 1]);
const UP = Object.freeze([0, 1, 0]);

const SLOOP_PART_TEMPLATES = Object.freeze({
  hull: Object.freeze({
    id: 'hull',
    mountId: 'sloop.hull',
    label: '船肋',
    dynamic: 'static',
    materialChannel: 'hull-timber',
    allowedTypes: Object.freeze(['hull-shell', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
  sail: Object.freeze({
    id: 'sail',
    mountId: 'sloop.sail',
    label: '船帆',
    dynamic: 'sail',
    materialChannel: 'sail-cloth',
    allowedTypes: Object.freeze(['gaff-sail', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
  rudder: Object.freeze({
    id: 'rudder',
    mountId: 'sloop.rudder',
    label: '舵叶',
    dynamic: 'helm',
    materialChannel: 'rudder-timber',
    allowedTypes: Object.freeze(['rudder-tiller', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
  deck: Object.freeze({
    id: 'deck',
    mountId: 'sloop.deck',
    label: '甲板',
    dynamic: 'static',
    materialChannel: 'deck-planking',
    allowedTypes: Object.freeze(['deck-planking', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
  cabin: Object.freeze({
    id: 'cabin',
    mountId: 'sloop.cabin',
    label: '船舱',
    dynamic: 'static',
    materialChannel: 'cabin-wood',
    allowedTypes: Object.freeze(['cuddy-cabin', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
  tackle: Object.freeze({
    id: 'tackle',
    mountId: 'sloop.tackle',
    label: '钓具',
    dynamic: 'static',
    materialChannel: 'fishing-tackle',
    allowedTypes: Object.freeze(['deck-tackle', 'placeholder']),
    orientation: Object.freeze({forward: FORWARD, up: UP}),
  }),
});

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
  const vertices = Math.floor(p.length / 3);
  const triangles = Math.floor(vertices / 3);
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
  if (geometry.stays) {
    for (const stay of geometry.stays) {
      for (const v of [...stay[0], ...stay[1], stay[2], stay[3], stay[4], ...stay[5], stay[6]]) {
        hash = hashFloat(hash, v);
      }
    }
  }
  const valid = min[0] <= max[0];
  const bounds = valid
    ? {min: [...min], max: [...max], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]], center: [(min[0] + max[0]) * .5, (min[1] + max[1]) * .5, (min[2] + max[2]) * .5]}
    : {min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0], center: [0, 0, 0]};
  return {hash: hash.toString(16).padStart(8, '0'), vertices, triangles, bounds};
}

export function buildSloopPartContract(shipId, geometries, pivots) {
  const contract = {};
  for (const id of SLOOP_PART_IDS) {
    const base = SLOOP_PART_TEMPLATES[id];
    const metrics = measurePartGeometry(geometries[id]);
    const pivot = pivots[id] ? [...pivots[id]] : [0, 0, 0];
    contract[id] = Object.freeze({
      ...base,
      shipId,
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
  g.box(cx - hx, cy - hy, cz - hz, cx + hx, cy + hy, cz + hz, toneByPart[spec.id] || [.2, .15, .1], matByPart[spec.id] ?? 15);
  return g;
}

// Defensive boundary for persisted or diagnostic part override records: unknown IDs or invalid
// values are dropped cleanly so corrupt data can never break a save or crash vessel rendering.
export function sanitizePartOverrides(raw, contract) {
  const clean = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clean;
  for (const [id, value] of Object.entries(raw)) {
    const spec = contract?.[id];
    if (!spec || typeof value !== 'string') continue;
    if (value === 'default' || spec.allowedTypes.includes(value)) clean[id] = value;
  }
  return clean;
}

export function collectStaticPartGeometries(built) {
  const list = [built.hull];
  if (Array.isArray(built.staticParts)) {
    for (const part of built.staticParts) list.push(part.mesh);
  }
  return list;
}
