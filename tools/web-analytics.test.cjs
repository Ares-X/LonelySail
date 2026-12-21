'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const {renderBuild} = require('./build-game.cjs');
const {websiteFiles} = require('./build-website.cjs');

const measurementId = 'G-AAA000TEST';
const cloudflareToken = 'a'.repeat(32);
const script = fs.readFileSync(path.join(__dirname, '../src/startup/web-analytics.js'), 'utf8');

function run(href, providers = {measurementId, cloudflareToken}, extraDataset = {}) {
  const root = {
    dataset: {boot: 'loading', ...extraDataset},
    underway: false, direct: false,
    hasAttribute(name) { return name === 'data-underway' && this.underway || name === 'data-direct-voyage' && this.direct; },
  };
  let listener;
  class MutationObserver {
    constructor(callback) { listener = callback; }
    observe() {}
    disconnect() { listener = null; }
  }
  const window = {}, scripts = [], handlers = {}, clock = {now: 0};
  const document = {
    title: 'LonelySail',
    referrer: 'https://example.com/source?personal=private',
    currentScript: {dataset: providers},
    head: {append: element => scripts.push(element)},
    documentElement: root,
    createElement: () => ({dataset: {}}),
    addEventListener: (type, handler) => { handlers[type] = handler; },
  };
  vm.runInNewContext(script, {URL, location: {href}, document, window, MutationObserver, performance: {now: () => clock.now}});
  const calls = () => Array.from(window.dataLayer || [], args => Array.from(args));
  const events = () => calls().filter(([command]) => command === 'event');
  return {root, window, scripts, handlers, clock, calls, events, notify: () => listener?.()};
}

test('game and localized landing pages use canonical locations and keep only approved campaign fields', () => {
  for (const canonical of ['https://lonelysail.app/', 'https://wiki.lonelysail.app/', 'https://wiki.lonelysail.app/en/', 'https://wiki.lonelysail.app/ja/']) {
    const website = canonical.includes('wiki.') ? 'wiki' : 'game';
    const page = run(canonical + '?mark=private&utm_source=guide&utm_medium=%0Ainvalid&utm_campaign=' +
      'x'.repeat(101) + '#private', {measurementId, cloudflareToken, website});
    assert.equal(page.scripts.length, 2);
    assert.deepEqual(JSON.parse(page.scripts[0].dataset.cfBeacon), {token: cloudflareToken, spa: false});
    const config = page.calls().find(([command]) => command === 'config')[2];
    assert.equal(config.page_location, canonical);
    assert.equal(config.page_referrer, 'https://example.com');
    assert.equal(config.campaign_source, 'guide');
    assert.equal(config.campaign_medium, undefined);
    assert.equal(config.campaign_name, undefined);
    assert.equal(config.send_page_view, false);
    assert.deepEqual(page.events().map(([, name]) => name), ['page_view']);
    assert.equal(page.events()[0][2].page_location, canonical);
    assert.equal(page.scripts[1].referrerPolicy, 'origin');
    if (website === 'wiki') assert.equal(page.window.recordLonelySailTime, undefined);
  }
});

test('ready, entering a voyage, and elapsed sailing milestones emit once', () => {
  const page = run('https://lonelysail.app/?scene=practice');
  const addTime = page.window.recordLonelySailTime;
  page.root.underway = true;
  page.notify();
  addTime(60, 4, 60, true);
  assert.deepEqual(page.events().map(([, name]) => name), ['page_view']);
  page.root.dataset.boot = 'ready';
  page.notify();
  page.notify();
  for (let frame = 0; frame < 4800; frame++) addTime(0.25, 4, 0.25, true);
  assert.deepEqual(page.events().map(([, name]) => name),
    ['page_view', 'game_ready', 'voyage_start', 'play_milestone', 'frame_rate', 'play_milestone', 'play_milestone']);
  assert.deepEqual(page.events().filter(([, name]) => name === 'play_milestone').map(([, , data]) => data.threshold_seconds), [60, 300, 600]);
});

