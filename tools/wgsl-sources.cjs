'use strict';

// The WGSL modules under src/shaders/wgsl as a bundle ships them: minified, and for an entry that draws only some
// of the programs, limited to those. src/shaders/wgsl/index.js (written by tools/webgpu/translate.cjs) imports each
// module under a name and maps a program id to the names of its vertex and fragment modules.

const fs = require('node:fs');
const path = require('node:path');
const {minifyAll} = require('./minify-wgsl.cjs');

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
  const chosen = ids ? programs.filter(program => ids.includes(program.id)) : programs, filesOf = list => [...new Set(list.flatMap(program => [program.vert, program.frag]))];
  // The short names come from every module, so a program reads the same in a bundle that ships only some of them.
  const files = filesOf(programs), texts = minifyAll(files.map(file => readModule(dir, file)));
  const all = Object.fromEntries(files.map((file, i) => [file, texts[i]]));
  return {modules:Object.fromEntries(filesOf(chosen).map(file => [file, all[file]])), programs:chosen};
}

// A function body is one line of a minified module. The lines that several modules carry (what they include from one
// file, mostly) ship once, in `common`, and stand in the modules as `#<line number>`.
function shareLines(modules) {
  const carriers = new Map(), common = [], numbers = new Map();
  for (const text of Object.values(modules)) for (const line of new Set(text.split('\n'))) if (line.length > 40) carriers.set(line, (carriers.get(line) ?? 0) + 1);
  const shared = Object.fromEntries(Object.entries(modules).map(([file, text]) => [file, text.split('\n').map(line => {
    if (!(carriers.get(line) > 1)) return line;
    if (!numbers.has(line)) numbers.set(line, common.push(line) - 1);
    return '#' + numbers.get(line);
  }).join('\n')]));
  return {common:common.join('\n'), shared};
}

// Writes the shipped modules and an index for them into `target` (a copy of the sources, not the repository's own). Each
// program carries its id, by which the WebGL2 backend finds its GLSL. The index puts the shared lines back.
function stageShaders(source, target, ids) {
  const {modules, programs} = shippedPrograms(source, ids), {common, shared} = shareLines(modules), names = new Map();
  for (const [name, file] of Object.entries(readIndex(source).files)) if (modules[file]) names.set(file, name);
  for (const entry of fs.readdirSync(target)) if (entry.endsWith('.wgsl')) fs.rmSync(path.join(target, entry));
  for (const [file, text] of Object.entries(shared)) fs.writeFileSync(path.join(target, file), text);
  fs.writeFileSync(path.join(target, 'common-lines.wgsl'), common);
  fs.writeFileSync(path.join(target, 'index.js'), [...names].map(([file, name]) => `import ${name} from './${file}';`).join('\n') +
    "\nimport common from './common-lines.wgsl';\n\nconst lines = common.split('\\n'), whole = text => text.replace(/^#(\\d+)$/gm, (_, line) => lines[line]);\n" +
    'export const WGSL = {\n' + programs.map(({id, vert, frag}) => `  "${id}": {id:"${id}", vert:whole(${names.get(vert)}), frag:whole(${names.get(frag)})}`).join(',\n') + '\n};\n');
}

module.exports = {readModule, shippedPrograms, stageShaders};
