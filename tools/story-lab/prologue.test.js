import {createHash} from 'node:crypto';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {engines} from './engines.js';
import {complete,seek} from './flow.js';
import {trace} from './trace.js';
import zh from './zh.json' with {type:'json'};
import {storyRecord} from '../../src/story/facts.js';


for (const [name,create] of Object.entries(engines)) {
  test(name+' T01–07 • exact routing, language, barriers, resume and preview',()=>{
    const {cues,paths}=trace(create,zh);
    const covered=new Set();
    for(const [choice,answer] of ['memory','follow'].entries()) {
      const engine=create(), story=storyRecord.fresh();
      let previous;
      for(const id of paths[choice]) {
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
    assert.equal(covered.size,44);
  });
}

test('Original 44 cues and bilingual lines remain byte-for-byte equivalent after normalization',()=>{
  // Compare the approved experimental fixture from fad83909 without keeping a second authoring copy.
  const {cues}=trace(engines.ink,zh);
  assert.equal(createHash('sha256').update(JSON.stringify(cues)).digest('hex'),
    '2f983bf91c964167a98359a378e62d23ed1e12e5a3337daa7f11012fbaea5f6b');
  assert.throws(()=>trace(engines.ink,{...zh,call:''}),/Missing translation or text at call/);
  assert.throws(()=>trace(engines.ink,{...zh,unused:'x'}),/Unused translation unused/);
});
