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

// Programs wired into the WebGPU frame so far. `present` marks the one that draws to the canvas:
// its fragment stage reads gl_FragCoord, and the named texture has the canvas's size.
const ported = {
  'sea-surface-film':{}, 'ocean-spectral-detail':{}, ocean:{}, 'ocean-resolve':{}, sky:{}, 'sky-reflection':{},
  bright:{}, down:{}, up:{}, comp:{present:'uScene_image'}, 'vessel-shadow':{}, boat:{}, island:{}, 'island-depth':{}, 'island-resolve':{}, 'filtered-rigging':{}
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

function translate(id, {present} = {}) {
  fs.mkdirSync(work, {recursive:true});
  const base = stage => path.join(work, id + '.' + stage), patches = {vert:[], frag:[]}, out = {};
  for (const stage of ['vert', 'frag']) {
    fs.copyFileSync(path.join(glslDir, id + '.' + stage), base(stage));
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
  throw Error('Uniform array element not handled: ' + type);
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
  return `// Machine-translated, unedited. Source: WebGL2 baseline ${BASELINE.slice(0, 7)}, program "${name}" (${stage}, GLSL sha256 ${sha(fs.readFileSync(path.join(glslDir, id + '.' + stage)))}).\n` +
    `// glslang ${t.glslang} → spirv-opt ${t['spirv-tools']} --split-combined-image-sampler → naga ${t.naga} --compact, by tools/webgpu/translate.cjs.\n` +
    `// Patches made by the script: ${patches.join('; ')}.\n` +
    '// The tidy-up batch compares against this text pixel for pixel: change it only by rerunning the script.\n';
}

function main() {
  const inventory = JSON.parse(fs.readFileSync(path.join(glslDir, 'inventory.json'), 'utf8')), t = tools();
  if (process.argv.includes('--survey')) {
    const dir = path.join(root, 'output/webgpu/wgsl'), report = {};
    fs.mkdirSync(dir, {recursive:true});
    for (const p of inventory.programs) {
      try {
        const {out} = translate(p.id);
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
  fs.rmSync(dir, {recursive:true, force:true}); fs.mkdirSync(dir, {recursive:true});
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
        fs.writeFileSync(path.join(dir, `${id}.${stage}.wgsl`), header(id, program.name, stage, t, patches[stage]) + out[stage]);
        lines.push(`import ${variable} from './${id}.${stage}.wgsl';`);
      }
      names[stage] = files.get(key);
    }
    entries.push(`  ${JSON.stringify(id)}: {vert:${names.vert}, frag:${names.frag}}`);
  }
  fs.writeFileSync(path.join(dir, 'index.js'), `// Written by tools/webgpu/translate.cjs from the WebGL2 baseline ${BASELINE.slice(0, 7)}.\n${lines.join('\n')}\n\nexport const WGSL = {\n${entries.join(',\n')}\n};\n`);
  console.log(`${entries.length} programs, ${files.size} modules → ${path.relative(root, dir)}`);
}
main();
