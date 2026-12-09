'use strict';

// Ratchet for #244: import cycles in src/ may only shrink. When a change lowers
// a number, lower its limit here too.
const path = require('node:path');
const assert = require('node:assert/strict');
const esbuild = require('esbuild');

const limits = {largestCycle: 33, filesInCycles: 63, upwardEdges: 4};
// Lower layers should not reach back up; directories not listed sit in layer 3.
const layers = {core: 0, world: 1, vessels: 1, shaders: 1, render: 2, voyage: 2, ui: 4, startup: 4};
// These files in voyage/ are gameplay, not simulation: they sit with the other game systems.
const gameplayVoyage = new Set(['anchorage', 'cabin', 'deck-walk', 'home-bay', 'position', 'routes', 'survival', 'temple-view']
  .map(name => 'src/voyage/' + name + '.js'));
const layer = file => gameplayVoyage.has(file) ? 3 : layers[file.split('/')[1]] ?? 3;

const {metafile} = esbuild.buildSync({
  absWorkingDir: path.join(__dirname, '..'), entryPoints: ['src/game-entry.js', 'src/startup/spectator.js'],
  bundle: true, write: false, metafile: true, outdir: 'graph', logLevel: 'silent', loader: {'.wgsl': 'text'}
});
const imports = new Map(Object.entries(metafile.inputs).map(([file, input]) =>
  [file, input.imports.map(i => i.path).filter(to => metafile.inputs[to])]));

// Tarjan's strongly connected components.
const index = new Map(), low = new Map(), stack = [], open = new Set(), cycles = [];
function visit(file) {
  low.set(file, index.size); index.set(file, index.size); stack.push(file); open.add(file);
  for (const next of imports.get(file)) {
    if (!index.has(next)) { visit(next); low.set(file, Math.min(low.get(file), low.get(next))); }
    else if (open.has(next)) low.set(file, Math.min(low.get(file), index.get(next)));
  }
  if (low.get(file) !== index.get(file)) return;
  const component = stack.splice(stack.indexOf(file));
  component.forEach(member => open.delete(member));
  if (component.length > 1) cycles.push(new Set(component));
}
for (const file of imports.keys()) if (!index.has(file)) visit(file);

const found = {
  largestCycle: Math.max(0, ...cycles.map(c => c.size)),
  filesInCycles: cycles.reduce((sum, c) => sum + c.size, 0),
  upwardEdges: cycles.reduce((sum, c) => sum + [...c].reduce((n, from) =>
    n + imports.get(from).filter(to => c.has(to) && layer(to) > layer(from)).length, 0), 0)
};
for (const [name, limit] of Object.entries(limits)) {
  assert.ok(found[name] <= limit, `Import graph: ${name} is ${found[name]}, limit ${limit}. ` +
    'Import from a lower layer or move the shared data down instead of closing a new cycle.');
}
console.log('Import graph:', JSON.stringify(found));

// An export nothing else names is dead code: delete it, or drop `export` if the file still uses it.
const fs = require('node:fs');
const {execFileSync} = require('node:child_process');
const root = path.join(__dirname, '..');
const sources = new Map(execFileSync('git', ['ls-files', 'src', 'tools', 'website', '.github'], {cwd: root, encoding: 'utf8'})
  .split('\n').filter(file => /\.(js|cjs|mjs|html)$/.test(file)).map(file => [file, fs.readFileSync(path.join(root, file), 'utf8')]));
const deadExports = [];
for (const [file, text] of sources) {
  if (!file.startsWith('src/') || !file.endsWith('.js')) continue;
  const names = [...text.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([\w$]+)/gm)].map(m => m[1]);
  for (const [, list] of text.matchAll(/^export\s*\{([^}]*)\}/gm)) names.push(...list.split(',').map(part => part.trim().split(/\s+as\s+/).pop()).filter(Boolean));
  for (const name of names) {
    const word = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}(?![\\w$])`);
    if (![...sources].some(([other, body]) => other !== file && word.test(body))) deadExports.push(`${file}: ${name}`);
  }
}
assert.deepEqual(deadExports, [], 'Exports no other file uses. Delete them, or drop `export` if the module still needs them.');
