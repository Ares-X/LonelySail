'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const test = require('node:test');
const {pickSmokes} = require('./smoke-selection.cjs');

const selector = path.resolve(__dirname, '../.github/ci/select-gameplay.cjs');

function select(files, mode) {
  const result = spawnSync(process.execPath, [selector, ...(mode ? [mode] : [])], {
    input:files.map(file => file + '\0').join(''), encoding:'utf8'
  });
  assert.equal(result.status, 0, result.stderr);
  const jobs = JSON.parse(result.stdout).include;
  const labels = jobs.map(job => job.label);
  assert.equal(new Set(labels).size, labels.length, 'Each gameplay group runs at most once');
  return labels.sort();
}

test('HUD and shared DOM changes exercise actual interface input', () => {
  for (const file of ['src/ui/hud.js', 'src/ui/dom.js', 'src/ui/voyage-pause.js']) {
    assert.deepEqual(select([file]), ['interface-input'], file);
  }
});

test('recordings load in both editions and exercise the sound mixer', () => {
  for (const file of ['assets/audio/voyage-foley.mp3', 'assets/audio/camp-and-deck-foley.mp3', 'assets/audio/detail-foley.mp3']) {
    assert.deepEqual(select([file]), ['sail-audio', 'web-entry / offline'], file);
  }
});

test('bird scheduling and soundscape changes exercise actual seabird audio', () => {
  assert.deepEqual(select(['src/wildlife/seabirds.js']), ['bird-night-audio', 'fish-take']);
  assert.deepEqual(select(['src/audio/soundscape.js']), ['bird-night-audio', 'sail-audio']);
  assert.deepEqual(select(['tools/bird-night-audio-smoke.cjs']), ['bird-night-audio']);
});

test('chart images and fonts select chart interaction plus resource loading', () => {
  for (const file of ['assets/ui/chart-paper.webp', 'assets/ui/chart-landmarks.webp', 'assets/ui/chart-world.webp',
    'assets/fonts/sail-chart.woff2']) {
    assert.deepEqual(select([file]), ['chart-share', 'web-entry / offline'], file);
  }
  assert.deepEqual(select(['assets/ui/favicon.png']), ['web-entry / offline']);
});

test('mixed changes preserve independent website checks without duplicate groups', () => {
  assert.deepEqual(select(['assets/audio/detail-foley.mp3', 'assets/ui/chart-world.webp', 'website/en/index.html']),
    ['chart-share', 'sail-audio', 'web-entry / offline', 'web-entry / website']);
  const entry = select(['src/startup/web-entry.js']);
  assert.deepEqual(select(['src/startup/web-entry.js', 'assets/ui/favicon.png', 'website/en/index.html']), entry);
});

test('documentation and selector-test edits stay light; all release groups remain', () => {
  assert.deepEqual(select(['README.md', 'docs/performance.md', 'AGENTS.md']), []);
  assert.deepEqual(select(['tools/gameplay-selection.test.cjs']), []);
  const release = select([], 'main');
  assert.equal(release.length, 24);
  assert.ok(release.includes('local-cache'));
  assert.deepEqual(select(['src/game-entry.js']), release);
});

test('shared browser harness and selector changes trigger the full matrix', () => {
  const expected = select([], 'main');
  for (const file of ['tools/browser.cjs','.github/workflows/check.yml','.github/ci/select-gameplay.cjs']) {
    assert.deepEqual(select([file]), expected, file);
  }
});

test('a local change runs at most three of its most relevant smokes', () => {
  const names = files => pickSmokes(files).run.map(pick => pick.name);
  assert.deepEqual(names(['README.md']), []);
  assert.deepEqual(names(['tools/run-all-smoke.cjs']), []);
  assert.deepEqual(names(['src/wildlife/seabirds.js', 'src/audio/soundscape.js']),
    ['bird-night-audio', 'fish-take', 'sail-audio']);
  assert.deepEqual(pickSmokes(['src/game-entry.js']).run, [{name:'web-entry', group:'departure'}]);
  assert.deepEqual(names(['src/harbour/port-office.js', 'tools/school-sighting-smoke.cjs']),
    ['school-sighting', 'harbour-freight', 'weather-survey']);
  assert.equal(pickSmokes(['src/harbour/port-office.js']).skipped.length, 2);
});
