'use strict';

// The WebGL2 backend (src/render/gpu-webgl2.js) draws with GLSL ES 3.00 that naga translates from the same WGSL modules
// the WebGPU backend uses, at build time. `node tools/wgsl-glsl.cjs` (part of npm run check) translates every module and
// checks WebGL2's guaranteed resource limits, then compiles every emitted stage and links every program in Chrome.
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
// as the backend binds by them. naga writes each bool `override` as a `const bool` line, and the backend makes a
// program's variants by rewriting those lines (variant in src/render/gpu-webgl2.js): each override is translated once
// more with its other value, and the rewrite must give the same text.
function translate(dir, ids) {
  const version = nagaVersion();
  if (!version.endsWith(NAGA_VERSION)) throw Error(`naga ${NAGA_VERSION} is expected, found ${version}`);
  const {modules, programs} = shippedPrograms(dir, ids), work = fs.mkdtempSync(path.join(os.tmpdir(), 'wgsl-glsl-')), glsl = {};
  try {
    for (const [file, wgsl] of Object.entries(modules)) {
      const input = path.join(work, file), output = input.replace(/\.wgsl$/, '.' + file.split('.').at(-2));
      fs.writeFileSync(input, wgsl);
      const naga = (...extra) => {
        try { execFileSync('naga', [input, output, '--profile', 'es300', '--entry-point', 'main', ...extra], {stdio:'pipe'}); }
        catch (error) { throw Error(`${file} does not translate to GLSL ES 3.00:\n${error.stderr}`); }
        return fs.readFileSync(output, 'utf8').split('\n').map(line => line.trim()).filter(Boolean).join('\n');
      };
      glsl[file] = naga();
      for (const [, name, value] of wgsl.matchAll(/^override (\w+): bool = (true|false);$/gm)) {
        const other = value === 'true' ? 'false' : 'true', rewritten = glsl[file].replace(`\nconst bool ${name} = ${value};\n`, `\nconst bool ${name} = ${other};\n`);
        if (rewritten !== naga('--override', `${name}=${+(other === 'true')}`))
          throw Error(`${file}: naga's GLSL with ${name} = ${other} is not the default's with its const line rewritten; use ${name} only as a plain condition`);
      }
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

// This runs in the browser, on the emitted GLSL, not a second set of shader sources.
function checkGlCompiler({modules, programs}) {
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) throw Error('This browser could not open WebGL2 for the shader check');
  const modulesOk = new Map(), errors = [];
  let linked = 0;
  function compile(type, source) {
    const shader = gl.createShader(type);
    if (!shader) throw Error('WebGL2 could not create a shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  }
  for (const [file, source] of Object.entries(modules)) {
    const shader = compile(file.endsWith('.vert.wgsl') ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER, source);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) modulesOk.set(file, shader);
    else {
      errors.push(file + ': ' + gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
    }
  }
  for (const [id, files] of Object.entries(programs)) {
    if (!files.every(file => modulesOk.has(file))) {
      errors.push(id + ': not linked because a stage failed or is missing (' + files.join(', ') + ')');
      continue;
    }
    const link = gl.createProgram();
    if (!link) throw Error('WebGL2 could not create program ' + id);
    for (const file of files) gl.attachShader(link, modulesOk.get(file));
    gl.linkProgram(link);
    if (gl.getProgramParameter(link, gl.LINK_STATUS)) linked++;
    else errors.push(id + ': ' + gl.getProgramInfoLog(link));
    gl.deleteProgram(link);
  }
  const signal = Object.keys(modules).find(file => file.endsWith('.frag.wgsl'));
  const invalid = compile(gl.FRAGMENT_SHADER, modules[signal] + '\n@');
  const rejected = !gl.getShaderParameter(invalid, gl.COMPILE_STATUS) && !!gl.getShaderInfoLog(invalid);
  gl.deleteShader(invalid);
  for (const shader of modulesOk.values()) gl.deleteShader(shader);
  if (!rejected) errors.push('a deliberately invalid GLSL stage was not rejected with a compile log');
  if (gl.isContextLost()) errors.push('WebGL2 context was lost; verification is incomplete');
  const rendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = gl.getParameter(rendererInfo ? rendererInfo.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
  const graphicsError = gl.getError();
  if (graphicsError !== gl.NO_ERROR) errors.push('WebGL2 error ' + graphicsError);
  return {compiled:modulesOk.size, linked, rejected, renderer, errors};
}

async function checkBrowser(glsl) {
  const {launchBrowser} = require('./browser.cjs');
  // Every machine runs ANGLE's GLSL ES validator on its software adapter, exactly as CI does. It needs no GPU, so it
  // never waits for the GPU lock that timing-sensitive browser jobs hold.
  const browser = await launchBrowser({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    let timer;
    try {
      return await Promise.race([
        page.evaluate(checkGlCompiler, glsl),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('WebGL2 compile/link check timed out after 120 seconds')), 120000);
        })
      ]);
    } finally { clearTimeout(timer); }
  } finally { await browser.close(); }
}

// Everything the check's result depends on that lives in the repository: the WGSL tree (modules, index.js and the
// `//!include` parts, which resolve inside it), the code that stages, minifies, translates, reflects and launches,
// the pinned naga, the Playwright version in the lockfile, and the gate itself. Chrome comes from the machine, so every
// release/next push and release cut runs the check whatever changed.
const inputs = ['src/shaders/wgsl/', 'tools/wgsl-glsl.cjs', 'tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs',
  'src/render/wgsl-reflect.js', 'tools/browser.cjs', '.github/actions/naga/', 'package.json', 'package-lock.json',
  'tools/check.cjs', '.github/workflows/check.yml'];
const affectsGlsl = files => files.some(file => inputs.some(input => input.endsWith('/') ? file.startsWith(input) : file === input));

function affectsGlslSince(base, cwd) {
  // A rename may remove an input even when its destination is outside the shader tree.
  const changed = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', base, 'HEAD'], {cwd, encoding:'utf8'});
  return affectsGlsl(changed.split('\0'));
}

module.exports = {translate, affectsGlsl, affectsGlslSince};

if (require.main === module) (async () => {
  const dir = path.join(__dirname, '../src/shaders/wgsl'), glsl = translate(dir);
  const errors = await limitErrors(dir, glsl);
  if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
  const stages = Object.keys(glsl.modules).length, programs = Object.keys(glsl.programs).length;
  if (!stages || !programs) throw Error('The generated GLSL inventory is empty');
  const {compiled, linked, rejected, renderer, errors: compilerErrors} = await checkBrowser(glsl);
  if (compilerErrors.length) throw Error(compilerErrors.join('\n'));
  if (!rejected || compiled !== stages || linked !== programs) throw Error('WebGL2 did not finish the complete compile/link check');
  console.log(`WGSL → GLSL ES 3.00: ${stages} within limits; WebGL2 compiled ${compiled}/${stages} stages, linked ${linked}/${programs} programs, rejected invalid control (${renderer})`);
})().catch(error => { console.error(error.message); process.exit(1); });
