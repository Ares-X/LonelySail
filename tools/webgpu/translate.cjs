'use strict';
// One-off translation of the frozen baseline's final GLSL (output/webgpu/glsl, written by inventory.cjs)
// into the WGSL modules under src/shaders/wgsl. Stock tools only: glslang → spirv-opt → naga.
// usage: node tools/webgpu/translate.cjs            the programs listed in `ported`, into src/shaders/wgsl
//        node tools/webgpu/translate.cjs --survey   every inventoried program, into output/webgpu/wgsl, with a report
// needs: brew install glslang spirv-tools naga-cli
const fs = require('node:fs'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const {BASELINE} = require('./baseline.cjs');
const glslDir = path.join(root, 'output/webgpu/glsl'), work = path.join(root, 'output/webgpu/spirv');
// Programs exported in a forced state by tools/webgpu/inventory-forced.cjs are kept in the repository.
const trackedDir = path.join(__dirname, 'extra-glsl');

// Programs the inventory never drew are exported in a forced state (export-forced.cjs, inventory-forced.cjs) into trackedDir, which is in the repository.
const sourceDir = id => fs.existsSync(path.join(trackedDir, id + '.frag')) ? trackedDir : glslDir;
// Programs wired into the WebGPU frame so far. `present` marks the one that draws to the canvas:
// its fragment stage reads gl_FragCoord, and the named texture has the canvas's size.
// `points` marks a point-sprite program (see pointSprite).
// `rename` lists user functions whose name is also a GLSL ES 3.10 built-in (three's `average`): they get a trailing underscore before glslang.
const ported = {
  three:{rename:['average']},
  'three-4':{rename:['average']},
  'three-5':{rename:['average']},
  'sea-surface-film':{}, 'ocean-spectral-detail':{}, ocean:{}, 'ocean-resolve':{}, sky:{}, 'sky-reflection':{},
  bright:{}, down:{}, up:{}, comp:{present:'uScene_image'}, 'vessel-shadow':{}, boat:{}, island:{}, 'island-depth':{}, 'island-resolve':{}, 'filtered-rigging':{},
  pts:{points:true}, 'offshore-air':{}, rain:{}, glow:{points:true}, 'lightning-channel':{}, 'retinal-adaptation':{},
  'low-sea-mist':{}, 'pine-mist-sunlight':{}, 'sea-mist-depth-resolve':{}, 'lantern-fog':{}, 'camp-fire-composite':{}, 'camp-flame-and-smoke':{},
  'breaking-wave-lips':{}, 'released-crest-droplets':{points:true}, 'windblown-sea-spray':{points:true}, 'sleeper-in-fog':{},
  'drifting-sea-ice':{}, 'fishing-tackle':{}, 'flying-fish':{}, 'flying-fish-surface-rings':{},
  'marine-snow':{points:true}, 'whale-exhalation':{points:true}, 'water-column':{}, 'reef-apparition':{},
  'lantern-jellyfish':{}, 'night-swimmers':{}, 'reef-swimmers':{}, 'reef-swimmer-wakes':{},
  'three-cargo-ma':{rename:['average']},
  'three-cargo-manc':{rename:['average']},
  'three-cargo-manrx':{rename:['average']},
  'three-cargo-manrxc':{rename:['average']},
  'three-cargo-mnrx':{rename:['average']},
  'three-cargo-mt':{rename:['average']},
  'three-cargo-contact':{},
  'three-cargo-depth':{},
  'three-turtle':{rename:['average']}
};

const run = (tool, args) => execFileSync(tool, args, {stdio:['ignore', 'pipe', 'pipe'], maxBuffer:256 << 20}).toString();
// spirv-opt prints its version on stderr.
const version = (tool, args, pattern) => { const r = require('node:child_process').spawnSync(tool, args); return pattern.exec(String(r.stdout) + String(r.stderr))?.[1] ?? 'unknown'; };
const tools = () => ({glslang:version('glslang', ['--version'], /Glslang Version: \S*?:(\S+)/), 'spirv-tools':version('spirv-opt', ['--version'], /SPIRV-Tools (\S+)/),
  naga:version('naga', ['--version'], /(\S+)/)});

// Interface variables of one SPIR-V module: name → location, for the given storage class.
function locations(assembly, storage) {
  const names = new Map(), found = new Map();
  for (const m of assembly.matchAll(/OpName (%\w+) "(\w+)"/g)) names.set(m[1], m[2]);
  const variables = new Set([...assembly.matchAll(new RegExp(`(%\\w+) = OpVariable %\\w+ ${storage}\\b`, 'g'))].map(m => m[1]));
  for (const m of assembly.matchAll(/OpDecorate (%\w+) Location (\d+)/g)) if (variables.has(m[1])) found.set(names.get(m[1]), {id:m[1], location:+m[2]});
  return found;
}

/* Point sprites. WebGPU has no sized points, so each point becomes an instanced quad of six vertices (two triangles),
   drawn by src/render/gpu.js drawPoints with one instance per point. The GLSL is rewritten as text before glslang, which
   leaves every formula alone: the vertex stage's main becomes pointMain, its gl_PointSize a global, and a new main adds
   the corner offset; the fragment stage reads the corner's coordinate where it read gl_PointCoord.
   Measured on the frozen baseline (output/webgpu/baseline, headless Chrome 158.0.8127.107 on an Apple M3 Max,
   UNMASKED_RENDERER_WEBGL "ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)"):
   - gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) is [1, 511], and sizes outside it draw as the nearest end (0 and .5 draw
     one pixel, 512 and 4000 draw 511 by 511), so the new main clamps to it.
   - A point whose centre lies outside the x or y clip range is NOT discarded: a 64 px point 12.8 px beyond the edge covers the
     19 columns of it that are on screen, and a 400 px point 154 px beyond covers 46. Only z outside -w..w, or w <= 0, discards it.
     A quad of equal z and w at its corners is clipped the same way, so the new main needs no test of the centre.
   gl_VertexID, the point's index, becomes gl_InstanceID; in a draw that is already instanced it becomes gl_VertexID / 6. */
const POINT_SIZE_RANGE = [1, 511];
function pointSprite(id, stage, source) {
  const where = `${id}.${stage}`, count = (pattern, text = source) => (text.match(pattern) ?? []).length;
  if (stage === 'frag') {
    for (const name of ['gl_PointSize', 'gl_VertexID', 'gl_InstanceID']) if (new RegExp(`\\b${name}\\b`).test(source)) throw Error(`${where}: ${name} in a fragment stage`);
    if (!count(/\bgl_PointCoord\b/g)) throw Error(`${where}: a point-sprite fragment stage that never reads gl_PointCoord`);
    return source.replace(/^(precision highp int;)$/m, '$1\nin vec2 vPointCoord;').replace(/\bgl_PointCoord\b/g, 'vPointCoord');
  }
  if (/\bgl_PointCoord\b/.test(source)) throw Error(`${where}: gl_PointCoord in a vertex stage`);
  // A draw of points that is itself instanced (the stage reads gl_InstanceID) keeps its instances and draws six vertices
  // per point, so the point's index is gl_VertexID / 6 (drawPointInstances). That leaves no room for per-point attributes.
  const instanced = /\bgl_InstanceID\b/.test(source);
  if (instanced && /^\s*(?:layout\s*\([^)]*\)\s*)?in\s/m.test(source)) throw Error(`${where}: an instanced point-sprite draw with vertex attributes`);
  if (count(/\bvoid\s+main\s*\(\s*\)/g) !== 1) throw Error(`${where}: expected one void main()`);
  if (!count(/\bgl_PointSize\b/g)) throw Error(`${where}: gl_PointSize is never written`);
  if (!/^precision highp int;$/m.test(source)) throw Error(`${where}: no precision statement to place the declarations after`);
  const [least, most] = POINT_SIZE_RANGE, floats = n => n.toFixed(1);
  const head = `precision highp int;\nfloat pointSize_;\nuniform vec2 uPointPixel;\nout vec2 vPointCoord;`;
  // The six vertices are the corners 0, 1, 2, 3, 2, 1: triangles (0,1,2) and (3,2,1). Corner k is at (k&1, k>>1) × 2 − 1 in
  // clip space; the point coordinate runs the other way in y, from the top of the point.
  const main = `void main(){
  pointMain();
  int corner_=gl_VertexID%6;
  corner_=corner_<3?corner_:6-corner_;
  vec2 offset_=vec2(float(corner_&1),float(corner_>>1))*2.-1.;
  gl_Position.xy+=offset_*clamp(pointSize_,${floats(least)},${floats(most)})*uPointPixel*gl_Position.w;
  vPointCoord=vec2(offset_.x,-offset_.y)*.5+.5;
}`;
  return source.replace(/^precision highp int;$/m, head).replace(/\bgl_VertexID\b/g, instanced ? '(gl_VertexID/6)' : 'gl_InstanceID').replace(/\bgl_PointSize\b/g, 'pointSize_')
    .replace(/\bvoid\s+main\s*\(\s*\)/, 'void pointMain()') + '\n' + main + '\n';
}

