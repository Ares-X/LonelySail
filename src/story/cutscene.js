/* global STORY_CONTENT */
import { Cam } from '../voyage/camera.js';
import { Weather } from '../world/weather.js';
import { OVR } from '../world/weather-presets.js';
import { HelmAssist } from '../navigation/pilotage.js';
import { Snd } from '../audio/soundscape.js';
import { activateVoyageAudio } from '../audio/voyage-audio.js';
import { storyFoley } from './commands.js';

// The staging a passage asks for with tags as its lines are reached: the camera, a held clock,
// a weather preset, taking the helm, a sound. Whatever it changes is put back when the passage
// ends, however it ends (read through, skipped or answered), so a cutscene never keeps the
// player's helm, clock or weather. `wait` and `picture` are staged by the dialogue itself.
// The words content may use are listed in commands.js; each needs its entry here.
const levels={woodStep:.38,caneTap:.33,ledgerOpen:.4,penScratch:.28};
const views={follow:0, vista:1, deck:2};
let bank, cue, room;

function loadBank() {
  bank ??= Snd.loadFoley(Snd.ctx,STORY_CONTENT.foley,storyFoley).then(clips=>{
    Object.assign(Snd.foley,clips);
    return true;
  }).catch(error=>{
    console.warn('Story audio',error);
    bank=null;
    return false;
  });
  return bank;
}

// The diagnostic passage can start before the first gesture. Try again on Continue.
// Duck only the music output, leaving both saved volume sliders untouched.
function hutAudio() {
  if (room) return;
  if (navigator.userActivation.isActive) activateVoyageAudio();
  if (!Snd.ready) return;
  Snd.P(Snd.mus.gain,0,.08);
  const pending=room={};
  loadBank();
  Snd.loadFoley(Snd.ctx,STORY_CONTENT.hut,{rainByStove:[0,10,1]}).then(({rainByStove})=>{
    if (room!==pending) return;
    const source=pending.source=Snd.ctx.createBufferSource();
    source.buffer=rainByStove;
    source.loop=true;
    source.connect(Snd.amb);
    source.start();
  }).catch(error=>console.warn('Story ambience',error));
}

function leaveHut() {
  if (!room) return;
  room.source?.stop();
  room.source?.disconnect();
  room=null;
  Snd.P(Snd.mus.gain,Snd.musicOn ? Snd.musicLevel : 0,.18);
}

function stopFoley() {
  cue?.source?.stop();
  cue=null;
}

// An Ink cue belongs to one action. A late decode must never follow the player
// into another conversation. Reuse the voyage mixer and its ambient control.
function playSound(name) {
  if (name==='thunder') {
    if (Snd.ready) Snd.thunder(0,1,()=>0);
    return;
  }
  stopFoley();
  if (!Snd.ready && navigator.userActivation.isActive) activateVoyageAudio();
  if (!Snd.ready || !Snd.ambientLevel || document.hidden) return;
  const pending=cue={};
  loadBank().then(loaded=>{
    if (!loaded || cue!==pending || document.hidden || !Snd.ambientLevel || Snd.ctx.state!=='running') return;
    pending.source=Snd.playFoley(name,Snd.ctx.currentTime,1,levels[name]??.48,Snd.amb);
  });
}

export const StoryCutscene={
  helm:false, saved:null, stopFoley, hutAudio, leaveHut,
  stage(name,[value]) {
    if (name==='sound') { playSound(value); return; }
    if (!(name in this.commands)) return;
    this.saved ??= {view:Cam.mode, paused:Weather.paused, ovr:Weather.ovr, hold:HelmAssist.hold};
    this.commands[name].call(this,value);
  },
  commands:{
    camera(view) { if (Cam.mode!==views[view]) Cam.selectView(views[view]); },
    clock(hour) { Weather.jumpHour(Number(hour)); Weather.paused=true; },
    weather(name) { Weather.setOverride(OVR.findIndex(preset=>preset.name===name)); },
    // The boat keeps its heading under the assist while the player's orders are set aside.
    helm(order) { this.helm=order==='take'; HelmAssist.hold=this.helm || this.saved.hold; }
  },
  restore() {
    leaveHut();
    stopFoley();
    const saved=this.saved;
    if (!saved) return;
    this.saved=null; this.helm=false; HelmAssist.hold=saved.hold;
    Weather.paused=saved.paused; Weather.setOverride(saved.ovr);
    if (Cam.mode!==saved.view) Cam.selectView(saved.view);
  }
};