test('voyage mode, entry route and first gameplay milestones only report low-cardinality values after entry', () => {
  for (const [slot, mode, direct] of [['story','story',false], ['free','free',true],
    ['hardcore','hardcore',false], ['preview','practice',true], ['captain:private','unknown',true]]) {
    const page = run('https://lonelysail.app/');
    const {recordLonelySailMode: setMode, recordLonelySailProgress: progress, recordLonelySailTime: time} = page.window;
    setMode(slot);
    progress('moor');
    page.root.dataset.boot='ready';
    page.notify();
    progress('catch');
    page.root.direct=direct;
    page.root.underway=true;
    page.notify();
    const route=direct?'direct':'launch';
    setMode('hardcore'); // Once underway the classification belongs to this document's first voyage.
    for (const action of ['moor','catch','camp','contract','moor','catch','constructor','private-text','contract','camp']) {
      progress(action, {coordinate:123, save:'private'});
    }
    for (let i=0;i<14408;i++) time(.25, 4, .25, true);
    const events=page.events();
    assert.equal(events.find(([, name])=>name==='game_ready')[2].voyage_mode,mode);
    for (const name of ['voyage_start','first_harbour_arrival','first_fish_caught','first_camp_landing','first_contract_completed']) {
      const matches=events.filter(([, eventName])=>eventName===name);
      assert.equal(matches.length,1,name);
      const {voyage_mode,entry_route,...rest}=matches[0][2];
      assert.equal(voyage_mode,mode);
      assert.equal(entry_route,route);
      assert.deepEqual(Object.keys(rest).sort(),['page_location','page_referrer','page_title','send_to']);
    }
    const times=events.filter(([,name])=>name==='play_milestone').map(([, , data])=>data.threshold_seconds);
    assert.deepEqual(times,[60,300,600,1800,3600]);
    assert.equal(events.length,13); // Page, ready, voyage, four actions, five thresholds and frame rate.
  }
});

test('performance and stability events carry only coarse classes', () => {
  const page = run('https://lonelysail.app/');
  page.window.recordLonelySailDevice('intel Intel(R) UHD Graphics 630', true);
  page.root.dataset.boot = 'ready';
  page.root.underway = true;
  page.notify();
  for (let frame = 0; frame < 1500; frame++) page.window.recordLonelySailTime(0.04, 4, 0.04, true);
  page.handlers.gpudevicelost();
  const sent = Object.fromEntries(page.events().map(([, name, data]) => [name, data]));
  assert.equal(sent.game_ready.gpu_vendor, 'intel');
  assert.equal(sent.game_ready.safe_mode, true);
  assert.deepEqual([sent.frame_rate.fps_bucket, sent.frame_rate.quality_level], ['20-30', 4]);
  assert.equal(sent.gpu_device_lost.count, 1);
  const allowed = new Set(['page_location', 'page_referrer', 'page_title', 'send_to', 'gpu_vendor', 'safe_mode',
    'fps_bucket', 'quality_level', 'count', 'stage', 'threshold_seconds', 'voyage_mode', 'entry_route']);
  for (const [, , data] of page.events()) {
    for (const [key, value] of Object.entries(data)) {
      assert.ok(allowed.has(key), key);
      if (key === 'gpu_vendor') assert.ok(['apple', 'intel', 'amd', 'nvidia', 'qualcomm', 'arm', 'other'].includes(value));
    }
  }
  const failing = run('https://lonelysail.app/');
  failing.root.dataset.boot = 'error';
  failing.root.dataset.failStage = 'renderer';
  failing.notify();
  assert.equal(failing.events().at(-1)[1], 'boot_failed');
  assert.equal(failing.events().at(-1)[2].stage, 'renderer');
});

