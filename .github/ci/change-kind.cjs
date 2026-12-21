// NUL-separated changed paths in, what they can affect out:
//   docs  no build or check reads them
//   site  the separate website, which publishes from release/next; the live game is the same bytes
//   game  everything else, and an empty list
'use strict';

const fs = require('node:fs');
const media = /^docs\/.*\.(?:gif|jpe?g|mp4|png|svg|webm|webp)$/;
// The sea encounter test reads its approved copy from here.
const tested = new Set(['docs/sea-encounter-copy.md']);
const isDoc = file => !tested.has(file) && (media.test(file) || (/\.md$/.test(file) && !file.startsWith('website/')));

function changeKind(files) {
  if (!files.length) return 'game';
  if (files.every(isDoc)) return 'docs';
  return files.every(file => isDoc(file) || file.startsWith('website/')) ? 'site' : 'game';
}

module.exports = {changeKind};
if (require.main === module) console.log(changeKind(fs.readFileSync(0, 'utf8').split('\0').filter(Boolean)));
