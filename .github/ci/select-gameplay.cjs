// Changed paths in, browser/release matrix out. CLI input is NUL-separated.
'use strict';

const fs = require('node:fs');
const groups = {
  'web-entry': ['departure', 'recovery', 'retry', 'offline', 'website'],
  'harbour-scene': ['web', 'offline'],
  'camp-voyage': ['desktop-web', 'touch-offline']
};
function jobsFor(check) {
  if (!groups[check]) return [{label:check, check}];
  return groups[check].map(group => ({label:check+' / '+group, check, group}));
}
const sharedWitnesses = new Map([
  ...['tools/bundle-game.cjs', 'tools/build-game.cjs', 'tools/game-runtime.cjs', 'tools/website-passages.cjs']
    .map(file => [file, {name:'web-entry', group:'website'}]),
  ...['tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs'].map(file => [file, {name:'observer'}]),
  ['tools/story-content.cjs', {name:'story-pipeline'}],
  ['.github/cloudflare/_headers', {name:'local-cache'}]
]);
const shared = ['src/game-entry.js', ...sharedWitnesses.keys(),
  'tools/qa-build.cjs', 'tools/qa-bundle.cjs', 'tools/browser.cjs', '.github/workflows/check.yml',
  '.github/ci/chromium.cjs', '.github/ci/select-gameplay.cjs', 'tools/smoke-selection.cjs',
  'tools/run-all-smoke.cjs', 'package.json', 'package-lock.json', 'assets.lock.json',
  'tools/prepare-assets.cjs', 'tools/web-analytics.cjs'];
const entry = ['src/page.html', 'src/startup/', 'src/styles/', 'src/views/',
  'tools/web-entry-smoke.cjs', 'tools/web-seo.cjs'];
const wiki = ['website/', 'tools/build-website.cjs', 'tools/website-locales.cjs',
  'tools/website-check.cjs', 'tools/website-ost.test.cjs', 'tools/wiki-smoke.cjs', '.github/workflows/cloudflare-wiki.yml'];
