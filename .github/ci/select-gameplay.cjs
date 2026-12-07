// Input: NUL-separated paths changed by this PR's merge. Output: smoke test names.
'use strict';

const fs = require('node:fs');
const changed = fs.readFileSync(0, 'utf8').split('\0').filter(Boolean);
const promotion = process.argv[2] === 'main';
const checks = new Set(['web-entry']);
const scenarios = [
  ['castoff', /^(?:src\/(?:core|input|voyage|vessels|world)|assets\/vessels)\//],
  ['chart-share', /^src\/(?:navigation\/|views\/chart\.html|styles\/chart\.css)/],
  ['save-archive', /^src\/(?:storage|journal)\//],
  ['fish-take', /^(?:src\/(?:fishing|wildlife)|assets\/wildlife)\//],
  ['harbour-freight', /^src\/harbour\//],
  ['camp-voyage', /^(?:src\/camping\/|src\/render\/scene\/camp|assets\/camp\/)/],
  ['harbour-scene', /^(?:src\/(?:render|shaders)|assets\/(?:coast|harbour))\//],
  ['sail-audio', /^src\/audio\//],
  ['community-bottles', /^(?:backend\/|src\/community\/)/],
];
for (const [name, pattern] of scenarios) {
  if (promotion || changed.some(file => pattern.test(file) || file === 'tools/' + name + '-smoke.cjs')) checks.add(name);
}
process.stdout.write(JSON.stringify([...checks]));
