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
    [t => t.replace('test_amos averted', 'test_amos grin'), 'test_amos grin', /神态要写/],
    [t => t.replace('test_amos averted', 'test_keeper averted'), 'test_keeper averted', /没有表演模型/],
    [t => t.replace('test_amos averted', '- averted'), '- averted', /没有表演模型/],
    [t => t.replace('amos_broth', 'unknown_action'), 'unknown_action', /没有动作/],
    [t => t.replace('amosMatch', 'wrongCue'), 'wrongCue', /没有声音/],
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

test('the portrait rehearsal uses the procedural actor and the match cue', () => {
  const {people, foley} = globalThis.STORY_CONTENT;
  const person = people.test_amos;
  assert.equal(person.actor, 'amos');
  assert.equal(person.portrait, undefined);
  assert.deepEqual(person.at, []);
  assert.equal(people.test_keeper.actor, undefined);
  assert.equal(foley, 'assets/story/amos-match.mp3');
  const game = storyContent();
  assert.equal(game.people.test_amos, undefined);
});

test('only the rehearsal started at the keeper uses the scripted scad cutscene', () => {
  const {Story} = require('inkjs');
  const {ink, triggers} = globalThis.STORY_CONTENT;
  const story = new Story(ink);
  let talked = false;
  story.BindExternalFunction('knows', id => id==='test_talked' && talked, true);
  // Ink checks all external bindings before evaluating a condition. None of these
  // may run here: selecting the rehearsal reads one existing fact and does nothing else.
  for (const name of ['ship','weather','hour','learn','hear','heard'])
    story.BindExternalFunction(name, () => assert.fail('unexpected story effect: '+name));
  const catches = triggers.filter(trigger => trigger.on==='catch');
  const passage = (species) => catches.filter(trigger =>
    (trigger.subject===undefined || trigger.subject===species) &&
    (!trigger.when || story.EvaluateFunction(trigger.when))).sort((a,b) => b.priority-a.priority)[0].knot;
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

test('the bilingual hut is driven by Ink and only the light branch stirs the fire', () => {
  const {Story}=require('inkjs');
  const {ink,hut,subtitles}=globalThis.STORY_CONTENT;
  assert.equal(hut,'assets/story/hut-ambience.mp3');
  for (const memory of [0,1]) for (const light of [0,1]) {
    const script=new Story(ink);
    for (const name of ['ship','weather','hour','learn','knows','hear','heard'])
      script.BindExternalFunction(name,()=>assert.fail('unexpected story effect: '+name));
    script.ChoosePathString('test_amos_hut');
    const actions=[],answers=memory ? [memory,light] : [memory,0,light];
    for (;;) {
      while (script.canContinue) {
        const text=script.Continue().trim();
        if (text) assert.ok(subtitles[text],text);
        for (const tag of script.currentTags) if (tag.startsWith('action:')) actions.push(tag.slice(7).trim());
      }
      if (!script.currentChoices.length) break;
      for (const choice of script.currentChoices) assert.ok(subtitles[choice.text],choice.text);
      script.ChooseChoiceIndex(answers.shift());
    }
    assert.deepEqual(actions,['amos_idle','amos_broth',...(memory ? ['amos_nudge'] : []),'amos_look',...(light ? [] : ['amos_fire']),'amos_ledger']);
  }
});

test('the bowl stays put across cuts, and the recognition arrests the hand for two seconds', () => {
  const {score, sample} = require('../src/story/film/score.js');
  const {storyFoley} = require('../src/story/commands.js');
  const bowl = (key,t,offset) => {
    const {bowlX,bowlY} = sample(key,t,t,offset);
    return [bowlX,bowlY];
  };
  assert.deepEqual(bowl('amos_idle',4),bowl('amos_broth',0));
  assert.deepEqual(bowl('amos_broth',5),bowl('amos_nudge',0));
  assert.deepEqual(bowl('amos_nudge',2),bowl('amos_look',0,score.amos_nudge.nudge));
  const start=score.amos_look.rise[1];
  const pose=t=>{
    const {hold,hx,hy,headX,tilt,blink}=sample('amos_look',t,t);
    return {hold,hx,hy,headX,tilt,blink};
  };
  assert.equal(pose(start).hold,true);
  assert.deepEqual(pose(start),pose(start+1.99));
  assert.equal(pose(start+2).hold,false);
  const {beatsFor}=require('../src/story/film/timeline.js');
  for(const q of Object.values(score))for(const [at,key] of beatsFor(q)){
    assert.ok(storyFoley[key]);
    assert.ok(at>=0 && at<=q.length);
  }
});

test('the lamp flickers independently of the pose and replays deterministically', () => {
  const {lightAt} = require('../src/story/film/light.js');
  assert.deepEqual(lightAt(1.8),lightAt(1.8));
  const samples = Array.from({length:35},(_,i)=>lightAt(.72+i/18));
  for (const key of ['power','lean','tip']) assert.ok(new Set(samples.map(s=>s[key])).size>30);
});

test('the cane plants without sliding, and the sound cues follow the number of steps',()=>{
  const {walk}=require('../src/story/film/walk.js');
  const {beatsFor}=require('../src/story/film/timeline.js');
  const {amos_idle:q}=require('../src/story/film/score.js').score;
  for(let steps=4;steps<=8;steps++){
    const settings={...q.walk,steps};
    const cues=beatsFor({...q,walk:settings});
    assert.equal(cues.filter(([,key])=>key==='woodStep').length,steps);
    assert.equal(cues.filter(([,key])=>key==='caneTap').length,Math.ceil(steps/2));
    let prev;
    for(let i=0;i<=600;i++){
      const body=walk(settings.duration*i/600,settings);
      if(prev?.caneY===482&&body.caneY===482)assert.ok(Math.abs(prev.cane-body.cane)<1e-6);
      assert.ok(Math.abs(Math.hypot(body.cane-body.gripX,body.caneY-body.gripY)-230)<1e-6);
      prev=body;
    }
    assert.ok(Math.abs(prev.x-settings.to)<1e-6);
  }
});
test('the gaze leads the head and the hand releases the bowl, then the ink stops',()=>{
  const {sample}=require('../src/story/film/score.js');
  const look=t=>sample('amos_look',t,0);
  assert.ok(look(.17).gaze<look(0).gaze);
  assert.equal(look(.17).headX,look(0).headX);
  assert.ok(look(3.6).hx>look(1).hx);
  assert.equal(look(3.6).bowlX,look(1).bowlX);
  for(const t of [2,2.13,2.25]){
    const s=sample('amos_broth',t,t);
    assert.ok(s.profile && s.hx>s.bowlX);
  }
  const book=t=>sample('amos_ledger',t,t);
  assert.equal(book(1).page,1);
  assert.equal(book(2).write,0);
  assert.equal(book(3.9).write,1);
  assert.equal(book(6).hover,1);
});

test('head leads both turns, with continuous facial projection, elbow and cane paths',()=>{
  const {sample,score}=require('../src/story/film/score.js');
  const {projection}=require('../src/story/film/profile.js');
  const {joints}=require('../src/story/film/keeper.js');
  for(const [name,sign] of [['amos_broth',1],['amos_fire',-1]]) {
    const q=score[name];
    const pose=t=>sample(name,t,t);
    const start=pose(q.turn[0]);
    assert.ok(sign*(start.headTurn-start.facing)>0);
    let prev;
    for(let i=0;i<=240;i++) {
      const s=pose(q.turn[0]-q.lead+i/160);
      const {ear,nose,temple,far}=projection(s.headTurn);
      const {working,hinge,stick}=joints(s);
      const marks=[ear,nose,temple,far*20,s.headX,s.hx,s.hy,...working,...hinge,...stick];
      if(prev)marks.forEach((value,k)=>assert.ok(Math.abs(value-prev[k])<6,name+' joint '+k));
      if(name==='amos_broth'&&s.contact===1)assert.ok(Math.abs(s.hx-s.bowlX-64)<=4);
      prev=marks;
    }
  }
});

test('recognition has separate eye, lid and lip marks and a delayed blink on release',()=>{
  const {score,sample}=require('../src/story/film/score.js');
  for(const hold of [1,2,3.5]) {
    const q={...score.amos_look,hold,length:1.65+hold};
    const at=t=>sample('amos_look',t,t,0,{...score,amos_look:q});
    const start=q.rise[1],end=start+hold;
    assert.ok(at(.31).face.alert>at(start).face.alert);
    assert.ok(at(start).face.lower>at(.31).face.lower);
    assert.ok(at(start+hold*.6).face.press>at(start).face.press);
    assert.ok(at(start+hold*.66).face.swallow>.95);
    assert.equal(at(end-.01).blink,0);
    assert.ok(at(end+.11).blink>.98);
    assert.equal(at(end+.4).face.focus,0);
    assert.equal(at(start).hy,at(end-.001).hy);
  }
});
