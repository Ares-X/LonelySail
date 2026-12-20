'use strict';
// Story facts in the account, and the arrivals and harbour calls the boat reports, without a page.
const assert = require('node:assert/strict');
const {beforeEach,test} = require('node:test');
const storyContent = require('./story-content.cjs');

globalThis.STORY_CONTENT = storyContent({test: true});

// These existing assertions compare Chinese messages produced by storage, not by Ink.
beforeEach(async()=>{
  const {setLanguage}=await import('../src/i18n/language.js');
  setLanguage('zh');
});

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

test('missing and damaged story records are refused', async () => {
  const {AccountSchema} = (await import('../src/storage/account-schema.js'));
  const incomplete = AccountSchema.fresh(); delete incomplete.story;
  assert.throws(() => AccountSchema.readAccount(incomplete), /账本分节.*story/);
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

// A copy of content/story with one mistake written into test.ink.
function brokenContent(edit) {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'story-'));
  fs.cpSync(path.join(__dirname, '../content/story'), dir, {recursive: true});
  const file = path.join(dir, 'test.ink');
  fs.writeFileSync(file, edit(fs.readFileSync(file, 'utf8')));
  return dir;
}

test('the build stops on each kind of mistake and names the file and line', () => {
  const line = (text, needle) => text.split('\n').findIndex(l => l.includes(needle)) + 1;
  for (const [edit, needle, message] of [
    [t => t.replace('~ learn("test_refitted")', '~ learn("test_nowhere")'), 'test_nowhere', /事实“test_nowhere”未在 world\.json/],
    [t => t.replace('~ hear("test_port_rumour")', '~ hear("rumour_x")'), 'rumour_x', /说法“rumour_x”未在/],
    [t => t.replace('# on: refit', '# on: dance'), 'dance', /没有这个事件：dance/],
    [t => t.replace('# on: arrive test_buoy\n测试：抵达', '# on: arrive nowhere_rock\n测试：抵达'), 'nowhere_rock', /对象“nowhere_rock”未登记/],
    [t => t.replace('# on: moor home', '# on: moor atlantis'), 'atlantis', /对象“atlantis”未登记/],
    [t => t.replace('# on: mailbag', '# on: mailbag mirror'), 'mailbag mirror', /mailbag 不分对象/],
    [t => t.replace('# when: test_seen_buoy', '# when: no_such_test'), 'no_such_test', /没有函数 no_such_test/],
    [t => t.replace('# reward: coins 7 test_moored', '# reward: coins 7 test_unknown'), 'test_unknown', /事实“test_unknown”未在/],
    [t => t.replace('# reward: coins 7 test_moored', '# reward: coins -7 test_moored'), 'coins -7', /数额要写正整数/],
    [t => t.replace('测试：船坞改装。', '测试：船坞改装。 # portrait_x: someone'), 'portrait_x', /没有这条命令：portrait_x/],
    [t => t + '\n=== test_orphan ===\n测试：没人到得了。\n-> END\n', '=== test_orphan', /test_orphan 永远到达不了/],
    [t => t.replace('测试：钓获。', '测试：钓获。\n-> nowhere_knot'), 'nowhere_knot', /test\.ink:\d+: .*nowhere_knot/]
  ]) {
    const dir = brokenContent(edit), text = edit(require('node:fs').readFileSync(__dirname + '/../content/story/test.ink', 'utf8'));
    assert.throws(() => storyContent({test: true, dir}), error => {
      assert.match(error.message, message);
      assert.ok(error.message.includes('content/story/test.ink:' + line(text, needle) + ':'), error.message);
      return true;
    });
  }
});

test('the test script answers catches only for the story fixture, and its cutscene only after the keeper', () => {
  const {Story} = require('inkjs');
  const {ink, triggers} = globalThis.STORY_CONTENT;
  const story = new Story(ink);
  let fixture = false, talked = false;
  story.BindExternalFunction('knows', id => id==='test_fixture' ? fixture : id==='test_talked' && talked, true);
  // Ink checks all external bindings before evaluating a condition. None of these
  // may run here: selecting the rehearsal reads one existing fact and does nothing else.
  for (const name of ['ship','weather','hour','learn','hear','heard'])
    story.BindExternalFunction(name, () => assert.fail('unexpected story effect: '+name));
  const catches = triggers.filter(trigger => trigger.on==='catch');
  const passage = (species) => catches.filter(trigger =>
    (trigger.subject===undefined || trigger.subject===species) &&
    (!trigger.when || story.EvaluateFunction(trigger.when))).sort((a,b) => b.priority-a.priority)[0]?.knot;
  // Other smokes share the diagnostic build and catch fish; the script stays silent for them.
  assert.equal(passage('scad'), undefined);
  fixture = true;
  assert.equal(passage('scad'), 'test_catch');
  talked = true;
  assert.equal(passage('scad'), 'test_cutscene');
  assert.equal(passage('sardine'), 'test_catch');
});

test('the game build does not compile the test script', () => {
  const game = storyContent();
  assert.deepEqual(game.triggers, []);
  assert.deepEqual(game.places, []);
});