function translate(id, {present, points, rename = []} = {}) {
  fs.mkdirSync(work, {recursive:true});
  const base = stage => path.join(work, id + '.' + stage), patches = {vert:[], frag:[]}, out = {};
  for (const stage of ['vert', 'frag']) {
    const source = fs.readFileSync(path.join(sourceDir(id), id + '.' + stage), 'utf8');
    const renamed = rename.reduce((text, name) => text.replace(new RegExp(`\\b${name}\\b`, 'g'), name + '_'), source);
    fs.writeFileSync(base(stage), points ? pointSprite(id, stage, renamed) : renamed);
    for (const name of rename) if (renamed !== source && new RegExp(`\\b${name}\\b`).test(source)) patches[stage].push(`function ${name} renamed ${name}_ (clashes with a GLSL ES 3.10 built-in)`);
    if (points) patches[stage].push(stage === 'vert' ? 'point sprite: six corners of an instanced quad (gl_PointSize, gl_VertexID rewritten, main wrapped)' : 'point sprite: gl_PointCoord read from the corner varying');
    // -R gathers loose uniforms into gl_DefaultUniformBlock. GLSL ES 3.00 is accepted once the version is overridden.
    // Vertex resources take bind group 0 and fragment resources group 1, so their automatic binding numbers cannot collide.
    run('glslang', ['-V', '-R', '--auto-map-locations', '--auto-map-bindings', '--resource-set-binding', stage, stage === 'vert' ? '0' : '1',
      '--glsl-version', '310es', '-S', stage, base(stage), '-o', base(stage) + '.spv']);
  }
  // glslang numbers each stage's interface on its own, and GLSL ES 3.00 links by name: give every fragment input
  // the location of the vertex output with its name.
  const vertexOut = locations(run('spirv-dis', [base('vert') + '.spv']), 'Output');
  let fragment = run('spirv-dis', [base('frag') + '.spv']), moved = 0;
  for (const [name, input] of locations(fragment, 'Input')) {
    const source = vertexOut.get(name);
    if (!source) throw Error(`${id}: fragment input ${name} has no vertex output`);
    if (source.location === input.location) continue;
    fragment = fragment.replace(new RegExp(`OpDecorate ${input.id} Location \\d+`), `OpDecorate ${input.id} Location ${source.location}`);
    moved++;
  }
  if (moved) {
    fs.writeFileSync(base('frag') + '.spvasm', fragment);
    run('spirv-as', ['--preserve-numeric-ids', base('frag') + '.spvasm', '-o', base('frag') + '.spv']);
    patches.frag.push(`${moved} input location(s) moved to match the vertex stage by name`);
  }
  for (const stage of ['vert', 'frag']) {
    // WebGPU has no combined image samplers.
    run('spirv-opt', ['--split-combined-image-sampler', '--resolve-binding-conflicts', base(stage) + '.spv', '-o', base(stage) + '.split.spv']);
    // --compact drops declarations the entry point never reaches, among them samplers that would share a binding number.
    run('naga', ['--compact', base(stage) + '.split.spv', base(stage) + '.wgsl']);
    out[stage] = fs.readFileSync(base(stage) + '.wgsl', 'utf8');
  }
  // naga assumes Vulkan input and negates clip Y. Offscreen targets keep that: their rows, gl_FragCoord and dFdy
  // then match WebGL2's, and front faces wind clockwise. WebGL's clip Z spans -w..w, WebGPU's 0..w.
  const flip = /^(\s*)let (\w+) = (\w+)\.gl_Position\.y;\n\s*\3\.gl_Position\.y = -\(\2\);$/gm, found = [...out.vert.matchAll(flip)];
  if (found.length !== 1) throw Error(`${id}: expected one clip-space Y negation in the vertex stage, found ${found.length}`);
  const depth = (indent, v) => `${indent}${v}.gl_Position.z = (${v}.gl_Position.z + ${v}.gl_Position.w) * 0.5;`;
  if (present) {
    // The canvas is presented with row 0 on top, so this pass is drawn upright and reads gl_FragCoord from the bottom.
    out.vert = out.vert.replace(flip, (_, indent, e, v) => depth(indent, v));
    const entry = /^(\s*)gl_FragCoord_1 = gl_FragCoord;$/gm;
    if ([...out.frag.matchAll(entry)].length !== 1 || !out.frag.includes(`var ${present}: texture_2d<f32>;`)) throw Error(`${id}: gl_FragCoord or ${present} not found`);
    out.frag = out.frag.replace(entry, (_, indent) =>
      `${indent}gl_FragCoord_1 = vec4<f32>(gl_FragCoord.x, f32(textureDimensions(${present}).y) - gl_FragCoord.y, gl_FragCoord.z, gl_FragCoord.w);`);
    patches.vert.push('clip Y negation removed (canvas pass)');
    patches.frag.push(`gl_FragCoord.y counted from the bottom row, height taken from ${present}`);
  } else out.vert = out.vert.replace(flip, (line, indent, e, v) => `${line}\n${depth(indent, v)}`);
  patches.vert.push('clip Z mapped from -w..w to 0..w');
  for (const stage of ['vert', 'frag']) {
    const padded = padUniformArrays(id + '.' + stage, out[stage]);
    out[stage] = padded.code;
    if (padded.members.length) patches[stage].push(`uniform arrays padded to a 16-byte stride: ${padded.members.join(', ')}`);
    checkUniformArrays(id + '.' + stage, out[stage]);
    // naga applies WGSL's layout rules without the uniform_buffer_standard_layout relaxation Chrome has.
    fs.writeFileSync(base(stage) + '.patched.wgsl', out[stage]);
    run('naga', [base(stage) + '.patched.wgsl']);
  }
  // GLSL allows implicit-LOD sampling in non-uniform control flow; WGSL reports it.
  out.frag = 'diagnostic(off, derivative_uniformity);\n' + out.frag;
  patches.frag.push('diagnostic(off, derivative_uniformity)');
  return {out, patches};
}

