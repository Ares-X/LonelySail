'use strict';

// The WGSL modules under src/shaders/wgsl as a bundle ships them: minified, and for an entry that draws only some
// of the programs, limited to those. src/shaders/wgsl/index.js (written by tools/webgpu/translate.cjs) imports each
// module under a name and maps a program id to the names of its vertex and fragment modules.

const fs = require('node:fs');
const path = require('node:path');
const {minify} = require('./minify-wgsl.cjs');

function readIndex(dir) {
  const index = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
  const files = Object.fromEntries([...index.matchAll(/^import (\w+) from '\.\/(.+)';$/gm)].map(m => [m[1], m[2]]));
  const programs = [...index.matchAll(/"([\w-]+)": \{vert:(\w+), frag:(\w+)\}/g)].map(m => ({id:m[1], vert:files[m[2]], frag:files[m[3]]}));
  return {files, programs};
}

// A module's text with each `//!include <file>` line replaced by that file of the same directory. WGSL has no imports;
// this is how two modules share one function (hull-section.wgsl).
function readModule(dir, file) {
  return fs.readFileSync(path.join(dir, file), 'utf8').replace(/^\/\/!include (\S+)$/gm, (_, part) => readModule(dir, part));
}

// Every program's modules as shipped: {modules:{file:text}, programs:[{id, vert, frag}]} for the given program ids (all when omitted).
function shippedPrograms(dir, ids) {
  const {programs} = readIndex(dir);
  const unknown = (ids ?? []).filter(id => !programs.some(program => program.id === id));
  if (unknown.length) throw Error('No such shader program: ' + unknown.join(', '));
  const chosen = ids ? programs.filter(program => ids.includes(program.id)) : programs, modules = {};
  for (const program of chosen) for (const file of [program.vert, program.frag]) modules[file] ??= minify(readModule(dir, file));
  return {modules, programs:chosen};
}

// Writes the shipped modules and an index for them into `target` (a copy of the sources, not the repository's own). Each
// program carries its id, by which the WebGL2 backend finds its GLSL.
function stageShaders(source, target, ids) {
  const {modules, programs} = shippedPrograms(source, ids), names = new Map();
  for (const [name, file] of Object.entries(readIndex(source).files)) if (modules[file]) names.set(file, name);
  for (const entry of fs.readdirSync(target)) if (entry.endsWith('.wgsl')) fs.rmSync(path.join(target, entry));
  for (const [file, text] of Object.entries(modules)) fs.writeFileSync(path.join(target, file), text);
  fs.writeFileSync(path.join(target, 'index.js'), [...names].map(([file, name]) => `import ${name} from './${file}';`).join('\n') +
    '\n\nexport const WGSL = {\n' + programs.map(({id, vert, frag}) => `  "${id}": {id:"${id}", vert:${names.get(vert)}, frag:${names.get(frag)}}`).join(',\n') + '\n};\n');
}

module.exports = {readModule, shippedPrograms, stageShaders};
