// NUL-separated changed paths in, what they can affect out:
//   docs  no build or check reads them
//   site  the separate website, which publishes from release/next, and the CI files and unit tests: checked there,
//         but the live game is the same bytes
//   game  everything else, and an empty list
'use strict';

const fs = require('node:fs');
const media = /^docs\/.*\.(?:gif|jpe?g|mp4|png|svg|webm|webp)$/;
// The sea encounter test reads its approved copy from here.
const tested = new Set(['docs/sea-encounter-copy.md']);
const isDoc = file => !tested.has(file) && (media.test(file) || (/\.md$/.test(file) && !file.startsWith('website/')));

// .github/cloudflare ships with the game, so it stays out.
const isAside = file => /^(?:website|\.github\/(?:ci|workflows))\/|^tools\/[^/]+\.test\.[cm]?js$/.test(file);

function changeKind(files) {
  if (!files.length) return 'game';
  if (files.every(isDoc)) return 'docs';
  return files.every(file => isDoc(file) || isAside(file)) ? 'site' : 'game';
}

module.exports = {changeKind};
if (require.main === module) console.log(changeKind(fs.readFileSync(0, 'utf8').split('\0').filter(Boolean)));
