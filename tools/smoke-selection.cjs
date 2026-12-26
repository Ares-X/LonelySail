// The browser smokes worth running locally for a change: at most three, taken from the CI selector.
'use strict';

const {isDeepStrictEqual} = require('node:util');
const {select, sharedWitnesses} = require('../.github/ci/select-gameplay.cjs');

// Registering a Wiki unit test in the existing `node --test` command does not touch
// gameplay, unlike changing the rest of package.json or the lockfile.
function packageCheck(json) {
  const value = JSON.parse(json);
  if (typeof value.scripts?.['check:steps'] !== 'string') return null;
  const steps = value.scripts['check:steps'].split(' && ');
  const command = steps.pop();
  if (!/^node --test(?: [\w./-]+)+$/.test(command)) return null;
  value.scripts['check:steps'] = steps.join(' && ');
  return {value, tests:command.slice('node --test '.length).split(' ')};
}

function changedCheckPaths(files, before, after) {
  if (!files.includes('package.json') || !before || !after) return files;
  const original = packageCheck(before), edited = packageCheck(after);
  if (!original || !edited || !isDeepStrictEqual(original.value, edited.value)) return files;
  const tests = [...original.tests];
  let newWikiTest = false;
  for (const test of edited.tests) {
    if (test === tests[0]) tests.shift();
    else if (/^tools\/website-[a-z-]+\.test\.cjs$/.test(test) && !original.tests.includes(test)) newWikiTest = true;
    else return files;
  }
  if (tests.length || !newWikiTest) return files;
  return files.map(file => file === 'package.json' ? 'tools/website-check.cjs' : file);
}

function pickSmokes(files, matches = () => true, exists = () => true) {
  const fullMatrix = select([], 'main');
  const picks = new Map();
  const edited = [];
  let shared = false;
  for (const file of files) {
    const script = file.match(/^tools\/(.+)-smoke\.cjs$/);
    if (script && script[1] !== 'run-all') {
      // Removing an unregistered smoke retires it. Still report a missing script named by the matrix.
      if (exists(file) || fullMatrix.some(job => job.check.split(' ').includes(script[1]))) edited.push(script[1]);
      continue;
    }
    const selected = select([file]);
    if (selected.length === fullMatrix.length) {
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
  // Keep the independent Wiki lane, and prove game entry when its base is shared.
  // Neither can be pushed out by script ranking on a mixed change.
  const fixed = [];
  if (shared || picks.delete('wiki')) fixed.push({name:'wiki'});
  if (shared) {
    picks.delete('wiki');
    const entry = picks.get('web-entry');
    picks.delete('web-entry');
    const allEntryGroups = entry?.score === Infinity;
    fixed.push(allEntryGroups ? {name:'web-entry'} : {name:'web-entry', group:'departure'});
    const witnesses = new Map();
    for (const file of files) {
      const smoke = sharedWitnesses.get(file);
      if (smoke && !(allEntryGroups && smoke.name === 'web-entry')) {
        witnesses.set(smoke.name, smoke);
        if (smoke.name !== 'web-entry') picks.delete(smoke.name);
      }
    }
    fixed.push(...witnesses.values());
  }
  return plan([...fixed, ...rank(picks)].filter(({name}) => matches(name + '-smoke.cjs')));
}

function rank(picks) {
  return [...picks.values()].sort((a, b) => b.score - a.score || 0).map(({name, group}) => ({name, group}));
}

function plan(ranked) {
  return {run:ranked.slice(0, 3), skipped:ranked.slice(3).map(({name, group}) => group ? name + ' / ' + group : name)};
}

module.exports = {changedCheckPaths, pickSmokes};
