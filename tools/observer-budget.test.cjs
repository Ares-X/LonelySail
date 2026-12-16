// The website observer shows the sea alone (#244): its bundle stays within budget and
// carries no gameplay. Scenery reads gameplay through src/voyage/aboard.js instead.
'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const {bundleObserver} = require('./game-runtime.cjs');
const {passages} = require('./website-passages.cjs');

const maxBytes = 1800000;
const scenery = new Set(['core', 'render', 'shaders', 'vessels', 'wildlife', 'world']);
// The few files outside those directories that the scene is made of.
const stage = new Set(['harbour/port', 'startup/cover-state', 'startup/runtime-status', 'startup/spectator', 'storage/keys', 'ui/dom',
  'voyage/aboard', 'voyage/activity', 'voyage/camera', 'voyage/catalog', 'voyage/observer-scene', 'voyage/sea-state', 'voyage/simulation',
  'voyage/state'].map(name => 'src/' + name + '.js'));

test('the website observer stays within budget and carries no gameplay', () => {
  const {code, sources} = bundleObserver();
  const gameplay = sources.filter(file => file.startsWith('src/') && !scenery.has(file.split('/')[1]) && !stage.has(file));
  assert.deepEqual(gameplay, [], 'The observer reaches gameplay. Read it through src/voyage/aboard.js instead.');
  for (const {shot} of passages) assert.ok(code.includes(JSON.stringify(shot.route)), shot.route);
  assert.ok(!code.includes('南冠极陆 · 陆架进岸'), 'The observer must not carry the player-only southern ice scene');
  const bytes = Buffer.byteLength(code);
  assert.ok(bytes <= maxBytes, `The observer bundle is ${bytes} bytes, budget ${maxBytes}. ` +
    'Raise the budget only for scenery it really shows.');
});
