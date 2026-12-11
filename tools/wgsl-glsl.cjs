'use strict';

// The WebGL2 backend (src/render/gpu-webgl2.js) draws with GLSL ES 3.00 that naga translates from the same WGSL modules
// the WebGPU backend uses, at build time. `node tools/wgsl-glsl.cjs` (part of npm run check) translates every module and
// checks what WebGL2 guarantees on every device: 16 textures and 12 uniform blocks of 16 KB per stage, 16 vertex inputs.
// naga 30 must be on PATH (cargo install naga-cli --version 30.0.2, or Homebrew's naga).

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {shippedPrograms} = require('./wgsl-sources.cjs');

const NAGA_VERSION = '30.0.2';
const LIMITS = {textures:16, blocks:12, blockBytes:16384, attributes:16};

function nagaVersion() {
  try { return execFileSync('naga', ['--version'], {encoding:'utf8'}).trim(); }
  catch { throw Error(`naga ${NAGA_VERSION} is needed to translate WGSL for WebGL2: cargo install naga-cli --version ${NAGA_VERSION} --locked`); }
}

// GLSL for the shipped modules of the given programs (all when omitted), as the WebGL2 backend reads it:
// {modules:{file:glsl}, programs:{id:[vertex file, fragment file]}}. Indentation and blank lines go; naga's names stay,
// as the backend binds by them.
function translate(dir, ids) {
  const version = nagaVersion();
  if (!version.endsWith(NAGA_VERSION)) throw Error(`naga ${NAGA_VERSION} is expected, found ${version}`);
  const {modules, programs} = shippedPrograms(dir, ids), work = fs.mkdtempSync(path.join(os.tmpdir(), 'wgsl-glsl-')), glsl = {};
  try {
    for (const [file, wgsl] of Object.entries(modules)) {
      const input = path.join(work, file), output = input.replace(/\.wgsl$/, '.' + file.split('.').at(-2));
      fs.writeFileSync(input, wgsl);
      try { execFileSync('naga', [input, output, '--profile', 'es300', '--entry-point', 'main'], {stdio:'pipe'}); }
      catch (error) { throw Error(`${file} does not translate to GLSL ES 3.00:\n${error.stderr}`); }
      glsl[file] = fs.readFileSync(output, 'utf8').split('\n').map(line => line.trim()).filter(Boolean).join('\n');
    }
  } finally { fs.rmSync(work, {recursive:true, force:true}); }
  return {modules:glsl, programs:Object.fromEntries(programs.map(({id, vert, frag}) => [id, [vert, frag]]))};
}

// What each module asks of WebGL2, from its WGSL declarations.
async function limitErrors(dir, glsl) {
  const {reflect} = await import('../src/render/wgsl-reflect.js');
  const {modules} = shippedPrograms(dir), errors = [];
  for (const [file, wgsl] of Object.entries(modules)) {
    const bindings = reflect(wgsl), blocks = bindings.filter(b => b.members), textures = bindings.filter(b => !b.members && /_image$/.test(b.name));
    const say = message => errors.push(`${file}: ${message}`);
    if (textures.length > LIMITS.textures) say(`${textures.length} textures, WebGL2 guarantees ${LIMITS.textures}`);
    if (blocks.length > LIMITS.blocks) say(`${blocks.length} uniform blocks, WebGL2 guarantees ${LIMITS.blocks}`);
    for (const block of blocks) if (block.size > LIMITS.blockBytes) say(`uniform block ${block.type} is ${block.size} bytes, WebGL2 guarantees ${LIMITS.blockBytes}`);
    if (/texture_(depth_)?multisampled/.test(wgsl)) say('reads a multisampled texture, which GLSL ES 3.00 cannot');
    const attributes = new Set([...glsl.modules[file].matchAll(/^layout\(location = (\d+)\) in /gm)].map(m => m[1]));
    if (attributes.size > LIMITS.attributes) say(`${attributes.size} vertex inputs, WebGL2 guarantees ${LIMITS.attributes}`);
  }
  return errors;
}

module.exports = {translate};

if (require.main === module) (async () => {
  const dir = path.join(__dirname, '../src/shaders/wgsl'), glsl = translate(dir);
  const errors = await limitErrors(dir, glsl);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  console.log(`WGSL → GLSL ES 3.00: ${Object.keys(glsl.modules).length} modules translate and stay within WebGL2's limits`);
})().catch(error => { console.error(error.message); process.exit(1); });
