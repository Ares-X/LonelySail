import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Compiler} from 'inkjs/full';
import {compileYarn} from './yarn-compile.js';
import {engines} from './engines.js';
import {complete,seek} from './flow.js';
import cues from './cues.json' with {type:'json'};
import {storyRecord} from '../../src/story/facts.js';

const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
for (const [name,create] of Object.entries(engines)) {
  test(name+' T01–07 • exact routing, language, barriers, resume and preview',()=>{
    const covered=new Set(), expected=Object.keys(cues);
    for(const [choice,answer] of ['memory','follow'].entries()) {
      const engine=create(), story=storyRecord.fresh();
      let previous;
      for(const id of expected.filter(k=>!['memory','follow',choice?'nothing':'light'].includes(k))) {
        const node=engine.next(previous?.choices?choice:undefined);
        assert.equal(node.id,id);
        assert.deepEqual(seek(create(),id,answer),node);
        const cue=cues[id];
        for(const key of [id,...node.choices||[]]) {
          covered.add(key);
          if (cues[key].speaker || ['wrong','title'].includes(key)) {
            assert.ok(cues[key].en && cues[key].zh);
          }
        }
        if(id==='answer') assert.deepEqual(node.choices,['memory','follow']);
        if(cue.wait) {
          const snapshot=structuredClone(story);
          assert.equal(complete(story,node,{}),false);
          assert.deepEqual(story,snapshot);
        }
        const status={[cue.wait]:true};
        assert.ok(complete(story,node,status));
        const committed=structuredClone(story);
        complete(story,node,status);
        assert.deepEqual(story,committed);
        previous=node;
      }
      assert.deepEqual(Object.keys(story.facts),['cape_arrival','cape_moored','log_wrong_light','cape_departure','prologue_complete']);
      assert.deepEqual(Object.keys(story.claims),['amos_ribs_old_way','ruth_stranded']);
    }
    assert.equal(covered.size,expected.length);
  });
  test(name+' T08 • six shared edits in cues.json, isolated copies only',()=>{
    const copy=structuredClone(cues);
    copy.call.en=cues.line.en;
    copy.still.ms=3000;
    copy.towel.fact='towel_seen';
    copy.approach.wait='arrived';
    // Add a translation to an existing English-only line in the scratch fixture.
    copy.soup={act:4,speaker:'amos',en:cues.towel.en};
    copy.soup.zh=cues.towel.zh;
    copy.lift.asset='fire';
    const s=storyRecord.fresh(), engine=create(), ids=[];
    for(let node=engine.next();node.id!=='answer';node=engine.next()) {
      const cue=copy[node.id];
      ids.push([node.id,cue.asset||node.id,cue.ms,cue.en,cue.zh]);
      assert.ok(complete(s,node,{arrived:true,moored:true},copy));
    }
    const line=id=>ids.find(row=>row[0]===id);
    assert.equal(line('call')[3],cues.line.en);
    assert.equal(line('call')[4],cues.call.zh);
    assert.equal(line('still')[2],3000);
    assert.equal(line('soup')[3],cues.towel.en);
    assert.equal(line('soup')[4],cues.towel.zh);
    assert.equal(line('lift')[1],'fire');
    assert.ok(s.facts.towel_seen);
    assert.equal(complete(s,{id:'approach'},{arrived:true}),false);
  });
  if(name==='storylets') continue; // Two native CLI experiments recorded in storylets.md.
  test(name+' T08 • native extra option and conditional dialogue',()=>{
    const ink=name==='ink', src=read(ink?'prologue.ink':'prologue.yarn');
    const build=text=>create(ink?JSON.parse(new Compiler(text).Compile().ToJson()):compileYarn(text));
    const third=build(src.replace(ink?'- window':'\nwindow',ink?
      '* [third]\n    nothing\n- window':'\n-> third\n    nothing\nwindow'));
    assert.equal(seek(third,'answer').choices.length,3);
    assert.equal(third.next(2).id,'nothing');
    assert.equal(third.next().id,'window');
    for (const branch of [0,1]) {
      const changed=build(src.replace('    light','    light\n    towel'));
      seek(changed,'answer');
      assert.equal(changed.next(branch).id,branch?'light':'nothing');
      if (branch) assert.equal(changed.next().id,'towel');
      assert.equal(changed.next().id,'window');
    }
  });
}
