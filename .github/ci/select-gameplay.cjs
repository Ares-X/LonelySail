// Input: NUL-separated paths changed by this PR's merge. Output: a GitHub Actions matrix.
'use strict';

const fs = require('node:fs');
const changed = fs.readFileSync(0, 'utf8').split('\0').filter(Boolean);
const groups = {
  'web-entry': ['departure', 'recovery', 'retry', 'offline', 'website'],
  'harbour-scene': ['web', 'offline'],
  'camp-voyage': ['desktop-web', 'touch-offline']
};
function jobsFor(check) {
  if (!groups[check]) return [{label:check, check}];
  return groups[check].map(group => ({label:check+' / '+group, check, group}));
}
const checks = [];
const shared = ['src/game-entry.js', 'tools/bundle-game.cjs', 'tools/build-game.cjs',
  'tools/qa-build.cjs', 'tools/qa-bundle.cjs', 'tools/browser.cjs', '.github/workflows/check.yml',
  '.github/ci/chromium.cjs', '.github/ci/select-gameplay.cjs', 'package.json', 'package-lock.json',
  'assets.lock.json', 'tools/prepare-assets.cjs'];
function touched(paths) {
  return paths.some(path => changed.some(file => path.endsWith('/') ? file.startsWith(path) : file === path));
}
const runAll = process.argv[2] === 'main' || touched(shared);
const entry = ['src/page.html', 'src/startup/', 'src/styles/', 'src/views/', 'tools/web-entry-smoke.cjs', 'tools/game-runtime.cjs'];
const website = ['website/', 'tools/build-website.cjs', 'tools/website-passages.cjs', 'tools/website-locales.cjs'];
if (runAll || touched(entry)) checks.push(...jobsFor('web-entry'));
else if (touched(website)) checks.push({label:'web-entry / website', check:'web-entry', group:'website'});
const scenarios = {
  'local-cache': ['tools/local-cache.cjs', 'tools/local-cache.test.cjs', 'tools/local-cache-smoke.cjs', 'src/startup/web-entry.js', '.github/cloudflare/_headers'],
  castoff: ['src/core/', 'src/input/', 'src/voyage/', 'src/vessels/', 'src/world/'],
  'interface-input': [
    'src/input/', 'src/ui/', 'src/voyage/state.js', 'src/voyage/simulation.js',
    'src/startup/frame-loop.js', 'src/voyage/anchorage.js', 'src/navigation/pilotage.js'
  ],
  'chart-share': ['src/navigation/', 'src/views/chart.html', 'src/styles/chart.css'],
  'save-archive': ['src/storage/', 'src/journal/'],
  'fish-take': ['src/fishing/', 'src/wildlife/'],
  'harbour-freight': ['src/harbour/'],
  'weather-survey': [
    'src/harbour/contracts.js', 'src/harbour/contract-catalog.js',
    'src/harbour/weather-survey.js', 'src/harbour/port-office.js', 'src/views/port-office.html',
    'src/storage/save-archive.js'
  ],
  'camp-voyage': ['src/camping/', 'src/render/scene/camp.js'],
  'harbour-scene': ['src/render/', 'src/shaders/'],
  observer: ['src/render/', 'src/shaders/', 'src/startup/spectator.js', 'src/voyage/observer-scene.js', 'tools/game-runtime.cjs', 'tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs', 'tools/website-passages.cjs'],
  'sail-audio': ['src/audio/'],
  'bird-night-audio': ['src/wildlife/seabirds.js', 'src/audio/soundscape.js'],
  'community-bottles': ['backend/', 'src/community/'],
  'story-pipeline': ['src/story/', 'content/story/', 'tools/story-content.cjs']
};
for (const [name, inputs] of Object.entries(scenarios)) {
  const paths = [...inputs, 'tools/' + name + '-smoke.cjs'];
  if (runAll || touched(paths)) {
    checks.push(...jobsFor(name));
  }
}
// Short related scripts share one job and run in turn.
const suites = {
  'save-recovery': {scripts:['voyage-storage', 'ledger-upgrade', 'save-album', 'voyage-slot'], inputs:['src/storage/', 'src/journal/']},
  'harbour-contracts': {scripts:['post-office', 'port-finance', 'mail-relay'], inputs:['src/harbour/']},
  'graphics-recovery': {
    scripts:['renderer-recovery', 'startup', 'webgl2-fallback'],
    inputs:['src/startup/', 'src/render/startup.js', 'src/render/targets.js', 'src/render/context.js', 'src/render/gpu.js', 'src/render/gpu-common.js',
      'src/render/gpu-webgpu.js', 'src/render/gpu-webgl2.js', 'tools/wgsl-glsl.cjs']
  }
};
for (const [label, {scripts, inputs}] of Object.entries(suites)) {
  if (runAll || touched([...inputs, ...scripts.map(name => 'tools/' + name + '-smoke.cjs')])) {
    checks.push({label, check:scripts.join(' ')});
  }
}
process.stdout.write(JSON.stringify({include:checks}));
