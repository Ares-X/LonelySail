// T08: independent edits to disposable projects. Reuse supplied lines only.
const {readFileSync,writeFileSync,cpSync,mkdtempSync,rmSync,readdirSync}=require('node:fs');
const {tmpdir}=require('node:os');
const {join}=require('node:path');
const {execFileSync,spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {Compiler}=require('inkjs/full');
const {compileYarn}=require('./yarn-compile.js');
const {engines}=require('./engines.js');
const {trace}=require('./trace.js');
const {complete,seek}=require('./flow.js');
const {storyRecord}=require('../../src/story/facts.js');
const json5=require('json5');
const enc=require('js-tiktoken').getEncoding('o200k_base');
const tokens=text=>enc.encode(text).length;
const read=f=>readFileSync(f,'utf8');
const project='storylets.storylets';
const zh=require('./zh.json');
const baseline=trace(engines.ink,zh);
const json=obj=>JSON.stringify(obj,null,2)+'\n';

function editScript(text,ink,n) {
  const lines=text.trimEnd().split('\n');
  const line=id=>lines.find(l=>l.endsWith('#id_'+id));
  const at=lines.indexOf(line('light'));
  switch(n) {
    case 1: return text.replace('Over here!','Here, take the line.');
    case 2: lines.splice(at+1,0,ink?'* [Over here! #id_listen]':'-> Over here! #id_listen',line('nothing')); break;
    case 3: return text.replace('still #act_4 #ms_2000','still #act_4 #ms_3000');
    case 4: return text.replace('#id_towel','#id_towel #fact_towel_seen');
    case 5: return text.replace('#wait_canTie','#wait_arrived');
    case 7: return text.replace('lift #act_4','lift #act_4 #asset_fire');
    case 8: lines.splice(at+1,0,'    '+line('towel').replace('#id_towel','#id_extra')); break;
    default: throw Error('Unknown edit');
  }
  return lines.join('\n')+'\n';
}

function editDeck(deck,n) {
  const card=id=>deck.cards.find(c=>c.gameId===id);
  switch(n) {
    case 1: card('call').title=baseline.cues.line.en; break;
    case 2: card('answer').outcomes.push({id:'o_answer_listen',gameId:'listen',title:baseline.cues.call.en,order:2,
      changes:{'@story.reply':'"memory"'}}); break;
    case 3: card('still').fields.ms='3000'; break;
    case 4: card('towel').fields.fact='towel_seen'; break;
    case 5: card('approach').fields.wait='arrived'; break;
    case 7: card('lift').fields.asset='fire'; break;
    case 8:
      deck.cards.push({...card('towel'),id:'c_extra',gameId:'extra',condition:'count_played("light") > 0',order:deck.cards.length});
      card('window').condition=card('window').condition.replace('"light"','"extra"');
      break;
  }
}

function verify({paths,cues},n) {
  const {cues:expected,paths:routes}=structuredClone(baseline);
  if(n===1) expected.call.en=expected.line.en;
  if(n===2) {
    expected.listen={...expected.call,act:4,speaker:'player'};
    routes.push(routes[0]);
  }
  if(n===3) expected.still.ms=3000;
  if(n===4) expected.towel.fact='towel_seen';
  if(n===5) expected.approach.wait='arrived';
  if(n===7) expected.lift.asset='fire';
  if(n===8) {
    expected.extra=expected.towel;
    routes[1].splice(routes[1].indexOf('window'),0,'extra');
  }
  assert.deepEqual(paths,routes);
  assert.deepEqual(cues,expected);
  for(const path of paths) {
    const story=storyRecord.fresh();
    for(const id of path) {
      const cue=cues[id];
      if(cue.wait) assert.equal(complete(story,{id,cue},{}),false);
      assert.ok(complete(story,{id,cue},{[cue.wait]:true}));
    }
    assert.ok(story.facts.prologue_complete);
    assert.equal(!!story.facts.towel_seen,n===4);
  }
}

function run(name,n,dir) {
  const cards=name==='storylets', ink=name==='ink';
  const file=cards?project:ink?'prologue.ink':'prologue.yarn';
  const source=cards?readdirSync(file,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()).map(d=>join(d.parentPath,d.name)):[file];
  cpSync(file,join(dir,file),{recursive:true});
  const translations={...zh};
  if(n===6) delete translations.towel;
  writeFileSync(join(dir,'zh.json'),json(translations));
  const before=new Map([...source,'zh.json'].map(f=>[f,read(join(dir,f))]));
  const cli=cmd=>execFileSync(process.env.STORYLET_CLI||'storyletengine',[cmd,project],{cwd:dir});
  if(n!==6) {
    if(cards) {
      const deck=[1,5].includes(n)?'crossing':'cabin';
      const target=join(dir,project,'prologue/decks/'+deck+'.storyletdeck');
      const data=json5.parse(read(target));
      editDeck(data,n);
      writeFileSync(target,json(data));
      cli('format');
    } else writeFileSync(join(dir,file),editScript(read(file),ink,n));
  }
  if(n===2) translations.listen=zh.call;
  if(n===6) {
    assert.throws(()=>trace(engines[name],translations),/Missing translation or text at towel/);
    translations.towel=zh.towel;
  }
  if(n===8) translations.extra=zh.towel;
  writeFileSync(join(dir,'zh.json'),json(translations));
  const start=performance.now();
  let data;
  if(cards) {
    cli('validate');
    cli('export');
    data=JSON.parse(read(join(dir,'storylets-bundle.json')));
  } else {
    const script=read(join(dir,file));
    data=ink?JSON.parse(new Compiler(script).Compile().ToJson()):compileYarn(script);
  }
  const result=trace(()=>engines[name](data),JSON.parse(read(join(dir,'zh.json'))));
  verify(result,n);
  // Load a checkpoint written before the edit, replaying no ledger effects.
  for (const answer of ['memory','follow']) {
    const restored=seek(engines[name](data),'window',answer);
    assert.equal(restored.id,'window');
  }
  const ms=(performance.now()-start).toFixed(1);
  const changed=[];
  let input=0,patch=0,plus=0,minus=0;
  for(const [path,old] of before) {
    const target=join(dir,path);
    if(old===read(target)) continue;
    changed.push(path.split('/').pop());
    input+=tokens(old);
    writeFileSync(join(dir,'before'),old);
    const diff=spawnSync('git',['diff','--no-index','--unified=2','before',path],{cwd:dir,encoding:'utf8'});
    assert.equal(diff.status,1);
    const body=diff.stdout.slice(diff.stdout.indexOf('@@'));
    patch+=tokens(body);
    plus+=(body.match(/^\+/gm)||[]).length;
    minus+=(body.match(/^-/gm)||[]).length;
  }
  assert.equal(changed.length,[2,8].includes(n)?2:1);
  if(n===1) console.log(name,'source tokens',source.reduce((s,f)=>s+tokens(read(f)),0),'zh',tokens(read('zh.json')));
  console.log(name,n,changed.join(','),'+'+plus+'/-'+minus,input,patch,ms,result.paths.length,'PASS');
}
process.chdir(__dirname);
console.log('engine edit files lines inputTokens diffTokens checkMs paths result');
for(const name of Object.keys(engines)) for(let n=1;n<=8;n++) {
  const dir=mkdtempSync(join(tmpdir(),'story-edit-'));
  try {run(name,n,dir);} finally {rmSync(dir,{recursive:true,force:true});}
}
// A misspelled dependency on just one branch: aggregate card coverage can stay green.
function faults(dir) {
  cpSync(project,join(dir,project),{recursive:true});
  const deck=join(dir,project,'prologue/decks/cabin.storyletdeck');
  const source=read(deck);
  writeFileSync(deck,source.replace('count_played(\\"light\\")','count_played(\\"lgiht\\")'));
  const cli=process.env.STORYLET_CLI||'storyletengine';
  const run=(...args)=>execFileSync(cli,args,{cwd:dir,encoding:'utf8'});
  run('export',project);
  run('validate',project);
  const stats=JSON.parse(run('coverage',project,'--runs','20','--max-turns','50','--seed','322','--fail-on-gap','--json'));
  const bundle=JSON.parse(read(join(dir,'storylets-bundle.json')));
  assert.ok(stats.cards.every(card=>card.dealt>0));
  assert.ok(stats.terminations.stuck>0);
  assert.throws(()=>trace(()=>engines.storylets(bundle),zh),/Dead end after light/);
  console.log('storylets broken link: validate OK, all',stats.cards.length,'dealt, stuck',stats.terminations.stuck,'of',stats.runs,'; trace rejected after light');
  writeFileSync(join(dir,'base.storyletdeck'),source);
  writeFileSync(join(dir,'ours.storyletdeck'),source.replace('A light?','Over here!'));
  writeFileSync(join(dir,'theirs.storyletdeck'),source.replace('A light?','Anyone else aboard?'));
  spawnSync(cli,['merge','base.storyletdeck','ours.storyletdeck','theirs.storyletdeck','-o','out.storyletdeck'],{cwd:dir});
  const conflicts=JSON.parse(read(join(dir,'out.storyletdeck.storyletconflict'))).conflicts;
  assert.deepEqual(conflicts.map(c=>c.path),['cards[c_light].title']);
  console.log('storylets merge:',conflicts[0].kind,conflicts[0].path);
  const compiler=new Compiler(read('prologue.ink').replace('-> END','-> MISSING'));
  assert.throws(()=>compiler.Compile());
  assert.match(compiler.errors.join('\n'),/line 45.*MISSING/);
  console.log('ink broken divert:',compiler.errors[0]);
  const yarn=compileYarn(read('prologue.yarn').replace('#id_call','#line:call'));
  assert.throws(()=>trace(()=>engines.yarn(yarn),zh),/Missing translation or text/);
  console.log('yarn #line:call: compiled, rejected by bilingual trace');
}
const scratch=mkdtempSync(join(tmpdir(),'story-fault-'));
try {faults(scratch);} finally {rmSync(scratch,{recursive:true,force:true});}
