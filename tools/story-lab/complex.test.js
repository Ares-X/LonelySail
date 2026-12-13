import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {Compiler} from 'inkjs/full';
import {AccountSchema} from '../../src/storage/account-schema.js';
import {storyRecord} from '../../src/story/facts.js';
import {storyletMatches} from './storylets-complex.js';

import {compileYarn} from './yarn-compile.js';
import {YarnRunner} from '../../node_modules/yarn-spinner-runner-ts/dist/runtime/runner.js';
const program=compileYarn(readFileSync(new URL('complex.yarn',import.meta.url),'utf8'));
function yarnMatches(variables) {
  const runner=new YarnRunner(program,{startAt:'Start',variables}), ids=[];
  while (runner.currentResult.text!=='done') {
    ids.push(runner.currentResult.text);
    assert.ok(runner.currentResult.text);
    runner.advance();
  }
  return ids;
}

const ink=new Compiler(readFileSync(new URL('complex.ink',import.meta.url),'utf8')).Compile();
let inputs;
ink.BindExternalFunction('flag',key=>inputs[key],true);
function inkMatches(flags) {
  inputs=flags;
  ink.ResetState();
  return ink.ContinueMaximally().split('\n').map(id=>id.trim()).filter(Boolean);
}

// Reopen through the game's account reader, never restore the narrative VM.
const reopen=story=>AccountSchema.readAccount(JSON.parse(JSON.stringify({...AccountSchema.fresh(),story}))).story;
const {fresh,learn,hear}=storyRecord;
const evidence={
  photo:s=>hear(s,'resembles','hattie:photo'),
  saul:s=>hear(s,'recognized','saul'),
  jonah:s=>{ hear(s,'recognized','jonah'); learn(s,'letter','jonah:handwriting'); },
  ice:s=>learn(s,'ice','glacier:journal'),
  note:s=>learn(s,'note','amos:cache')
};
function* orders(ids) {
  if (!ids.length) yield [];
  for (const id of ids) for (const tail of orders(ids.filter(other=>other!==id))) yield [id,...tail];
}

for (const [name,matches] of Object.entries({Ink:inkMatches,Yarn:yarnMatches,Storylet:storyletMatches})) {
  function actions({facts:f,claims:c},world={}) {
    return matches({
      photo:!!c.resembles, saul:Object.hasOwn(c.recognized??{},'saul'), jonah:Object.hasOwn(c.recognized??{},'jonah'),
      letter:!!f.letter, ice:!!f.ice, note:!!f.note, confirmed:!!f.identity,
      mailbag:world.event==='mailbag', pouchSeen:!!f.pouch, extraSeen:!!f.extra,
      working:world.tess==='working', danger:world.tess==='danger', missing:world.tess==='missing',
      wet:!!f.wet, opened:!!f.opened, kept:!!f.kept, delivered:!!f.delivered,
      east:world.event==='east', cable:!!f.cable, freed:!!f.freed, temple:!!f.temple
    });
  }
  function deduce(story) {
    if (actions(story).includes('confirm')) {
      learn(story,'identity','inference');
      learn(story,'kinship','inference');
    }
  }

  test(name+' T09 • every evidence order, duplicate and incomplete sources',()=>{
    for (const order of orders(Object.keys(evidence))) {
      const s=fresh();
      for (const [i,id] of order.entries()) {
        evidence[id](s); evidence[id](s);
        assert.deepEqual(actions(s),i===1?['confirm']:[],order.join(' / '));
        deduce(s);
        assert.equal(!!s.facts.identity,i>=1);
        assert.equal(!!s.facts.kinship,i>=1);
      }
      assert.deepEqual(Object.keys(s.claims.recognized).sort(),['jonah','saul']);
      assert.deepEqual(s.facts.letter.from,['jonah:handwriting']);
      assert.deepEqual(reopen(s),s);
    }
    for (const part of [s=>hear(s,'recognized','jonah'),s=>learn(s,'letter','jonah:handwriting')]) {
      const s=fresh(); evidence.photo(s); part(s);
      assert.deepEqual(actions(s),[]);
    }
  });

  test(name+' T10 • mailbag, priority, stale condition and replay',()=>{
    const s=fresh(), world={event:'mailbag'}, fired=[];
    assert.deepEqual(actions(s),[]);
    assert.deepEqual(actions(s,world),['pouch','stale','extra']);
    for (const id of actions(s,world)) {
      if (!actions(s,world).includes(id)) continue;
      fired.push(id);
      learn(s,id,'mailbag');
    }
    assert.deepEqual(fired,['pouch','extra']);
    assert.deepEqual(actions(reopen(s),world),[]);
  });

  test(name+' T11 • Tess, interrupted service and Pip, independent access to records',()=>{
    const s=fresh();
    for (const [tess,expected] of [['working',['tess','records']],['danger',['rescue']],['missing',['pip','records']]]) {
      const available=actions(s,{tess});
      assert.deepEqual(available,expected);
      if (available.includes('records')) learn(s,'route_history','mail:'+available[0]);
    }
    assert.deepEqual(reopen(s).facts.route_history.from,['mail:tess','mail:pip']);
    const late=fresh();
    if (actions(late,{tess:'missing'}).includes('records')) learn(late,'route_history','mail:pip');
    assert.deepEqual(late.facts.route_history.from,['mail:pip']);
  });

  test(name+' T12 • bag 47, one decision, delayed delivery and durable consequences',()=>{
    for (const decision of ['open','keep']) {
      const s=fresh();
      assert.deepEqual(actions(s),[]);
      learn(s,'wet','rain');
      assert.deepEqual(actions(s),['open','keep']);
      learn(s,decision==='open'?'opened':'kept','bag:47');
      const later=reopen(s);
      assert.deepEqual(actions(later),decision==='open'?[]:['safe']);
      if (decision==='open') learn(later,'delivered','maud');
      const ending=actions(reopen(later));
      assert.deepEqual(ending,decision==='open'?['sleepwalk']:['safe']);
      const effects={sleepwalk:['maud:wanders','lamp:dark'],safe:['maud:home','lamp:lit']};
      assert.deepEqual(effects[ending[0]],decision==='open'?['maud:wanders','lamp:dark']:['maud:home','lamp:lit']);
    }
  });

  test(name+' T13 • east or west first, early north, sealed or free',()=>{
    for (const order of orders(['east','west','north'])) {
      const s=fresh();
      for (const [i,region] of order.entries()) {
        if (region==='east') {
          const meeting=actions(s,{event:'east'});
          assert.deepEqual(meeting,order.indexOf('west')<i?['wary']:['admit']);
          evidence.jonah(s);
        } else if (region==='west') {
          learn(s,'cable','wreck'); evidence.saul(s);
        } else evidence.ice(s);
        deduce(s);
        assert.equal(!!s.facts.identity,i>=1);
      }
      learn(s,'temple','chain');
      assert.deepEqual(actions(reopen(s)),['mural']);
      learn(s,'freed','chain');
      assert.deepEqual(actions(reopen(s)),['logbook']);
    }
  });
}