test('the night watch splits one leg, keeps only new facts and never repeats a restored midnight', async () => {
  const {recordDay}=await import('../src/journal/daily-log.js');
  const {AccountSchema}=await import('../src/storage/account-schema.js');
  const account=AccountSchema.fresh(), book=account.logbook;
  const watch={time:60,hour:23,voyage:'1-2-3',meter:300,place:'起航港',course:'东',weather:'微风',known:['before']};
  recordDay(book,watch);
  recordDay(book,{...watch,known:['before','met']});
  const after={...watch,time:180,hour:1,meter:500,place:'公海',known:['before','met'],event:{field:'fish',id:'sardine'}};
  recordDay(book,after);
  recordDay(book,watch);
  recordDay(book,after);
  assert.equal(book.days.length,1);
  assert.equal(book.days[0].distance,100);
  assert.deepEqual(book.days[0].facts,['met']);
  assert.deepEqual(book.days[0].fish,[]);
  assert.equal(book.watch.page.distance,100);
  assert.deepEqual(book.watch.page.fish,['sardine']);
  recordDay(book,{...after,hour:23});
  recordDay(book,after);
  assert.equal(book.days.length,1,'a staged clock does not advance the voyage');
  recordDay(book,{...after,time:1620,meter:515,held:true,event:null});
  assert.equal(book.days[1].distance,100);
  assert.deepEqual(book.days[1].facts,[]);
  assert.equal(book.watch.page.sailed,false);
  assert.deepEqual(AccountSchema.readAccount(structuredClone(account)).logbook,book);
  book.days[0].note='x'.repeat(321);
  assert.throws(()=>AccountSchema.readAccount(account),/每日日志/);
});

test('a page keeps one line about the sky, prefers the rarer sight and stays quiet for the next days', async () => {
  const {recordDay}=await import('../src/journal/daily-log.js');
  const {linesPerSight,seaSights,sightInView}=await import('../src/journal/sea-sights.js');
  const {dailySightText}=await import('../src/journal/text.js');
  const {default:zh}=await import('../src/i18n/sea-sights.zh.js'), {default:en}=await import('../src/i18n/sea-sights.en.js');
  for (const words of [zh,en]) {
    const keys=seaSights.flatMap(sight=>Array.from({length:linesPerSight},(_,i)=>sight+'.'+i));
    assert.deepEqual(Object.keys(words).sort(),keys.sort());
  }
  const book={}, day=24*60;
  const mark={voyage:'1-2-3',meter:0,place:'公海',course:'东',weather:'微风',known:[]};
  const look=(n,hour,sight)=>recordDay(book,{...mark,time:n*day+hour*60,hour,meter:n*100+hour,sight});
  for (let n=0;n<7;n++) { look(n,8,'dawn-clear'); look(n,18,n===0 ? 'mirror' : 'dusk-gold'); look(n,19,'grey'); }
  assert.deepEqual(book.days.map(page=>page.sight),['mirror','dusk-gold','dawn-clear','grey',undefined,undefined]);
  look(7,8,'dusk-gold');
  assert.equal(book.days.at(-1).sight,'dusk-gold');
  assert.notEqual(dailySightText(book.days,6),dailySightText(book.days,1));
  assert.equal(dailySightText(book.days,4),undefined);

  const W={rain:0,snow:0,lightning:0,fogA:0,wind:6,swell:.8,cloud:.1};
  const at=(weather,rest)=>sightInView({W:{...W,...weather},sun:.5,moon:-.2,hour:12,sinceStorm:Infinity,greyFor:0,...rest});
  assert.equal(at(),null,'an ordinary noon has no line');
  assert.equal(at({},{sun:.03,hour:17.6}),'dusk-gold');
  assert.equal(at({},{sun:.22,hour:15.6}),null,'the afternoon is not dusk yet');
  assert.equal(at({cloud:.45},{sun:.03,hour:17.6}),'dusk-broken');
  assert.equal(at({cloud:.45,rain:.3},{sun:.03,hour:17.6}),null);
  assert.equal(at({},{sinceStorm:40}),'after-storm');
  assert.equal(at({cloud:.9},{hour:16.5,greyFor:500}),'grey');
});

test('changing only the daily Ink rewords the same log and leaves missing events blank', () => {
  const fs=require('node:fs'), path=require('node:path');
  const {Story}=require('inkjs');
  const dir=brokenContent(text=>text);
  try {
    const template=path.join(dir,'daily.ink');
    const page=['起航港','','灯岬港','东北','169 米','微风'];
    const read=()=>new Story(storyContent({dir}).daily).EvaluateFunction('sailed',page,true).output;
    const before=read();
    fs.writeFileSync(template,fs.readFileSync(template,'utf8').replace('{miles}','约{miles}'));
    assert.ok(before.includes('169 米'));
    assert.equal(read(),before.replace('169 米','约169 米'));
    const ink=new Story(storyContent({dir}).daily);
    assert.equal(ink.EvaluateFunction('encounters',['','','',''],true).output,'');
  } finally {fs.rmSync(dir,{recursive:true});}
});
