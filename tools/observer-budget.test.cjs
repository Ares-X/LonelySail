// Ratchet for the website observer (#244). It only shows the sea: its bundle stays
// within budget, and the gameplay it still drags in may only shrink.
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {bundleObserver} = require('./game-runtime.cjs');

const maxBytes = 2450000;
// Files per gameplay directory still reachable from the observer. Lower these as
// they are cut loose; a directory not listed here may not enter at all.
const leftovers = {audio:6, camping:6, community:6, fishing:7, harbour:14, input:1, journal:4, navigation:3, storage:5};
const scenery = new Set(['core', 'render', 'shaders', 'startup', 'ui', 'vessels', 'voyage', 'wildlife', 'world']);

test('the website observer neither outgrows its budget nor gains gameplay modules', () => {
  const {code, sources} = bundleObserver();
  const found = {};
  for (const file of sources) {
    const [root, directory] = file.split('/');
    if (root === 'src' && !scenery.has(directory)) (found[directory] ??= []).push(file);
  }
  for (const [directory, files] of Object.entries(found)) {
    assert.ok(files.length <= (leftovers[directory] ?? 0),
      `The observer reaches ${files.length} files in src/${directory}/ (limit ${leftovers[directory] ?? 0}). ` +
      'Pass what the scene needs in from the game entry instead of importing gameplay:\n' + files.join('\n'));
  }
  const bytes = Buffer.byteLength(code);
  assert.ok(bytes <= maxBytes, `The observer bundle is ${bytes} bytes, budget ${maxBytes}. ` +
    'Raise the budget only for scenery it really shows.');
});
