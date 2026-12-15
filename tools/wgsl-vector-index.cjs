'use strict';

// A vector read by constant index (`v[1u]`) instead of a swizzle (`v.y`). iOS 18 Safari keeps such a vector in
// stack memory, one slot per inlined copy of the function that reads it, and a noise hash inlined a few hundred
// times then overflows the fragment stack ("Fragment function exceeds available stack space", #506). Swizzles stay
// in registers on every backend. `node tools/wgsl-vector-index.cjs --fix` rewrites the sources in place.

const fs = require('node:fs');
const path = require('node:path');

const COMPONENTS = 'xyzw';
const DIR = path.join(__dirname, '../src/shaders/wgsl');

// Names declared with a vector type (parameters, struct fields, typed var/let, pointers to vectors, var/let from a vector constructor).
function vectorNames(source) {
  const names = new Set();
  for (const match of source.matchAll(/(?:^|[\s(,{])(\w+)\s*:\s*(?:ptr<function,\s*)?vec[234]<[fiuh]\w*>/gm)) names.add(match[1]);
  for (const match of source.matchAll(/\b(?:let|var)\s+(\w+)\s*=\s*vec[234]/g)) names.add(match[1]);
  return names;
}

const INDEXED = /(\(\*(\w+)\)|\b(\w+))\[([0-3])u?\]/g;

function rewrite(source) {
  const names = vectorNames(source);
  return source.replace(INDEXED, (all, base, pointer, name, index) => names.has(pointer || name) ? `${base}.${COMPONENTS[index]}` : all);
}

// [{file, line, text}] for every constant-indexed vector read in the shader sources.
function findings(dir = DIR) {
  const out = [];
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.wgsl')).sort()) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8'), names = vectorNames(source);
    source.split('\n').forEach((text, i) => {
      for (const match of text.matchAll(INDEXED)) if (names.has(match[2] || match[3])) out.push({file, line:i + 1, text:match[0]});
    });
  }
  return out;
}

module.exports = {rewrite, findings};

if (require.main === module) {
  if (process.argv.includes('--fix')) {
    for (const file of fs.readdirSync(DIR).filter(name => name.endsWith('.wgsl'))) {
      const full = path.join(DIR, file), source = fs.readFileSync(full, 'utf8'), fixed = rewrite(source);
      if (fixed !== source) fs.writeFileSync(full, fixed);
    }
  }
  const found = findings();
  for (const {file, line, text} of found) console.error(`src/shaders/wgsl/${file}:${line}: ${text} — use a swizzle (.x .y .z .w); see tools/wgsl-vector-index.cjs`);
  process.exitCode = found.length ? 1 : 0;
}
