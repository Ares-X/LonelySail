// Input: NUL-separated paths changed by this PR's merge. Output: a GitHub Actions matrix.
'use strict';

const fs = require('node:fs');
const changed = fs.readFileSync(0, 'utf8').split('\0').filter(Boolean);
const groups = {
  'web-entry': ['departure', 'recovery', 'retry', 'offline', 'website'],
  'harbour-scene': ['web', 'offline', 'srgb-recovery'],
  'camp-voyage': ['desktop-web', 'touch-offline']
};
function jobsFor(check) {
  if (!groups[check]) return [{label:check, check}];
  return groups[check].map(group => ({label:check+' / '+group, check, group}));
}
const checks = [];
const shared = ['src/game-entry.js', 'tools/bundle-game.cjs', 'tools/build-game.cjs',
  'tools/qa-build.cjs', 'tools/qa-bundle.cjs', 'tools/browser.cjs', '.github/workflows/check.yml',
  '.github/ci/chromium.cjs', '.github/ci/select-gameplay.cjs', 'package.json', 'package-lock.json'];
function touched(paths) {
  return paths.some(path => changed.some(file => path.endsWith('/') ? file.startsWith(path) : file === path));
}
const runAll = process.argv[2] === 'main' || touched(shared);
const entry = ['src/page.html', 'src/startup/', 'src/styles/', 'src/views/', 'tools/web-entry-smoke.cjs', 'tools/game-runtime.cjs'];
const entryAssets = ['assets/audio/', 'assets/ui/', 'assets/fonts/'];
const website = ['website/', 'assets/discover/', 'tools/build-website.cjs', 'tools/website-passages.cjs', 'tools/website-locales.cjs'];
if (runAll || touched(entry)) checks.push(...jobsFor('web-entry'));
else {
  // This group loads the web edition and the downloaded HTML, then opens
  // images and decodes the recordings with external requests disabled.
  if (touched(entryAssets)) checks.push({label:'web-entry / offline', check:'web-entry', group:'offline'});
  if (touched(website)) checks.push({label:'web-entry / website', check:'web-entry', group:'website'});
}
const scenarios = {
  'local-cache': ['tools/local-cache.cjs', 'tools/local-cache.test.cjs', '.github/cloudflare/_headers'],
  castoff: ['src/core/', 'src/input/', 'src/voyage/', 'src/vessels/', 'src/world/', 'assets/vessels/'],
  'interface-input': [
    'src/input/', 'src/ui/', 'src/voyage/state.js', 'src/voyage/simulation.js',
    'src/startup/frame-loop.js', 'src/voyage/anchorage.js', 'src/navigation/pilotage.js'
  ],
  'chart-share': [
    'src/navigation/', 'src/views/chart.html', 'src/styles/chart.css', 'assets/fonts/',
    'assets/ui/chart-paper.webp', 'assets/ui/chart-landmarks.webp', 'assets/ui/chart-world.webp'
  ],
  'save-archive': ['src/storage/', 'src/journal/'],
  'fish-take': ['src/fishing/', 'src/wildlife/', 'assets/wildlife/'],
  'harbour-freight': ['src/harbour/'],
  'ninth-light': [
    'src/harbour/ninth-light.js', 'src/harbour/ninth-light-book.js', 'src/harbour/ninth-light-text.js',
    'src/harbour/homeward-stories.js', 'src/harbour/longisles-stories.js',
    'src/harbour/ninth-light-stations.js', 'src/harbour/ninth-light-relic.js', 'src/harbour/shore-salvage.js',
    'src/harbour/contracts.js', 'src/harbour/contract-books.js', 'src/harbour/port-office.js',
    'src/camping/life.js', 'src/camping/shore.js', 'src/storage/', 'src/styles/port.css'
  ],
  'weather-survey': [
    'src/harbour/contracts.js', 'src/harbour/contract-catalog.js',
    'src/harbour/weather-survey.js', 'src/harbour/port-office.js', 'src/views/port-office.html',
    'src/storage/save-archive.js'
  ],
  'camp-voyage': ['src/camping/', 'src/render/scene/camp.js', 'assets/camp/'],
  'harbour-scene': ['src/render/', 'src/shaders/', 'assets/coast/', 'assets/harbour/'],
  'sail-audio': ['src/audio/', 'assets/audio/'],
  'bird-night-audio': ['src/wildlife/seabirds.js', 'src/audio/soundscape.js'],
  'community-bottles': ['backend/', 'src/community/']
};
for (const [name, inputs] of Object.entries(scenarios)) {
  const paths = [...inputs, 'tools/' + name + '-smoke.cjs'];
  if (runAll || touched(paths)) {
    checks.push(...jobsFor(name));
  }
}
// Short related scripts share one job and run in turn.
const suites = {
  'save-recovery': {scripts:['voyage-storage', 'ledger-upgrade', 'save-album'], inputs:['src/storage/', 'src/journal/']},
  'harbour-contracts': {scripts:['post-office', 'port-finance', 'mail-relay'], inputs:['src/harbour/']},
  'graphics-recovery': {
    scripts:['renderer-recovery'],
    inputs:['src/startup/', 'src/render/startup.js', 'src/render/targets.js', 'src/render/context.js']
  }
};
for (const [label, {scripts, inputs}] of Object.entries(suites)) {
  if (runAll || touched([...inputs, ...scripts.map(name => 'tools/' + name + '-smoke.cjs')])) {
    checks.push({label, check:scripts.join(' ')});
  }
}
process.stdout.write(JSON.stringify({include:checks}));
