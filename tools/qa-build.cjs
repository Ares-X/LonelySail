'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {createHash, randomUUID} = require('node:crypto');
const {renderBuild} = require('./build-game.cjs');

const root = path.resolve(__dirname, '..');

// Share one current standalone build between individual tools and the full smoke suite.
function cacheStamp(fingerprint, file) {
  const stat=fs.statSync(file,{bigint:true});
  return [fingerprint,stat.dev,stat.ino,stat.size,stat.mtimeNs].join(':');
}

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
  for (const source of ['src','assets','content','package-lock.json','tools/chart-survey-host.mjs','tools/chart-atlas.mjs','tools/story-content.cjs','tools/build-game.cjs','tools/bundle-game.cjs','tools/game-runtime.cjs',
    'tools/harbour-chest-textures.cjs','tools/qa-bundle.cjs','tools/qa-bindings.cjs','tools/qa-build.cjs','tools/wgsl-sources.cjs','tools/minify-wgsl.cjs']) track(source);
  const fingerprint = hash.digest('hex');
  if (fs.existsSync(file) && fs.existsSync(stamp) && fs.readFileSync(stamp,'utf8')===cacheStamp(fingerprint,file)) return file;
  fs.mkdirSync(dir,{recursive:true});
  const temporary = file + '.' + randomUUID();
  try {
    fs.writeFileSync(temporary, renderBuild(false,{diagnostics:true}).get('lonelysail.html'));
    // Capture the new file's identity before publication so a concurrent build
    // cannot leave a matching input stamp beside a different HTML file.
    fs.writeFileSync(temporary+'.stamp',cacheStamp(fingerprint,temporary));
    fs.renameSync(temporary, file);
    fs.renameSync(temporary+'.stamp', stamp);
  } finally {
    fs.rmSync(temporary,{force:true});
    fs.rmSync(temporary+'.stamp',{force:true});
  }
  return file;
}

const qaGameURL = file => pathToFileURL(path.resolve(file || qaGamePath())).href;

module.exports = {qaGamePath, qaGameURL};
