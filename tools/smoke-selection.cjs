// The browser smokes worth running locally for a change: at most three, taken from the CI selector.
'use strict';

const {execFileSync} = require('node:child_process');
const path = require('node:path');

const selector = path.join(__dirname, '../.github/ci/select-gameplay.cjs');

function jobs(files, mode) {
  return JSON.parse(execFileSync(process.execPath, [selector, ...(mode ? [mode] : [])],
    {input:files.map(file => file + '\0').join(''), encoding:'utf8'})).include;
}

function pickSmokes(files) {
  const fullMatrix = jobs([], 'main').length;
  const picks = new Map();
  const edited = [];
  let shared = false;
  for (const file of files) {
    const script = file.match(/^tools\/(.+)-smoke\.cjs$/);
    if (script && script[1] !== 'run-all') {
      edited.push(script[1]);
      continue;
    }
    const selected = jobs([file]);
    if (selected.length === fullMatrix) {
      shared = true;
      continue;
    }
    // A file that selects few scripts says more about each of them.
    const scripts = new Map();
    for (const {check, group} of selected) {
      for (const name of check.split(' ')) if (!scripts.has(name)) scripts.set(name, group);
    }
    for (const [name, group] of scripts) {
      const pick = picks.get(name) || {name, group, score:0};
      pick.score += 1 / scripts.size;
      picks.set(name, pick);
    }
  }
  // An edited script runs first, with all of its groups.
  for (const name of edited) picks.set(name, {name, score:Infinity});
  // The shared build chain selects everything; locally, just prove the game still starts.
  if (!picks.size && shared) picks.set('web-entry', {name:'web-entry', group:'departure'});
  const ranked = [...picks.values()].sort((a, b) => b.score - a.score || 0)
    .map(({name, group}) => ({name, group}));
  return {run:ranked.slice(0, 3), skipped:ranked.slice(3).map(pick => pick.name)};
}

module.exports = {pickSmokes};
