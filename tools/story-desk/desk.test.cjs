'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {tmpdir} = require('node:os');
const {catalog,loadBook,validate} = require('./catalog.cjs');
const {rehearsal,trace,progress} = require('./engine.js');
const {storyRecord} = require('../../src/story/facts.js');

// Exercise the contract on a disposable manuscript. Never freeze a writer's work in a test.
function fixture(t) {
  const root=fs.mkdtempSync(path.join(tmpdir(),'sail-writing-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const dir=path.join(root,'writing');
  fs.mkdirSync(dir);
  fs.mkdirSync(path.join(root,'content/story'),{recursive:true});
  fs.copyFileSync(path.resolve(__dirname,'../../content/story/vocabulary.ink'),path.join(root,'content/story/vocabulary.ink'));
  const source=`INCLUDE ../content/story/vocabulary.ink
-> entry
=== entry ===
@tie # wait: moored
~ learn("moored")
* [I… can't remember. # id: memory] -> first
* [I followed a light in. # id: follow] -> second
=== first ===
Nothing at all? # id: nothing
-> merge
=== second ===
A light? # id: light
~ hear("light_seen")
-> merge
=== merge ===
~ learn("finished")
-> END
`;
  const meta={entry:'entry',facts:{moored:'系缆',finished:'结束'},claims:{light_seen:'灯'},
    tasks:[{id:'tie',title:'系缆',scene:'entry',goals:['moored']},
      {id:'later',title:'收尾',scene:'merge',goals:['finished'],after:['tie']}],
    routes:['memory','follow'].map(id=>({choices:[id],end:'finished'}))};
  const read=(ink=source,zh={})=>{
    for(const [ext,value] of [['.ink',ink],['.json',JSON.stringify(meta)],['.zh.json',JSON.stringify(zh)]])
      fs.writeFileSync(path.join(dir,'sample'+ext),value);
    return loadBook(dir,'sample',{roles:{player:'主角'},people:{}});
  };
  return {read,meta,source};
}

test('Wait before learning, then resolve both answer paths independently',t=>{
  const {read}=fixture(t), book=read();
  const run=rehearsal(book,'entry');
  assert.equal(run.next().fields.wait,'moored');
  assert.deepEqual(run.story,storyRecord.fresh());
  assert.deepEqual(run.next().options.map(o=>o.id),['memory','follow']);
  assert.ok(run.story.facts.moored);
  assert.equal(run.next('follow').fields.id,'light');
  const [a,b]=book.routes.map(route=>trace(book,route));
  assert.ok(a.visited.has('nothing') && !a.visited.has('light'));
  assert.ok(b.visited.has('light') && !b.visited.has('nothing'));
  assert.ok(!a.story.claims.light_seen && b.story.claims.light_seen);
  assert.deepEqual(progress(book.tasks,b.story).map(t=>t.done),[true,true]);
  storyRecord.validate(b.story);
  assert.throws(()=>trace(book,{choices:['lost']}),/选项/);
});

test('Progress from facts and claims does not mutate input or bypass dependencies',t=>{
  const book=fixture(t).read();
  const s=storyRecord.fresh();
  storyRecord.learn(s,'finished','test');
  const before=structuredClone(s);
  assert.deepEqual(progress(book.tasks,s)[1].blocked,['tie']);
  assert.deepEqual(s,before);
  storyRecord.learn(s,'moored','test');
  book.tasks[1].goals.push('light_seen');
  assert.equal(progress(book.tasks,s)[1].status,'进行中');
  storyRecord.hear(s,'light_seen','test');
  assert.ok(progress(book.tasks,s)[1].done);
});

test('Reject cycles, unknown goals, type collisions and dangling dependencies',t=>{
  const b=fixture(t).read();
  const verify=()=>validate(b,{roles:{player:'主角'},people:{}});
  b.tasks[0].after=['later'];
  assert.throws(verify,/循环/);
  b.tasks[0].after=['removed'];
  assert.throws(verify,/前置任务不存在/);
  b.tasks[0].after=[];
  b.tasks[0].goals=['removed'];
  assert.throws(verify,/任务目标未登记/);
  b.claims.finished='冲突';
  assert.throws(verify,/分开登记/);
});

test('A changed translation preserves routing. Report broken line IDs and orphan translations',t=>{
  const {read,source}=fixture(t);
  const a=read(), b=read(source,{light:'灯？'});
  assert.deepEqual(a.scenes,b.scenes);
  assert.deepEqual(a.ink,b.ink);
  assert.notEqual(a.lines.at(-1).zh,b.lines.at(-1).zh);
  assert.throws(()=>read(source.replace('id: light','id: nothing')),/sample.ink:\d+.*重复/);
  assert.throws(()=>read(source,{lost:'灯？'}),/孤立/);
  assert.throws(()=>read(source.replace('hear("light_seen")','learn("light_seen")')),/未登记/);
});

test('Index actual design tables and compare both compiled game entries',()=>{
  const data=catalog();
  assert.ok(data.plan.some(p=>p.section==='支线'));
  assert.ok(data.timeline.length && data.books.length);
  for (const target of data.targets) assert.ok(target.triggers,target.error);
});
test('The same Ink condition reads simulated state without carrying it over',t=>{
  const {source,read,meta}=fixture(t);
  meta.routes=[];
  const book=read(source.replace('* [I followed', '* {heard("light_seen")} [I followed'));
  const options=seed=>{
    const run=rehearsal(book,'entry',seed);
    run.next();
    return run.next().options.map(option=>option.id);
  };
  assert.deepEqual(options({claims:['light_seen']}),['memory','follow']);
  assert.deepEqual(options({}),['memory']);
});

test('Outdated routes report the failed sample without blocking manual rehearsal',t=>{
  const {meta,read}=fixture(t);
  meta.routes[0].choices=['removed'];
  const book=read();
  assert.match(book.routeErrors[0],/sample.json · 路径 1 .*removed/);
  assert.equal(book.lines.find(l=>l.id==='nothing').hits,0);
  assert.equal(book.lines.find(l=>l.id==='light').hits,1);
  assert.ok(trace(book,{choices:['memory']}).visited.has('nothing'));
});
