'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {renderBuild} = require('./build-game.cjs');

const root = path.resolve(__dirname, '..');

// Share one current standalone build between individual tools and the full smoke suite.
function qaGamePath() {
  const dir = path.join(root, 'output', 'qa');
  const file = path.join(dir, 'lonelysail.html');
  const stamp = path.join(dir, 'inputs.sha256');
  const hash = createHash('sha256');
  function track(relative) {
    const absolute = path.join(root, relative);
    const stat = fs.statSync(absolute);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(absolute).sort()) track(path.join(relative, entry));
    } else hash.update(JSON.stringify([relative,stat.size,stat.mtimeMs,stat.ctimeMs]));
  }
  for (const source of ['src','assets','tools/runtime','package-lock.json','tools/build-game.cjs','tools/bundle-game.cjs',
    'tools/qa-bundle.cjs','tools/qa-bindings.cjs']) track(source);
  const fingerprint = hash.digest('hex');
  if (fs.existsSync(file) && fs.existsSync(stamp) && fs.readFileSync(stamp,'utf8')===fingerprint) return file;
  fs.mkdirSync(dir,{recursive:true});
  const temporary = file + '.' + randomUUID();
  try {
    fs.writeFileSync(temporary, renderBuild(false,{diagnostics:true}).get('lonelysail.html'));
    fs.renameSync(temporary, file);
    fs.writeFileSync(stamp, fingerprint);
  } finally {fs.rmSync(temporary,{force:true});}
  return file;
}

module.exports = {qaGamePath};