test('frame rate counts rendered submissions and includes long visible stalls, not simulation or callback rate', () => {
  for (const kind of ['half-rate', 'stalls']) {
    const page = run('https://lonelysail.app/');
    page.root.dataset.boot = 'ready'; page.root.underway = true; page.notify();
    let active = 0, frames = 0, seconds = 0;
    for (let i = 1; active + 1e-7 < 60; i++) {
      const elapsed = kind === 'half-rate' ? 1/48 : (i % 30 ? 1/60 : 0.7);
      const drew = kind === 'stalls' || i % 2 === 0;
      page.clock.now += elapsed * 1000; // The old callback-only counter reads this clock.
      active += Math.min(elapsed, 0.5); seconds += elapsed;
      if (drew) frames++;
      page.window.recordLonelySailTime(Math.min(elapsed, 0.5), 4, elapsed, drew);
    }
    assert.ok(frames / seconds >= 20 && frames / seconds < 30);
    assert.equal(page.events().find(([, name]) => name === 'frame_rate')[2].fps_bucket, '20-30', kind);
  }
});

test('analytics does not run on preview, offline, QA, private invitations, or unrelated paths', () => {
  for (const url of [
    'https://lonelysail-staging.pages.dev/', 'https://lonelysail.pages.dev/discover/',
    'http://localhost:9000/', 'file:///lonelysail.html', 'https://wiki.lonelysail.app/',
    'https://lonelysail.app/404.html', 'https://lonelysail.app/?test',
    'https://lonelysail.app/?practice=companion', 'https://lonelysail.app/#sail-with=1,example',
  ]) {
    const page=run(url);
    assert.equal(page.scripts.length, 0, url);
    assert.equal(page.window.recordLonelySailProgress, undefined, url);
  }
  const wiki = {measurementId, cloudflareToken, website:'wiki'};
  for (const url of ['https://lonelysail.app/', 'https://wiki.lonelysail.app/ja/guide/',
    'https://wiki.lonelysail.app/ja/?test', 'https://lonelysail-wiki.pages.dev/en/',
    'https://wiki.lonelysail.app/en/#sail-with=1,example', 'https://wiki.lonelysail.app/?practice=companion']) {
    assert.equal(run(url,wiki).scripts.length, 0, url);
  }
  assert.equal(run('https://wiki.lonelysail.app/', wiki, {languageRedirect:'true'}).scripts.length, 0);
  const rumOnly = run('https://lonelysail.app/', {cloudflareToken});
  assert.equal(rumOnly.scripts.length, 1);
  assert.equal(rumOnly.calls().length, 0);
});

test('game and wiki analytics use independent provider configuration', () => {

  const keys = ['LONELYSAIL_GA_MEASUREMENT_ID', 'LONELYSAIL_CF_ANALYTICS_TOKEN',
    'LONELYSAIL_WIKI_GA_MEASUREMENT_ID','LONELYSAIL_WIKI_CF_ANALYTICS_TOKEN'];
  const original = keys.map(key => process.env[key]);
  try {
    keys.forEach(key => delete process.env[key]);
    process.env.LONELYSAIL_GA_MEASUREMENT_ID = measurementId;
    process.env.LONELYSAIL_CF_ANALYTICS_TOKEN = cloudflareToken;
    const web = renderBuild(true);
    assert.ok(web.get('index.html').includes('data-measurement-id="' + measurementId + '"'));
    assert.doesNotMatch(websiteFiles().get('index.html'), /data-measurement-id=/);
    process.env.LONELYSAIL_WIKI_GA_MEASUREMENT_ID = 'G-WIKITEST';
    const wiki = websiteFiles();
    for (const prefix of ['', 'en/', 'ja/']) {
      assert.ok(wiki.get(prefix + 'index.html').includes('data-measurement-id="G-WIKITEST"'));
      assert.doesNotMatch(wiki.get(prefix + 'guide/index.html'), /data-measurement-id=/);
    }
    assert.doesNotMatch(websiteFiles(true).get('discover/index.html'), /data-measurement-id=/);
    const offline = renderBuild(false).get('lonelysail.html');
    assert.equal(web.get('download/lonelysail.html'), offline);
    assert.doesNotMatch(offline, /www\.googletagmanager\.com|static\.cloudflareinsights\.com|<script data-website=/);
    process.env.LONELYSAIL_GA_MEASUREMENT_ID = '"invalid';
    assert.throws(() => renderBuild(true), /GA4 web measurement ID/);
  } finally {
    keys.forEach((key, i) => {
      if (original[i] === undefined) delete process.env[key];
      else process.env[key] = original[i];
    });
  }
});
