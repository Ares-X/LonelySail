'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const {renderBuild} = require('./build-game.cjs');

const measurementId = 'G-AAA000TEST';
const cloudflareToken = 'a'.repeat(32);
const script = fs.readFileSync(path.join(__dirname, '../src/startup/web-analytics.js'), 'utf8');

function run(href, providers = {measurementId, cloudflareToken}) {
  const root = {
    dataset: {boot: 'loading'},
    underway: false,
    hasAttribute(name) { return name === 'data-underway' && this.underway; },
  };
  let listener;
  class MutationObserver {
    constructor(callback) { listener = callback; }
    observe() {}
    disconnect() { listener = null; }
  }
  const window = {}, scripts = [];
  const document = {
    title: 'LonelySail',
    referrer: 'https://example.com/source?personal=private',
    currentScript: {dataset: providers},
    head: {append: element => scripts.push(element)},
    documentElement: root,
    createElement: () => ({dataset: {}}),
  };
  vm.runInNewContext(script, {URL, location: {href}, document, window, MutationObserver});
  const calls = () => Array.from(window.dataLayer || [], args => Array.from(args));
  const events = () => calls().filter(([command]) => command === 'event');
  return {root, window, scripts, calls, events, notify: () => listener?.()};
}

test('both web pages use canonical locations and keep only approved campaign fields', () => {
  for (const pathname of ['/', '/discover', '/discover/']) {
    const page = run('https://lonelysail.app' + pathname +
      '?mark=private&utm_source=guide&utm_medium=%0Ainvalid&utm_campaign=' + 'x'.repeat(101) + '#private');
    assert.equal(page.scripts.length, 2);
    assert.deepEqual(JSON.parse(page.scripts[0].dataset.cfBeacon), {token: cloudflareToken, spa: false});
    const config = page.calls().find(([command]) => command === 'config')[2];
    const canonical = 'https://lonelysail.app' + (pathname === '/' ? '/' : '/discover/');
    assert.equal(config.page_location, canonical);
    assert.equal(config.page_referrer, 'https://example.com');
    assert.equal(config.campaign_source, 'guide');
    assert.equal(config.campaign_medium, undefined);
    assert.equal(config.campaign_name, undefined);
    assert.equal(config.send_page_view, false);
    assert.deepEqual(page.events().map(([, name]) => name), ['page_view']);
    assert.equal(page.events()[0][2].page_location, canonical);
    assert.equal(page.scripts[1].referrerPolicy, 'origin');
  }
});

test('ready, entering a voyage, and elapsed sailing milestones emit once', () => {
  const page = run('https://lonelysail.app/?scene=practice');
  const addTime = page.window.recordLonelySailTime;
  page.root.underway = true;
  page.notify();
  addTime(60);
  assert.deepEqual(page.events().map(([, name]) => name), ['page_view']);
  page.root.dataset.boot = 'ready';
  page.notify();
  page.notify();
  for (let frame = 0; frame < 4800; frame++) addTime(0.25);
  assert.deepEqual(page.events().map(([, name]) => name),
    ['page_view', 'game_ready', 'voyage_start', 'play_milestone', 'play_milestone', 'play_milestone']);
  assert.deepEqual(page.events().slice(3).map(([, , data]) => data.threshold_seconds), [60, 300, 600]);
});

test('analytics does not run on preview, offline, QA, private invitations, or unrelated paths', () => {
  for (const url of [
    'https://lonelysail-staging.pages.dev/', 'https://lonelysail.pages.dev/discover/',
    'http://localhost:9000/', 'file:///lonelysail.html', 'https://wiki.lonelysail.app/',
    'https://lonelysail.app/404.html', 'https://lonelysail.app/?test',
    'https://lonelysail.app/?practice=companion', 'https://lonelysail.app/#sail-with=1,example',
  ]) {
    assert.equal(run(url).scripts.length, 0, url);
  }
  const rumOnly = run('https://lonelysail.app/', {cloudflareToken});
  assert.equal(rumOnly.scripts.length, 1);
  assert.equal(rumOnly.calls().length, 0);
});

test('configured providers are built into both web pages and excluded from the offline HTML', () => {

  const originalGa = process.env.LONELYSAIL_GA_MEASUREMENT_ID;
  const originalCf = process.env.LONELYSAIL_CF_ANALYTICS_TOKEN;
  process.env.LONELYSAIL_GA_MEASUREMENT_ID = measurementId;
  process.env.LONELYSAIL_CF_ANALYTICS_TOKEN = cloudflareToken;
  try {
    const web = renderBuild(true);
    for (const file of ['index.html', 'discover/index.html']) {
      assert.ok(web.get(file).includes('data-measurement-id="' + measurementId + '"'));
    }
    const offline = renderBuild(false).get('lonelysail.html');
    assert.equal(web.get('download/lonelysail.html'), offline);
    assert.doesNotMatch(offline, /www\.googletagmanager\.com|static\.cloudflareinsights\.com|<script data-measurement-id=/);
    process.env.LONELYSAIL_GA_MEASUREMENT_ID = '"invalid';
    assert.throws(() => renderBuild(true), /GA4 web measurement ID/);
  } finally {
    if (originalGa === undefined) delete process.env.LONELYSAIL_GA_MEASUREMENT_ID;
    else process.env.LONELYSAIL_GA_MEASUREMENT_ID = originalGa;
    if (originalCf === undefined) delete process.env.LONELYSAIL_CF_ANALYTICS_TOKEN;
    else process.env.LONELYSAIL_CF_ANALYTICS_TOKEN = originalCf;
  }
});
