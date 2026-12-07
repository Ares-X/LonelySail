'use strict';

const fs = require('node:fs');
const path = require('node:path');

const [snapshot, output] = process.argv.slice(2);
if (!snapshot || !output) throw new Error('Usage: node build.cjs <last Pages checkout> <output directory>');

// Build from the final playable Pages revision. Its classic scripts group some
// save declarations with unrelated renderers or DOM bindings in the same file.
function read(file, before) {
  const source = fs.readFileSync(path.join(snapshot, 'src', file), 'utf8');
  if (!before) return source;
  const end = source.indexOf('\n' + before);
  if (end === -1) throw new Error('Missing archive boundary in ' + file);
  return source.slice(0, end);
}

const archive = [
  read('fishing/grounds-and-gear.js'), read('fishing/angling.js'),
  read('harbour/fish-market.js'), read('harbour/treasury.js'),
  read('harbour/offshore-mail.js', 'const Mailwatch ='),
  read('harbour/shore-salvage.js'), read('vessels/shipyard.js', 'function createTillerSleeve('),
  read('journal/naturalist.js', "byId('nature-shutter')"),
  read('storage/ledger.js'), read('storage/save-archive.js', 'const MailboatWater ='),
];

fs.mkdirSync(output, {recursive: true});
for (const entry of ['index.html', 'lonelysail.html', 'lone_sail_v2.html']) {
  fs.copyFileSync(path.join(__dirname, 'index.html'), path.join(output, entry));
}
fs.copyFileSync(path.join(__dirname, 'save-export.html'), path.join(output, 'save-export.html'));
fs.writeFileSync(path.join(output, 'archive.js'), archive.join('\n'));