/* Uniform arrays. WGSL requires the element stride of an array in a uniform buffer to be a multiple of 16 bytes;
   only the uniform_buffer_standard_layout language feature lifts that, and Safari does not have it. GLSL's
   float, int and vec2 arrays come out of naga with strides of 4 and 8. */
const PADDED = 'Padded_';
// Element stride in bytes, by WGSL's layout rules.
function elementStride(type, structs) {
  let m;
  if (/^[fiu]32$/.test(type)) return 4;
  if ((m = /^vec([234])<[fiu]32>$/.exec(type))) return m[1] === '2' ? 8 : 16;
  if ((m = /^mat([234])x([234])<f32>$/.exec(type))) return m[1] * (m[2] === '2' ? 8 : 16);
  if ((m = /^array<(.+), (\d+)>$/.exec(type))) return m[2] * elementStride(m[1], structs);
  if (type.startsWith(PADDED) && /^value: vec4<[fiu]32>,$/.test(structs[type].trim())) return 16;
  // A struct (three's light structs): a uniform buffer aligns it to 16 bytes, so its stride is its size rounded up to 16.
  if (structs[type]) return Math.ceil(structSize(type, structs) / 16) * 16;
  throw Error('Uniform array element not handled: ' + type);
}
// Size in bytes of a struct by WGSL's layout rules: members in order at their own alignment.
function structSize(type, structs) {
  let offset = 0;
  for (const [, member] of structs[type].matchAll(/^\s*\w+: (.+),$/gm)) {
    const {size, align} = sizeAlign(member, structs);
    offset = Math.ceil(offset / align) * align + size;
  }
  return offset;
}
function sizeAlign(type, structs) {
  let m;
  if (/^[fiu]32$/.test(type)) return {size:4, align:4};
  if ((m = /^vec([234])<[fiu]32>$/.exec(type))) return {size:4 * m[1], align:m[1] === '2' ? 8 : 16};
  if ((m = /^mat([234])x([234])<f32>$/.exec(type))) return {size:elementStride(type, structs), align:m[2] === '2' ? 8 : 16};
  if ((m = /^array<(.+), (\d+)>$/.exec(type))) { const {align} = sizeAlign(m[1], structs); return {size:elementStride(type, structs), align}; }
  if (structs[type]) return {size:Math.ceil(structSize(type, structs) / 16) * 16, align:16};
  throw Error('Struct member not handled: ' + type);
}
// Every array member of the module's uniform blocks: [struct, member, element type, length].
function uniformArrays(code) {
  const structs = Object.fromEntries([...code.matchAll(/^struct (\w+) \{\n([\s\S]*?)\n\}/gm)].map(m => [m[1], m[2]])), found = [];
  for (const [, type] of code.matchAll(/var<uniform> \w+: (\w+);/g))
    for (const [, member, element, length] of structs[type].matchAll(/^\s*(\w+): array<(.+), (\d+)>,$/gm)) found.push({type, member, element, length, structs});
  return found;
}
// Each element becomes a struct named after it that holds a vec4 — 16 bytes at a 16-byte alignment by WGSL's
// plain rules, no layout attributes — with the value in the leading components. Every read gains the swizzle.
// src/render/gpu.js reads the element type back from the struct's name.
function padUniformArrays(label, code) {
  const members = [], wrappers = new Map();
  for (const {type, member, element, length, structs} of uniformArrays(code)) {
    if (elementStride(element, structs) % 16 === 0) continue;
    const [, width = '1', scalar] = /^(?:vec([2])<)?([fiu]32)>?$/.exec(element) ?? [];
    if (!scalar) throw Error(`${label}: no padding rule for uniform array ${member} of ${element}`);
    const wrapper = PADDED + element.replace(/\W+/g, '_').replace(/_$/, ''), read = '.value.' + 'xy'.slice(0, width);
    wrappers.set(wrapper, `struct ${wrapper} {\n    value: vec4<${scalar}>,\n}\n\n`);
    code = code.replace(new RegExp(`^(struct ${type} \\{\\n[\\s\\S]*?^\\s*${member}: array<)${element.replace(/[<>]/g, '\\$&')}(, ${length}>,)$`, 'm'), `$1${wrapper}$2`);
    // Reads are single elements, "block.member[index]"; anything else (a whole-array copy) is not handled.
    let reads = 0, from = 0;
    const access = '.' + member + '[';
    for (let at; (at = code.indexOf(access, from)) >= 0; reads++) {
      let end = at + access.length;
      for (let depth = 1; depth; end++) depth += code[end] === '[' ? 1 : code[end] === ']' ? -1 : 0;
      code = code.slice(0, end) + read + code.slice(end);
      from = end;
    }
    const mentions = code.match(new RegExp(`\\b${member}\\b`, 'g')).length - 1; // all but the declaration
    if (mentions !== reads) throw Error(`${label}: ${member} is used ${mentions} times but only ${reads} are element reads`);
    members.push(member);
  }
  return {code:code.replace(/^struct /m, [...wrappers.values()].join('') + 'struct '), members};
}
// Later batches meet new arrays: none may reach the game with a stride WGSL's base rules refuse.
function checkUniformArrays(label, code) {
  for (const {member, element, structs} of uniformArrays(code)) {
    const stride = elementStride(element, structs);
    if (stride % 16) throw Error(`${label}: uniform array ${member} has a ${stride}-byte element stride; it must be a multiple of 16`);
  }
}