// Source checks exercise these files without a browser.
const checkSteps = JSON.parse(fs.readFileSync(require.resolve('../../package.json'), 'utf8')).scripts['check:steps'].split(' && ');
const nodeTests = new Set(checkSteps.at(-1).split(' ').slice(2));
const firstHour = 'tools/first-hour-economy.cjs';
if (checkSteps.includes('node ' + firstHour + ' --check')) nodeTests.add(firstHour);
// These diagnostics ship nowhere; Source checks runs their CPU self-test instead of browser smokes.
const goldenTools = new Set(['tools/webgpu/compare.cjs', 'tools/webgpu/golden-scenes.cjs']);
// No build reads Markdown, so documentation and templates never need a browser.
const noBrowser = file => goldenTools.has(file) || /\.md$/.test(file) || /\.test\.(?:cjs|mjs|js)$/.test(file) || nodeTests.has(file);
const matches = (file, input) => input.endsWith('/') ? file.startsWith(input) : file === input;
const scenarios = {
  language: ['src/i18n/', 'src/views/help.html'],
  'local-cache': ['tools/local-cache.cjs', 'tools/local-cache.test.cjs', 'tools/local-cache-smoke.cjs', 'src/startup/web-entry.js', '.github/cloudflare/_headers'],
  castoff: ['src/core/', 'src/input/', 'src/voyage/', 'src/vessels/', 'src/world/'],
  'interface-input': [
    'src/input/', 'src/ui/', 'src/voyage/state.js', 'src/voyage/simulation.js',
    'src/startup/frame-loop.js', 'src/voyage/anchorage.js', 'src/navigation/pilotage.js'
  ],
  'chart-share': ['src/navigation/', 'src/views/chart.html', 'src/styles/chart.css'],
  'chart-survey': ['src/navigation/chart-survey.js', 'src/navigation/chart-paper.js', 'src/navigation/chart-ink.js', 'src/navigation/chart-seas.js',
    'tools/chart-atlas.mjs', 'tools/chart-survey-host.mjs', 'src/navigation/chart.js',
    'src/views/chart.html', 'src/styles/chart.css'],
  'upwind-tacking': ['src/navigation/chart.js', 'src/navigation/pilotage.js', 'src/vessels/sailing.js', 'src/vessels/crew-sheets.js'],
  currents: ['src/world/currents.js', 'src/navigation/pilotage.js', 'src/vessels/sailing.js', 'src/voyage/simulation.js'],
  tide: ['src/world/tide.js', 'src/world/waves.js', 'src/world/coastlines.js', 'src/vessels/sailing.js', 'src/voyage/anchorage.js'],
  'save-archive': ['src/storage/', 'src/journal/'],
  'fish-take': ['src/fishing/', 'src/wildlife/'],
  'tide-line-bluefin': ['src/fishing/angling.js', 'src/wildlife/schools.js', 'src/harbour/fish-market.js'],
  'deep-drop': ['src/fishing/deep-line.js', 'src/fishing/deep-soundings.js', 'src/world/seabed.js'],
  sounding: ['src/fishing/catch-journal.js', 'src/fishing/tackle-renderer.js', 'src/vessels/parts/sounding-lead.js'],
  'harbour-freight': ['src/harbour/'],
  'storm-rescue': ['src/vessels/rig-strain.js', 'src/voyage/survival.js', 'tools/storm-rescue-smoke.cjs'],
  'ship-history': ['src/vessels/ship-history.js', 'src/journal/ship-ledger.js', 'src/vessels/shipyard.js', 'src/voyage/survival.js', 'src/harbour/treasury.js'],
  'old-wrecks': ['src/harbour/old-wrecks.js', 'src/vessels/wrecked-ship.js', 'src/vessels/ship-history.js', 'src/journal/ship-ledger.js', 'src/voyage/survival.js'],
  'weather-survey': [
    'src/harbour/contracts.js', 'src/harbour/contract-catalog.js',
    'src/harbour/weather-survey.js', 'src/harbour/port-office.js', 'src/views/port-office.html',
    'src/storage/save-archive.js'
  ],
  'camp-voyage': ['src/camping/', 'src/render/scene/camp.js'],
  'camp-beaches': ['src/camping/beaches.js', 'src/camping/camp-place.js', 'src/render/scene/beach-ground.js', 'src/world/palm-grove.js', 'src/world/tide.js'],
  'camp-morning': ['src/camping/night-sea.js', 'src/camping/rested.js', 'src/camping/strandings.js', 'src/camping/life.js', 'src/vessels/keepsakes.js', 'src/storage/camp-record.js', 'src/render/passes/far-lamp.js'],
  'harbour-scene': ['src/render/', 'src/shaders/'],
  observer: ['src/render/', 'src/shaders/', 'src/startup/spectator.js', 'src/voyage/observer-scene.js', 'tools/game-runtime.cjs', 'tools/wgsl-sources.cjs', 'tools/minify-wgsl.cjs', 'tools/website-passages.cjs'],
  'sail-audio': ['src/audio/'],
  'bird-night-audio': ['src/wildlife/seabirds.js', 'src/audio/soundscape.js'],
  'community-bottles': ['backend/', 'src/community/'],
  'story-pipeline': ['src/story/', 'content/story/']
};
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
const cases = [
  ...Object.entries(scenarios).map(([name, inputs]) => ({label:name, names:[name], inputs})),
  ...Object.entries(suites).map(([label, {scripts:names, inputs}]) => ({label, names, inputs}))
].map(({label, names, inputs}) => ({label, names, paths:[...inputs, ...names.map(name => 'tools/' + name + '-smoke.cjs')]}));
const covered = [...shared, ...entry, ...wiki, ...cases.flatMap(({paths}) => paths)];

function select(changed, mode) {
  const touched = paths => changed.some(file => paths.some(input => matches(file, input)));
  const runAll = mode === 'main' || touched(shared) ||
    changed.some(file => !noBrowser(file) && !covered.some(input => matches(file, input)));
  const checks = [];
  if (runAll || touched(entry)) checks.push(...jobsFor('web-entry'));
  if (runAll || touched(wiki)) checks.push(...jobsFor('wiki'));
  for (const {label, names, paths} of cases) {
    if (runAll || touched(paths)) {
      checks.push(...(label === names[0] ? jobsFor(label) : [{label, check:names.join(' ')}]));
    }
  }
  return checks;
}

module.exports = {select, sharedWitnesses};
if (require.main === module) {
  const changed = fs.readFileSync(0, 'utf8').split('\0').filter(Boolean);
  const mode = process.argv[2];
  process.stdout.write(JSON.stringify(mode === '--golden-tools'
    ? changed.some(file => goldenTools.has(file)) : {include:select(changed, mode)}));
}
