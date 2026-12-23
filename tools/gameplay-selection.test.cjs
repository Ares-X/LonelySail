'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const {changedCheckPaths, pickSmokes} = require('./smoke-selection.cjs');

const selector = path.resolve(__dirname, '../.github/ci/select-gameplay.cjs');

function selectorOutput(files, mode) {
  const result = spawnSync(process.execPath, [selector, ...(mode ? [mode] : [])], {
    input:files.map(file => file + '\0').join(''), encoding:'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  return JSON.parse(result.stdout);
}

function select(files, mode) {
  const jobs = selectorOutput(files, mode).include;
  const labels = jobs.map(job => job.label);
  assert.equal(new Set(labels).size, labels.length, 'Each gameplay group runs at most once');
  return labels.sort();
}

const localNames = files => pickSmokes(files).run.map(({name}) => name);

let fullRelease;
function releaseLabels() {
  return fullRelease ??= Object.freeze(select([], 'main'));
}

test('HUD and shared DOM changes exercise actual interface input', () => {
  for (const file of ['src/ui/hud.js', 'src/ui/dom.js', 'src/ui/voyage-pause.js']) {
    assert.deepEqual(select([file]), ['interface-input'], file);
  }
});

test('a formal asset release exercises the complete game and offline matrix', () => {
  assert.deepEqual(select(['assets.lock.json']), releaseLabels());
});

test('bird scheduling and soundscape changes exercise actual seabird audio', () => {
  assert.deepEqual(select(['src/wildlife/seabirds.js']), ['bird-night-audio', 'fish-take']);
  assert.deepEqual(select(['src/audio/soundscape.js']), ['bird-night-audio', 'sail-audio']);
  assert.deepEqual(select(['tools/bird-night-audio-smoke.cjs']), ['bird-night-audio']);
});

test('chart style changes exercise entry and chart interaction', () => {
  const chart = select(['src/styles/chart.css']);
  assert.ok(chart.includes('chart-share'));
  assert.ok(select(['src/navigation/pilotage.js']).includes('upwind-tacking'));
  assert.ok(chart.includes('web-entry / offline'));
});

test('each dedicated sounding or chart-survey smoke selects its own job only', () => {
  for (const name of ['sounding', 'chart-survey']) {
    const file = 'tools/' + name + '-smoke.cjs';
    assert.deepEqual(selectorOutput([file]).include, [{label:name, check:name}]);
    assert.deepEqual(localNames([file]), [name]);
  }
});

test('the sounding lead changes select its real exercise inside the local cap', () => {
  const files = ['src/fishing/tackle-renderer.js', 'src/vessels/parts/sounding-lead.js'];
  assert.deepEqual(select(files), ['castoff', 'fish-take', 'sounding']);
  assert.deepEqual(localNames(files), ['sounding', 'fish-take', 'castoff']);
  const mixed = pickSmokes([...files, 'website/ost-player.js']);
  assert.deepEqual(mixed.run.map(({name}) => name), ['wiki', 'sounding', 'fish-take']);
  assert.deepEqual(mixed.skipped, ['castoff']);
  assert.deepEqual(select(['src/fishing/catch-journal.js']), ['fish-take', 'sounding']);
  assert.deepEqual(select(['src/fishing/angling.js']), ['fish-take', 'tide-line-bluefin']);
  assert.deepEqual(localNames(['src/fishing/angling.js']), ['fish-take', 'tide-line-bluefin']);
  assert.ok(select(['src/fishing/deep-line.js']).includes('deep-drop'));
});

test('survey-owned code and chart view run the dedicated survey exercise', () => {
  for (const file of ['src/navigation/chart-survey.js', 'src/navigation/chart-paper.js', 'src/navigation/chart-ink.js', 'src/navigation/chart-seas.js']) {
    assert.deepEqual(select([file]), ['chart-share', 'chart-survey'], file);
  }
  for (const file of ['src/navigation/chart.js', 'src/views/chart.html', 'src/styles/chart.css']) {
    assert.ok(select([file]).includes('chart-survey'), file);
  }
  assert.deepEqual(select(['website/ost-player.js']), ['wiki']);
});

test('mixed changes preserve independent website checks without duplicate groups', () => {
  assert.deepEqual(select(['src/audio/soundscape.js', 'website/en/index.html']),
    ['bird-night-audio', 'sail-audio', 'wiki']);
  const entry = select(['src/startup/web-entry.js']);
  assert.deepEqual(select(['src/startup/web-entry.js', 'website/en/index.html']), [...entry, 'wiki'].sort());
});

test('documentation and selector-test edits stay light; all release groups remain', () => {
  assert.deepEqual(select(['README.md', 'docs/performance.md', 'AGENTS.md']), []);
  assert.deepEqual(select(['tools/gameplay-selection.test.cjs']), []);
  assert.deepEqual(select(['.github/pull_request_template.md', 'docs/PULL_REQUEST_TEMPLATE/release.md']), []);
  assert.deepEqual(select(['tools/boat-state-check.cjs', 'tools/crest-lookout-check.cjs']), []);
  const release = releaseLabels();
  assert.equal(release.length, 32);
  assert.ok(release.includes('sounding'));
  assert.ok(release.includes('chart-survey'));
  assert.ok(release.includes('language'));
  assert.deepEqual(select(['src/i18n/language.js']), ['language']);
  assert.ok(release.includes('wiki'));
  assert.ok(release.includes('web-entry / website'));
  assert.ok(release.includes('local-cache'));
  assert.deepEqual(select(['src/game-entry.js']), release);
});

test('the first-hour CPU economy check does not pull a browser into an otherwise CPU-only change', () => {
  const economy = 'tools/first-hour-economy.cjs';
  assert.deepEqual(select([economy]), []);
  assert.deepEqual(pickSmokes([economy]).run, []);
  assert.deepEqual(select([economy, 'src/harbour/freight.js']), select(['src/harbour/freight.js']));
  assert.deepEqual(select([economy, 'website/en/index.html']), ['wiki']);
  assert.deepEqual(select([economy], 'main'), releaseLabels());
  // The standalone ten-hour report has no mandatory CPU smoke; do not exempt it by name pattern.
  assert.deepEqual(select(['tools/ten-hour-economy.cjs']), releaseLabels());
});

test('shared browser harness and selector changes trigger the full matrix', () => {
  const expected = releaseLabels();
  for (const file of ['tools/browser.cjs','.github/workflows/check.yml','.github/ci/select-gameplay.cjs']) {
    assert.deepEqual(select([file]), expected, file);
  }
});

test('a local change runs at most three of its most relevant smokes', () => {
  const names = files => pickSmokes(files).run.map(pick => pick.name);
  assert.deepEqual(names(['README.md']), []);
  assert.deepEqual(names(['tools/run-all-smoke.cjs']), ['wiki', 'web-entry']);
  assert.deepEqual(names(['src/wildlife/seabirds.js', 'src/audio/soundscape.js']),
    ['bird-night-audio', 'fish-take', 'sail-audio']);
  assert.deepEqual(pickSmokes(['src/game-entry.js']).run, [{name:'wiki'}, {name:'web-entry', group:'departure'}]);
  assert.deepEqual(names(['src/harbour/port-office.js', 'tools/school-sighting-smoke.cjs']),
    ['school-sighting', 'harbour-freight', 'weather-survey']);
  assert.equal(pickSmokes(['src/harbour/port-office.js']).skipped.length, 2);
});


test('Wiki-only OST player, templates, and unit tests never route to game entry', () => {
  const files = ['tools/build-website.cjs', 'tools/website-locales.cjs', 'tools/website-ost.test.cjs',
    'website/ost-player.js', 'website/ost.css'];
  assert.deepEqual(select(files), ['wiki']);
  assert.deepEqual(pickSmokes(files).run, [{name:'wiki'}]);
});

test('only Wiki unit-test registration can narrow an otherwise shared package.json change', () => {
  const original = {scripts:{'check:steps':'node tools/website-check.cjs && node --test tools/other.test.cjs'}, dependencies:{three:'1'}};
  const added = structuredClone(original);
  added.scripts['check:steps'] += ' tools/website-ost.test.cjs';
  const files = ['package.json', 'website/ost-player.js'];
  const diff = after => changedCheckPaths(files, JSON.stringify(original), JSON.stringify(after));
  assert.deepEqual(pickSmokes(diff(added)).run, [{name:'wiki'}]);
  added.dependencies.three = '2';
  assert.deepEqual(diff(added), files);
  added.dependencies.three = '1';
  added.scripts['check:steps'] += ' && node tools/build-game.cjs';
  assert.deepEqual(diff(added), files);
  assert.deepEqual(diff({...original, scripts:{...original.scripts, build:'node tools/build-game.cjs'}}), files);
  const withoutPrior = structuredClone(original);
  withoutPrior.scripts['check:steps'] = 'node tools/website-check.cjs && node --test tools/website-ost.test.cjs';
  assert.deepEqual(diff(withoutPrior), files, 'Removing an existing test is not registration');
});

test('only the two Golden diagnostics get a CPU check instead of unrelated browser smokes', () => {
  for (const file of ['tools/webgpu/compare.cjs', 'tools/webgpu/golden-scenes.cjs']) {
    assert.equal(selectorOutput([file], '--golden-tools'), true);
    assert.deepEqual(select([file, 'docs/webgpu/golden-scenes.md']), []);
    assert.deepEqual(pickSmokes([file]).run, []);
  }
  for (const file of ['docs/webgpu/golden-scenes.md', 'tools/webgpu/compare-copy.cjs', 'tools/wgsl-sources.cjs']) {
    assert.equal(selectorOutput([file], '--golden-tools'), false);
  }
  assert.deepEqual(select(['tools/webgpu/compare-copy.cjs']), releaseLabels());
});

test('Golden CPU checks add to mixed routes without taking away runtime or release coverage', () => {
  const golden = 'tools/webgpu/golden-scenes.cjs';
  for (const files of [['website/ost-player.js'], ['src/fishing/species.js'],
    ['website/ost-player.js', 'src/fishing/species.js'], ['tools/minify-wgsl.cjs'],
    ['src/unknown-new-domain/runtime.js']]) {
    assert.equal(selectorOutput(files, '--golden-tools'), false);
    assert.equal(selectorOutput([golden, ...files], '--golden-tools'), true);
    assert.deepEqual(select([golden, ...files]), select(files));
    assert.deepEqual(pickSmokes([golden, ...files]), pickSmokes(files));
  }
  assert.deepEqual(select([golden], 'main'), releaseLabels());
});

test('known gameplay stays focused; shared and unknown paths always keep both independent lanes', () => {
  assert.deepEqual(select(['src/ui/hud.js']), ['interface-input']);
  for (const file of ['tools/minify-wgsl.cjs', 'tools/web-analytics.cjs', 'tools/story-content.cjs', '.github/cloudflare/_headers', 'src/future-new-domain/render.js', 'tools/new-bundler.cjs']) {
    assert.deepEqual(select([file]), releaseLabels(), file);
    const local = [{name:'wiki'}, {name:'web-entry', group:'departure'}];
    if (file === 'tools/minify-wgsl.cjs') local.push({name:'observer'});
    if (file === 'tools/story-content.cjs') local.push({name:'story-pipeline'});
    if (file === '.github/cloudflare/_headers') local.push({name:'local-cache'});
    assert.deepEqual(pickSmokes([file]).run, local, file);
  }
  const saturated = pickSmokes(['tools/build-game.cjs', 'website/ost.html',
    'tools/castoff-smoke.cjs', 'tools/observer-smoke.cjs', 'tools/sail-audio-smoke.cjs']);
  assert.deepEqual(saturated.run, [{name:'wiki'}, {name:'web-entry', group:'departure'}, {name:'web-entry', group:'website'}]);
  assert.ok(saturated.skipped.includes('castoff'), 'An edited scenario displaced by the integration gate is reported');
  const competing = pickSmokes(['tools/story-content.cjs', 'tools/build-game.cjs']);
  assert.equal(competing.skipped[0], 'web-entry / website', 'A deferred group is named separately');
});

test('documents and the website are told apart from anything that can change the game',()=>{
  const {changeKind}=require('../.github/ci/change-kind.cjs');
  assert.equal(changeKind(['README.md','README.ja.md','AGENTS.md','docs/media/aurora.gif','docs/media/LonelySail-Storm.mp4']),'docs');
  assert.equal(changeKind(['README.md','website/changelog.html','website/ost-maintenance.md']),'site');
  assert.equal(changeKind(['.github/workflows/check.yml','.github/ci/change-kind.cjs','tools/gameplay-selection.test.cjs']),'site');
  for (const file of ['src/game-entry.js','tools/build-website.cjs','assets.lock.json','.github/cloudflare/_headers',
    'docs/webgpu/shader-inventory.json','docs/sea-encounter-copy.md','website-passages.cjs'])
    assert.equal(changeKind(['README.md','website/home.html',file]),'game',file);
  assert.equal(changeKind([]),'game');
});