const sha = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
function header(id, name, stage, t, patches) {
  return `// Machine-translated, unedited. Source: WebGL2 baseline ${BASELINE.slice(0, 7)}, program "${name ?? id}" (${stage}, GLSL sha256 ${sha(fs.readFileSync(path.join(sourceDir(id), id + '.' + stage)))}).\n` +
    `// glslang ${t.glslang} → spirv-opt ${t['spirv-tools']} --split-combined-image-sampler → naga ${t.naga} --compact, by tools/webgpu/translate.cjs.\n` +
    `// Patches made by the script: ${patches.join('; ')}.\n` +
    '// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.\n';
}

function main() {
  const inventory = JSON.parse(fs.readFileSync(path.join(glslDir, 'inventory.json'), 'utf8')), t = tools();
  inventory.programs.push(...JSON.parse(fs.readFileSync(path.join(trackedDir, 'inventory.json'), 'utf8')).programs);
  // The forced-state programs are in the tracked manifest, whether or not the output copy has them.
  for (const p of JSON.parse(fs.readFileSync(path.join(root, 'docs/webgpu/shader-inventory.json'), 'utf8')).programs)
    if (fs.existsSync(path.join(trackedDir, p.id + '.vert')) && !inventory.programs.some(q => q.id === p.id)) inventory.programs.push(p);
  if (process.argv.includes('--survey')) {
    const dir = path.join(root, 'output/webgpu/wgsl'), report = {};
    fs.mkdirSync(dir, {recursive:true});
    for (const p of inventory.programs) {
      try {
        const {out} = translate(p.id, p.pointSprite ? {points:true} : {});
        for (const stage of ['vert', 'frag']) fs.writeFileSync(path.join(dir, p.id + '.' + stage + '.wgsl'), out[stage]);
        report[p.id] = {ok:true, wgslBytes:{vert:out.vert.length, frag:out.frag.length}};
      } catch (error) { report[p.id] = {ok:false, error:String(error.stderr || error.message).split('\n').find(line => /error|ERROR|Error/.test(line))?.slice(0, 200) ?? String(error.message).slice(0, 200)}; }
    }
    fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify({tools:t, programs:report}, null, 1));
    const failed = Object.entries(report).filter(([, r]) => !r.ok);
    console.log(`${inventory.programs.length - failed.length}/${inventory.programs.length} programs translated; failed: ${failed.map(([id]) => id).join(', ') || 'none'}`);
    return;
  }
  const dir = path.join(root, 'src/shaders/wgsl'), files = new Map(), lines = [], entries = [];
  // A shared stage is keyed by its *translated* text below, even if the checked-in file is
  // hand-maintained: ocean-resolve must keep importing the ocean vertex module.
  // hand-maintained: a program sharing a full-screen vertex must still import the canonical module.
  // hand-maintained: the depth and coverage resolves must keep importing the island vertex module.
  const handwritten = new Set(['ocean.vert.wgsl', 'ocean.frag.wgsl', 'bright.frag.wgsl', 'down.frag.wgsl', 'up.frag.wgsl', 'retinal-adaptation.frag.wgsl', 'comp.vert.wgsl', 'comp.frag.wgsl', 'sea-surface-film.frag.wgsl', 'ocean-spectral-detail.frag.wgsl', 'ocean-resolve.frag.wgsl', 'sky.frag.wgsl', 'sky-reflection.frag.wgsl', 'island.vert.wgsl', 'island.frag.wgsl', 'island-depth.frag.wgsl', 'island-resolve.frag.wgsl', 'boat.frag.wgsl', 'vessel-shadow.vert.wgsl', 'filtered-rigging.vert.wgsl', 'filtered-rigging.frag.wgsl', 'glow.vert.wgsl', 'rain.vert.wgsl', 'water-column.frag.wgsl', 'breaking-wave-lips.vert.wgsl', 'breaking-wave-lips.frag.wgsl', 'pts.vert.wgsl', 'pts.frag.wgsl', 'sea-surface-film.vert.wgsl']);
  // Fog, light, depth-only vessel shadows and windblown spray are authored together.
  for (const file of [
    'low-sea-mist.frag.wgsl', 'sea-mist-depth-resolve.frag.wgsl', 'lantern-fog.frag.wgsl',
    'offshore-air.frag.wgsl', 'pine-mist-sunlight.frag.wgsl', 'glow.frag.wgsl',
    'vessel-shadow.frag.wgsl', 'windblown-sea-spray.vert.wgsl',
  ]) handwritten.add(file);
  for (const file of [
    'flying-fish-surface-rings.frag.wgsl',
    'flying-fish-surface-rings.vert.wgsl',
    'flying-fish.frag.wgsl',
    'flying-fish.vert.wgsl',
    'lantern-jellyfish.frag.wgsl',
    'lantern-jellyfish.vert.wgsl',
    'marine-snow.frag.wgsl',
    'marine-snow.vert.wgsl',
    'night-swimmers.frag.wgsl',
    'night-swimmers.vert.wgsl',
    'whale-exhalation.frag.wgsl',
    'whale-exhalation.vert.wgsl',
  ]) handwritten.add(file);
  for (const file of ['reef-apparition.frag', 'reef-swimmers.vert', 'reef-swimmers.frag',
    'reef-swimmer-wakes.vert', 'reef-swimmer-wakes.frag', 'drifting-sea-ice.vert', 'drifting-sea-ice.frag'])
    handwritten.add(file + '.wgsl');
  // Fishing tackle and the shared crest/spindrift fragment are hand-maintained.
  for (const stage of ['fishing-tackle.vert', 'fishing-tackle.frag',
    'released-crest-droplets.vert', 'released-crest-droplets.frag', 'rain.frag']) handwritten.add(stage + '.wgsl');
  // The sleeper's fragment stage routes its distance-field queries through loops (one inlined copy per call site).
  handwritten.add('sleeper-in-fog.frag.wgsl');
  for (const file of ['lightning-channel.vert.wgsl', 'lightning-channel.frag.wgsl', 'camp-flame-and-smoke.frag.wgsl', 'camp-fire-composite.frag.wgsl']) handwritten.add(file);
  // Physical materials share the voyage's directional sky fill.
  for (const id of ['three', 'three-4', 'three-5', 'three-turtle', 'three-cargo-ma', 'three-cargo-manc',
    'three-cargo-manrx', 'three-cargo-manrxc', 'three-cargo-mnrx', 'three-cargo-mt']) handwritten.add(id + '.frag.wgsl');
  for (const file of handwritten) if (!fs.existsSync(path.join(dir, file))) throw Error('Missing handwritten WGSL: ' + file);
  const outputs = new Set();
  for (const [id, options] of Object.entries(ported)) {
    const program = inventory.programs.find(p => p.id === id);
    if (!program) throw Error('Not in the inventory: ' + id);
    const {out, patches} = translate(id, options), names = {};
    for (const stage of ['vert', 'frag']) {
      // Programs that share a stage (the full-screen triangle, the sea's vertex stage) share its file.
      const key = sha(out[stage]) + stage;
      if (!files.has(key)) {
        const variable = id.replace(/-(\w)/g, (_, c) => c.toUpperCase()) + (stage === 'vert' ? 'Vert' : 'Frag');
        files.set(key, variable);
        const file = `${id}.${stage}.wgsl`;
        outputs.add(file);
        if (!handwritten.has(file)) fs.writeFileSync(path.join(dir, file), header(id, program.name, stage, t, patches[stage]) + out[stage]);
        lines.push(`import ${variable} from './${id}.${stage}.wgsl';`);
      }
      names[stage] = files.get(key);
    }
    entries.push(`  ${JSON.stringify(id)}: {vert:${names.vert}, frag:${names.frag}}`);
  }
  for (const file of handwritten) if (!outputs.has(file)) throw Error('Handwritten WGSL no longer present in the stage index: ' + file);
  // Remove retired generated stages only after the new stage list is complete, never authored files.
  for (const file of fs.readdirSync(dir))
    if (file.endsWith('.wgsl') && !outputs.has(file) && fs.readFileSync(path.join(dir, file), 'utf8').startsWith('// Machine-translated, unedited.'))
      fs.unlinkSync(path.join(dir, file));
  fs.writeFileSync(path.join(dir, 'index.js'), `// Written by tools/webgpu/translate.cjs from the WebGL2 baseline ${BASELINE.slice(0, 7)}.\n${lines.join('\n')}\n\nexport const WGSL = {\n${entries.join(',\n')}\n};\n`);
  console.log(`${entries.length} programs, ${files.size} modules → ${path.relative(root, dir)}`);
}
main();
