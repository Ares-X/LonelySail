'use strict';

// Compare the five playable ship builders, not rendered frames. Run the game’s
// assembly unchanged; receive its vertex uploads before they reach a GPU.
const {execFileSync} = require('node:child_process');
const {mkdtempSync, readFileSync, rmSync} = require('node:fs');
const {tmpdir} = require('node:os');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {runInNewContext} = require('node:vm');
const esbuild = require('esbuild');

const root = path.join(__dirname, '..');
const meshData = Symbol.for('lonelysail.model-contract.mesh');
const gpuReceiver = `
const unexpected = () => { throw new Error('Unexpected GPU access while building a ship'); };
export const bindTexture = unexpected, destroyAfterSubmit = unexpected, linear = unexpected,
  makeIndex = unexpected, makeTexture = unexpected, setU = unexpected, updateBuffer = unexpected,
  writeTexture = unexpected;
export const vertexLayout = attributes => attributes.map(a => ({arrayStride: a.data ? a.size * 4 : 0}));
export function makeMesh(attributes, index) {
  const position = attributes.find(a => a.loc === 0)?.data;
  return {[Symbol.for('lonelysail.model-contract.mesh')]: {position, index},
    buffers: attributes.map(a => a.data), layouts: vertexLayout(attributes), index,
    count: index?.length ?? (position?.length || 0) / 3};
}
`;

async function loadFleet(source) {
  const gpu = path.join(source, 'src/render/gpu.js');
  const {outputFiles: [bundle]} = await esbuild.build({
    entryPoints: [path.join(source, 'src/vessels/junk-and-catamaran.js')],
    bundle: true, platform: 'node', format: 'cjs', write: false,
    nodePaths: [path.join(root, 'node_modules')],
    plugins: [{name: 'vessel-mesh-receiver', setup(build) {
      build.onResolve({filter: /\/gpu\.js$/}, args => {
        if (path.resolve(args.resolveDir, args.path) === gpu) return {path: 'gpu', namespace: 'model-contract'};
      });
      build.onLoad({filter: /.*/, namespace: 'model-contract'}, () => ({contents: gpuReceiver}));
    }}]
  });
  const module = {exports: {}};
  // The voyage catalog reads the URL at import time. No QA or saved voyage
  // settings, and no DOM substitutes for building or modifying a model.
  runInNewContext(bundle.text, {module, window: {LoneSailCover: {bootQuery: new URLSearchParams()}}});
  return module.exports.FLEET;
}

function meshMetrics({position, index}) {
  const length = index ? index.length : position?.length / 3;
  if (!position || !Number.isInteger(length / 3) || !position.every(Number.isFinite)) {
    throw new Error('Vessel upload has no finite position triangle list');
  }
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < position.length; i++) {
    const axis = i % 3;
    min[axis] = Math.min(min[axis], position[i]);
    max[axis] = Math.max(max[axis], position[i]);
  }
  return {triangles: length / 3, localBounds: position.length ? {min, max} : null};
}

function takeSnapshot(vessel) {
  const meshes = {}, seen = new WeakMap();
  function visit(value, fields) {
    const name = fields.at(-1), address = fields.join('/');
    if (typeof value === 'function') {
      if (name === 'crewPose') return [-.6, 0, .6].map(angle => Array.from(value(angle)));
      throw new Error('Unknown vessel callback: ' + address);
    }
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return {ref: seen.get(value)};
    seen.set(value, address);
    if (value[meshData]) {
      meshes[address] = meshMetrics(value[meshData]);
      return {mesh: true, posed: typeof value.pose === 'function'};
    }
    if (Array.isArray(value) || ArrayBuffer.isView(value)) return Array.from(value, (item, i) => visit(item, [...fields, i]));
    // These existing indexed ranges and hashes describe mesh packing, not the
    // locations or identity of the actual mount. On/off masks (lanternCover,
    // headSpan, crewSpan, and helm hand) are deliberately still compared.
    const isPart = fields.length === 2 && fields[0] === 'partContract';
    const isRange = Number.isInteger(value.first) && Number.isInteger(value.count) && name !== 'hand';
    const omit = isPart ? ['bounds', 'hash', 'origin', 'size', 'triangles', 'vertices']
      : isRange ? ['first', 'count', 'hash']
      : name === 'rigLayout' ? ['positions', 'normals', 'indices'] : [];
    const keys = Object.keys(value).sort();
    // Rig leads point back into sails; keep the complete sail in sails[].
    if (!fields.length && keys.includes('rigLayout')) keys.push(...keys.splice(keys.indexOf('rigLayout'), 1));
    return Object.fromEntries(keys.filter(key => !omit.includes(key))
      .map(key => [key, visit(value[key], [...fields, key])]));
  }
  return {contract: visit(vessel, []), meshes};
}

function contractDiff(base, candidate, fields = []) {
  if (base === candidate) return [];
  if (base && candidate && typeof base === 'object' && typeof candidate === 'object'
      && Array.isArray(base) === Array.isArray(candidate)) {
    return [...new Set([...Object.keys(base), ...Object.keys(candidate)])].flatMap(key =>
      contractDiff(base[key], candidate[key], [...fields, key]));
  }
  return [{path: fields.join('/'), base: base ?? null, candidate: candidate ?? null}];
}

const git = (...args) => execFileSync('git', args, {cwd: root, maxBuffer: 32 * 1024 * 1024});
async function snapshotRef(ref, id) {
  const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}').toString().trim();
  const dir = mkdtempSync(path.join(tmpdir(), 'lonelysail-model-contract-'));
  try {
    execFileSync('tar', ['-x', '-C', dir], {input: git('archive', commit, 'src', 'package-lock.json')});
    const lock = JSON.parse(readFileSync(path.join(dir, 'package-lock.json')));
    const localThree = JSON.parse(readFileSync(path.join(root, 'node_modules/three/package.json')));
    if (lock.packages['node_modules/three'].version !== localThree.version) {
      throw new Error('Use the same locked Three.js version for both snapshots and the tool');
    }
    const fleet = await loadFleet(dir);
    const ships = fleet.filter(ship => !id || ship.id === id);
    if (!ships.length) throw new Error('Unknown playable ship: ' + id);
    return {commit, ships: Object.fromEntries(ships.map(ship => [ship.id, takeSnapshot(ship.build(ship))]))};
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
}

async function main() {
  const {values, positionals} = parseArgs({options: {base: {type: 'string'}, candidate: {type: 'string'}}, allowPositionals: true});
  if (!values.base || !values.candidate || positionals.length > 1) {
    throw new Error('Usage: node tools/model-contract.cjs --base=<ref> --candidate=<ref> [ship-id]');
  }
  const before = await snapshotRef(values.base, positionals[0]);
  const after = await snapshotRef(values.candidate, positionals[0]);
  const differences = contractDiff(Object.fromEntries(Object.entries(before.ships).map(([id, ship]) => [id, ship.contract])),
    Object.fromEntries(Object.entries(after.ships).map(([id, ship]) => [id, ship.contract])));
  console.log(JSON.stringify({before, after, differences}, null, 2));
  if (differences.length) process.exitCode = 1;
}

if (require.main === module) main().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = {contractDiff, loadFleet, takeSnapshot};
