import {voyagePausePanels} from '../../src/ui/voyage-pause.js';
import {Ledger} from '../../src/storage/ledger.js';
import {Snd} from '../../src/audio/soundscape.js';
import {storyRecord} from '../../src/story/facts.js';
import {engines} from './engines.js';
import {complete,seek} from './flow.js';
import {createWorld} from './world.js';
import {createStage} from './stage.js';
import zh from './zh.json' with {type:'json'};

const $=id=>document.getElementById('lab-'+id);
const url=new URL(location.href), query=url.searchParams;
const name=query.get('engine')||'ink', act=Number(query.get('act')||1);
let lang=query.get('lang')==='zh'?'zh':'en';
const tr=(en,zh)=>lang==='zh'?zh:en;
const root=document.createElement('section');
root.id='story-lab';
root.innerHTML=`
  <div id="lab-stage"></div><dialog id="lab-start"><button id="lab-begin"></button></dialog>
  <div id="lab-tools"><button id="lab-lang"></button><button id="lab-inspect">Lab</button></div>
  <div id="lab-caption" hidden></div>
  <div id="lab-guide" hidden><span></span> <button id="lab-action"></button></div>
  <button id="lab-skip" hidden></button>
  <aside id="lab-debug" hidden><a href="index.html">↩ Engine / Act</a><pre></pre></aside>`;
