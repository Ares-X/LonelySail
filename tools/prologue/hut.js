// Rehearsal entry, bundled only by build.cjs. The shore owns the pause and the
// return camera. Ink owns the text, choices and order of the performances.
import {ShoreVisit} from './src/harbour/shore-visit.js';
import {rainLighthouseTrial} from './src/voyage/catalog.js';
import {StoryRunner} from './src/story/runner.js';
import {Anchorage} from './src/voyage/anchorage.js';
import {Weather} from './src/world/weather.js';
import {OVR} from './src/world/weather-presets.js';
import {UI} from './src/ui/hud.js';
import {Chart} from './src/navigation/chart.js';
import {HARBOURS} from './src/world/geography.js';
import {activateVoyageAudio} from './src/audio/voyage-audio.js';
import {Snd} from './src/audio/soundscape.js';
import {byId} from './src/ui/dom.js';
import {openHut,lamplight} from './amos/Amos.mjs';
import {score} from './amos/film/score.js';
import cues from './amos/cues.json';
import room from './amos/hut-ambience.mp3';
import lamp from './amos/hut.mp3';
import sounds from './amos/amos-match.mp3';

// Share the voyage audio context so the room follows tab suspension and mute.
function roomSound() {
  activateVoyageAudio();
  const {ctx,amb}=Snd;
  const sources=new Set();
  let buffers, inside=true;
  if (ctx) Promise.all([room,lamp,sounds].map(bytes=>ctx.decodeAudioData(bytes.buffer)))
    .then(decoded=>{ buffers=decoded; if (inside) bed(); })
    .catch(error=>console.warn('小屋声音未载入',error));
  function play(index,offset=0,length) {
    if (!buffers) return;
    const source=ctx.createBufferSource();
    source.buffer=buffers[index];
    source.loop=index===0;
    source.connect(amb);
    sources.add(source);
    source.onended=()=>sources.delete(source);
    source.start(0,offset,length);
  }
  function stop() {
    inside=false;
    for(const source of sources) source.stop();
    sources.clear();
  }
  function bed() { inside=true; play(0); }
  return {
    cue(name) { play(2,...cues[name]); },
    lamp() { stop(); play(1); },
    resume() { stop(); bed(); },
    stop
  };
}

function enter() {
  const panel=ShoreVisit.panel, dialogue=byId('story-dialogue');
  const canvas=document.createElement('canvas'), skip=document.createElement('button');
  const anchor=document.createComment('story-dialogue');
  dialogue.before(anchor);
  panel.classList.add('in-hut');
  canvas.id='amos-hut';
  canvas.setAttribute('aria-label','灯岬守灯人的小屋');
  skip.id='hut-skip';
  skip.textContent='略过动作';
  skip.hidden=true;
  panel.append(canvas,skip,dialogue);
  const audio=roomSound(), reduced=document.documentElement.dataset.motion==='calm' || matchMedia('(prefers-reduced-motion: reduce)').matches;
  let actor, timer, frame, morning=false;
  function pose(name) {
    actor??=openHut(canvas,{reduced,sound:audio.cue});
    actor.act(name);
  }
  function dismiss() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    actor?.close();
    actor=null;
  }
  function dawn() {
    if (morning) return;
    morning=true;
    dismiss();
    audio.stop();
    panel.classList.remove('in-hut');
    panel.classList.add('at-dawn');
    canvas.hidden=true;
    // The voyage clock is held while ashore. Use the same snapshot as a
    // morning departure rather than asking the paused simulation to advance.
    Weather.hour=6;
    Weather.hourTgt=null;
    Weather.init(OVR.find(preset=>preset.name==='晨间薄雾'));
    Anchorage.refreshDawnSky();
    byId('weather-mode').value=String(Weather.ovr);
    const [eye,target]=ShoreVisit.plan.overview;
    ShoreVisit.look({eye,target,fov:46});
  }
  function cancel(event) {
    event.preventDefault();
    if (!skip.hidden) skip.click();
  }
  panel.addEventListener('cancel',cancel);
  ShoreVisit.enterHut=null;
  pose('amos_idle');

  function play(name,resume) {
    canvas.dataset.act=name;
    if (name==='dream') {
      // Keep the last marked page beneath the dream. Never replay the pen
      // or the hand opening the book when the captain wakes.
      const page=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height);
      actor.close();
      actor=null;
      canvas.width=page.width;
      canvas.height=page.height;
      canvas.getContext('2d').putImageData(page,0,0);
      audio.stop();
      canvas.classList.add('dream');
      return resume();
    }
    if (name==='wake') {
      canvas.classList.remove('dream');
      audio.resume();
      return resume();
    }
    if (name==='dawn') { dawn(); return resume(); }
    let finish=()=>{}, duration;
    if (name==='lamplight') {
      dismiss();
      const paint=lamplight(canvas), start=performance.now();
      duration=10;
      if (!reduced) {
        audio.lamp();
        let previous=-1;
        function tick(now) {
          const t=Math.max(0,(now-start)/1000), index=Math.floor(24*t);
          if (index!==previous) { paint(t); previous=index; }
          if(t<duration) frame=requestAnimationFrame(tick);
        }
        frame=requestAnimationFrame(tick);
      }
      finish=()=>{ cancelAnimationFrame(frame); paint(duration); audio.resume(); };
    } else {
      const action='amos_'+name;
      dismiss();
      pose(action);
      duration=score[action].length;
    }
    function done() {
      clearTimeout(timer);
      skip.hidden=true;
      skip.onclick=null;
      finish();
      resume();
    }
    if (reduced) return done();
    skip.hidden=false;
    skip.focus({preventScroll:true});
    skip.onclick=()=>{
      if (name!=='lamplight') {
        dismiss();
        audio.resume();
        actor=openHut(canvas,{reduced:true,sound:audio.cue});
        actor.act('amos_'+name);
      }
      done();
    };
    timer=setTimeout(done,duration*1000);
  }
  function close() {
    dawn();
    panel.classList.remove('at-dawn');
    panel.removeEventListener('cancel',cancel);
    anchor.replaceWith(dialogue);
    canvas.remove();
    skip.remove();
    ShoreVisit.go('cottage');
    const port=HARBOURS.find(p=>p.id==='home');
    Weather.paused=false;
    Chart.select(port);
    byId('rain-guide-title').textContent='天亮了 · 去起航港';
    UI.rainLeg={port,words:{
      light:'罗盘金标指向起航港。到对岸去找肖和哈蒂。',
      berth:'慢慢驶进起航港，收帆稳住船。',
      arrived:'已抵达起航港。上岸可以去饭馆和船匠工坊。'
    }};
    UI.updateRainLighthouse();
  }
  StoryRunner.init({person:'amos',play,close});
}

if (rainLighthouseTrial) {
  ShoreVisit.enterHut=enter;
  UI.rainLeg={port:HARBOURS.find(p=>p.id==='cape'),words:{
    arrived:'已抵达灯岬。上岸沿石阶走，去小屋找阿莫斯。'
  }};
  byId('practice-return').textContent='重新试航';
}
