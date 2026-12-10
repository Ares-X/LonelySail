'use strict';
// Story facts in the account, and the arrivals and harbour calls the boat reports, without a page.
const assert = require('node:assert/strict');
const {test} = require('node:test');
const storyContent = require('./story-content.cjs');

globalThis.STORY_CONTENT = storyContent({test: true});

test('facts keep their first time and every source; claims stay apart from facts', async () => {
  const {storyRecord} = await import('../src/story/facts.js');
  const story = storyRecord.fresh();
  assert.equal(storyRecord.learn(story, 'captain_identity', 'ink:fleet_photo', 5), true);
  assert.equal(storyRecord.learn(story, 'captain_identity', 'ink:survivor', 9), false);
  assert.equal(storyRecord.learn(story, 'captain_identity', 'ink:survivor', 12), false);
  storyRecord.hear(story, 'she_waits', 'ink:letter', 7);
  assert.deepEqual(story, {facts: {captain_identity: {at: 5, from: ['ink:fleet_photo', 'ink:survivor']}},
    claims: {she_waits: {'ink:letter': 7}}});
  storyRecord.validate(story);
});

test('an old account gains an empty story; damaged story records are refused', async () => {
  const {AccountSchema} = (await import('../src/storage/account-schema.js'));
  const old = AccountSchema.fresh(); delete old.story;
  assert.deepEqual(AccountSchema.readAccount(old).story, {facts: {}, claims: {}});
  for (const damage of [
    s => { s.facts.Bad = {at: 1, from: ['x']}; },
    s => { s.facts.ok = {at: -1, from: ['x']}; },
    s => { s.facts.ok = {at: 1, from: []}; },
    s => { s.claims.ok = {}; },
    s => { s.claims.ok = {'bad source': 1}; }
  ]) {
    const account = AccountSchema.fresh(); damage(account.story);
    assert.throws(() => AccountSchema.readAccount(account), /剧情/);
  }
});

test('the boat arrives at and leaves story places once, and reports a harbour it enters', async () => {
  const {StoryPlaces, storyPlaces} = await import('../src/story/places.js');
  const {StoryEvents} = await import('../src/story/events.js');
  const {HARBOURS} = await import('../src/world/geography.js');
  const heard = [];
  StoryEvents.listen((type, subject) => heard.push(type + ':' + subject));
  const buoy = storyPlaces.find(place => place.id === 'test_buoy'), home = HARBOURS[0];
  const sail = (x, z) => StoryPlaces.update(x, z);
  sail(buoy.x, buoy.z);
  assert.deepEqual(heard, [], 'where a voyage starts is not an arrival');
  sail(buoy.x + buoy.radius * 1.1, buoy.z);
  assert.deepEqual(heard, [], 'the rim keeps the boat inside');
  sail(buoy.x + buoy.radius * 1.3, buoy.z);
  sail(buoy.x, buoy.z); sail(buoy.x, buoy.z);
  sail(home.x, home.z); sail(home.x, home.z);
  assert.deepEqual(heard, ['leave:test_buoy', 'arrive:test_buoy', 'leave:test_buoy', 'moor:home']);
});

test('every event the game emits is in the vocabulary, and every word in it is emitted', async () => {
  const {storyEvents} = await import('../src/story/events.js');
  const {execFileSync} = require('node:child_process');
  const fs = require('node:fs');
  const files = execFileSync('git', ['ls-files', 'src'], {cwd: __dirname + '/..', encoding: 'utf8'}).split('\n').filter(f => f.endsWith('.js'));
  const emitted = new Set(files.flatMap(file =>
    [...fs.readFileSync(__dirname + '/../' + file, 'utf8').matchAll(/StoryEvents\.emit\('(\w+)'/g)].map(m => m[1])));
  assert.deepEqual([...emitted].sort(), Object.keys(storyEvents).sort());
});