document.body.append(root);
const debug=$('debug'), caption=$('caption'), guide=$('guide'), action=$('action');
$('inspect').onclick=()=>{debug.hidden=!debug.hidden;};
function fail(error) {
  debug.hidden=false;
  debug.querySelector('pre').textContent=error.stack;
  console.error(error);
}
Snd.musicOn=false;
async function start() {
  await Ledger.ready;
  if (query.has('new')) {
    await Ledger.change(draft=>{draft.story=storyRecord.fresh();});
    query.delete('new');
    history.replaceState(history.state,'',url);
  }
  const save=Ledger.state.story.lab;
  const preview=query.get('cue');
  const startId=save?.id ?? preview ?? (act===8?'release':act);
  const startTime=performance.now(), engine=engines[name]();
  let answer=save?.answer ?? (preview?query.get('reply')||undefined:undefined);
  let node=seek(engine,startId,answer);
  if (!save && preview && (node.cue.act!==act || act<4 || act>7)) throw Error('Invalid scene preview');
  const initMs=performance.now()-startTime;
  let cue={...node.cue,zh:zh[node.id]}, events=save?.events ?? [], busy=false, status;
  const world=createWorld(save?.world,cue.act), stage=createStage($('stage'));
  let since=performance.now()-(save?.elapsed||0), last=0, triggerMs=0;
  const elapsed=()=>Math.round(performance.now()-since);
  function snapshot() {
    return {id:node.id,answer,events,elapsed:elapsed(),world:world.snapshot()};
  }
  function update() {
    status=world.update(cue.act,cue.wait||null,node.id==='title'?elapsed()/cue.ms:null,node.id);
  }
  function draw() {
    document.body.classList.toggle('lab-story',node.id!=='end');
    document.body.classList.toggle('lab-film',!cue.wait && node.id!=='end');
    $('lang').textContent=tr('中','EN');
    $('skip').textContent=tr('Skip','跳过');
    $('skip').hidden=!cue.ms;
    guide.hidden=!cue.wait;
    caption.replaceChildren();
    if (cue.wait) navigation();
    caption.hidden=!(cue.speaker || node.choices);
    if (cue.speaker) {
      const who=document.createElement('b'), text=document.createElement('p');
      who.textContent=cue.speaker==='amos'?tr('Amos','阿莫斯'):tr('A strange voice','陌生的声音');
      text.textContent=cue[lang];
      caption.append(who,text);
    }
    if (!caption.hidden) {
      for (const [i,key] of (node.choices||[null]).entries()) {
        const b=document.createElement('button');
        b.id='lab-'+(key?'choice-'+i:'next');
        b.textContent=key?(lang==='zh'?zh[key]:node.labels[i]):tr('Continue  ›','继续  ›');
        b.onclick=()=>advance(key?i:undefined);
        caption.append(b);
      }
    }
    stage.show({scene:cue.act,line:cue.asset||node.id,lang,text:cue[lang],elapsed:elapsed(),duration:cue.ms||0});
  }
  function navigation() {
    const {turn,range,speed,area,canTie,canRelease}=status;
    const out=cue.wait==='departed', tying=cue.wait==='moored';
    action.hidden=!tying && !canRelease;
    action.disabled=tying && !canTie;
    action.textContent=canRelease?tr('Cast off','解缆'):tr('Tie up','系缆');
    const rudder=Math.abs(turn)<4?'↑':turn>0?'→ D':'← A';
    const helm=out?tr('W · Raise sail','W · 升帆'):range<75?tr('S · Reduce sail','S · 收帆'):tr('A / D · Steer   W / S · Sail','A / D · 操舵   W / S · 升降帆');
    guide.firstElementChild.textContent=canRelease?tr('Beacon Cape','灯岬'):
      helm+'   '+rudder+'   '+Math.round(range)+' m   '+speed.toFixed(1)+' m/s   '+Math.round(area*100)+'%';
  }
  async function advance(index) {
    if (busy || node.id==='end' || (cue.wait && !status[cue.wait])) return;
    busy=true;
    try {
      const previous=node;
      if (node.choices) answer=node.choices[index];
      const t=performance.now();
      node=engine.next(index);
      triggerMs=performance.now()-t;
      events=[...events,cue.wait||previous.id];
      cue={...node.cue,zh:zh[node.id]};
      since=performance.now();
      const next=snapshot();
      await Ledger.change(draft=>{
        complete(draft.story,previous,status);
        draft.story.lab=next;
      });
      update();
      draw();
      if (node.id==='end') finish();
      busy=false;
    } catch(error) { fail(error); }
  }
  function finish() {
    world.destroy();
    stage.dispose();
    Snd.musicOn=true;
  }
  function checkpoint() {
    if (busy || node.id==='end' || $('start').open) return;
    const next=snapshot();
    return Ledger.change(draft=>{draft.story.lab=next;}).catch(fail);
  }
  action.onclick=()=>{
    if (!busy && world.action()) { update(); advance(); }
  };
  $('skip').onclick=()=>{if (cue.ms) advance();};
  $('lang').onclick=()=>{
    lang=tr('zh','en');
    query.set('lang',lang);
    history.replaceState(history.state,'',url);
    if (!busy && node.id!=='end') draw();
  };
  function frame(now) {
    if (!busy && node.id!=='end') {
      update();
      if (cue.wait) navigation();
      if (cue.wait && status[cue.wait] || cue.ms && elapsed()>=cue.ms) advance();
      else if (now-last>1000 && (cue.wait || cue.ms)) { last=now; checkpoint(); }
    }
    if (!debug.hidden && !busy) debug.querySelector('pre').textContent=JSON.stringify(window.storyLab.state,null,2);
    requestAnimationFrame(frame);
  }
  addEventListener('pagehide',checkpoint);
  window.storyLab={checkpoint,get state() {
    const {facts,claims}=Ledger.state.story;
    return {engine:name,id:node.id,act:cue.act,wait:cue.wait||null,elapsed:elapsed(),duration:cue.ms,
      busy,lang,answer,facts,claims,events,initMs,triggerMs,world:status};
  }};
  update();
  draw();
  if (node.id==='end') finish();
  if (node.id==='black') {
    const begin=$('begin');
    begin.textContent=tr('Begin with sound','开启声音并开始');
    const panel=$('start');
    voyagePausePanels().push(panel);
    panel.oncancel=event=>event.preventDefault();
    panel.showModal();
    $('skip').hidden=true;
    begin.onclick=()=>{
      panel.close();
      $('skip').hidden=false;
      since=performance.now();
      requestAnimationFrame(frame);
    };
  } else requestAnimationFrame(frame);
}

function ready() {
  if (!window.sailQA.scenePresented || !window.sailQA.underway) requestAnimationFrame(ready);
  else start().catch(fail);
}
requestAnimationFrame(ready);
