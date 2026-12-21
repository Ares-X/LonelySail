import { UI } from './aboard.js';
import { Activity } from './activity.js';
import { byId, closeDeckTools } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { M4, clamp, lerp } from '../core/math.js';
import { Boat } from '../vessels/boat-state.js';
import { Snd } from '../audio/soundscape.js';
import { vessel } from '../render/scene-resources.js';
import { Cam } from './camera.js';
import { Cabin } from './cabin.js';

import { cancelSailingButtons } from '../input/helm.js';


import { activateVoyageAudio } from '../audio/voyage-audio.js';
import { DeckFoley } from '../audio/deck-detail.js';

/* ---------- deck stations ---------- */
const DeckWalk = {
  previousView:null, station:'helm', sitting:false, spyglass:false, lantern:null, eyeHeight:1.52,
  motion:matchMedia('(prefers-reduced-motion: reduce)'), cut:null,
  init() {
    this.controls=byId('deck-controls');
    this.glass=byId('deck-glass');
    this.seat=byId('deck-seat');
    this.light=byId('deck-light');
    this.veil=byId('deck-veil');
    this.stations=this.controls.querySelectorAll('[data-deck-station]');
    byId('deck-walk').onclick=()=>this.toggle();
    byId('deck-leave').onclick=()=>this.close();
    byId('deck-hide-hud').onclick=byId('view-toggle').onclick=()=>this.toggleHUD();
    byId('deck-show-hud').onclick=()=>{this.toggleHUD();byId(this.controls.hidden?'deck-tools-toggle':'deck-hide-hud').focus();};
    for(const button of this.stations) button.onclick=()=>this.move(button.dataset.deckStation);
    this.seat.onclick=()=>{this.sitting=!this.sitting;this.sync();};
    this.glass.onclick=()=>{this.spyglass=!this.spyglass;this.sync();};
    this.light.onclick=()=>{
      this.lantern=this.lantern===null ? 1 : this.lantern===1 ? 0 : null;
      this.sync();
    };
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>this.syncActionCopy()));
    this.sync();
  },
  toggle() {
    if(Activity.fishing!=='off' || Activity.temple || Activity.naturalist) return;
    if(this.previousView){this.close();return;}
    Cabin.close();
    const {mode,encounter,dist,yawOff,pitch,idle,lensScale,frameX,frameY,minFrameAspect,vistaRange,vistaEye,deckEye}=Cam;
    this.previousView={mode,encounter,dist,yawOff,pitch,idle,lensScale,frameX,frameY,minFrameAspect,vistaRange,vistaEye,deckEye};
    Cam.mode=2; Cam.encounter=false; Cam.glanceUntil=0;
    Cam.frameX=Cam.frameY=Cam.minFrameAspect=0; Cam.deckEye=null;
    this.arrive('helm');
    this.showControls(true);
    this.controls.querySelector('[data-deck-station="helm"]').focus({preventScroll:true});
  },
  close() {
    if(!this.previousView) return;
    this.cancelCut();
    DeckFoley.cancelSteps();
    Object.assign(Cam,this.previousView);
    this.previousView=null; Cam.first=true;
    const returnFocus=this.controls.contains(document.activeElement);
    this.controls.hidden=true;
    if(UI.hidden) this.toggleHUD();
    if(returnFocus) byId('deck-tools-toggle').focus({preventScroll:true});
  },
  cancelCut() {
    this.cut?.cancel();
    this.cut=null;
  },
  arrive(station) {
    this.station=station; this.sitting=this.spyglass=false;
    this.eyeHeight=1.52;
    Cam.yawOff=vessel.attach[`crew.${station}.feet`]?.yaw ?? 0;
    Cam.pitch=station==='bow' ? -.12 : station==='helm' ? .1 : .02;
    Cam.idle=0; Cam.lensScale=1; Cam.first=true;
    this.sync();
  },
  async move(station) {
    this.cancelCut();
    if(!this.previousView || station===this.station || !['helm','bow','mast','stern'].includes(station)) return;
    if(!Snd.ready) activateVoyageAudio();
    const relocate=()=>{
      const previous=this.station;
      this.arrive(station);
      Cam.update(0);
      DeckFoley.betweenStations(previous,station);
    };
    if(this.motion.matches || typeof this.veil.animate!=='function'){relocate();return;}
    // A short dip hides the change of vantage point across the cabin and rig.
    const cover=this.veil.animate([{opacity:0},{opacity:1}],{duration:118,fill:'forwards'});
    this.cut=cover;
    await cover.finished.catch(()=>{});
    if(this.cut!==cover) return;
    relocate();
    requestAnimationFrame(()=>requestAnimationFrame(()=>{
      if(this.cut!==cover) return;
      const reveal=this.veil.animate([{opacity:1},{opacity:0}],{duration:152});
      this.cut=reveal;
      cover.cancel();
      reveal.finished.then(()=>{if(this.cut===reveal)this.cut=null;},()=>{});
    }));
  },
  takeHelm() {
    if(!this.previousView || (this.station==='helm' && !this.spyglass && !this.cut)) return;
    const previous=this.station;
    this.cancelCut(); this.arrive('helm');
    if(previous!=='helm'){
      Cam.update(0);
      DeckFoley.betweenStations(previous,'helm');
    }
  },
  toggleHUD() {
    closeDeckTools(); UI.hidden=!UI.hidden;
    if(UI.hidden) cancelSailingButtons();
    byId('hud').classList.toggle('hud-hidden',UI.hidden);
  },
  showControls(visible) {
    const hidden=!visible;
    if(this.controls.hidden===hidden) return;
    this.cancelCut();
    this.controls.hidden=hidden;
  },
  sync() {
    for(const button of this.stations) button.setAttribute('aria-pressed',String(button.dataset.deckStation===this.station));
    this.seat.disabled=this.station==='helm';
    this.seat.setAttribute('aria-pressed',String(this.sitting));
    this.glass.setAttribute('aria-pressed',String(this.spyglass));
    this.syncActionCopy();
  },
  syncActionCopy() {
    this.seat.textContent=t('deck-stations',this.sitting?'stand':'sit');
    this.glass.textContent=t('deck-stations',this.spyglass?'lowerGlass':'glass');
    this.light.textContent=t('deck-stations',this.lantern===null?'lightAuto':this.lantern?'lightOn':'lightOff');
  },
  // All player viewpoints on deck are resolved in the hull frame. The
  // steering view and the helm station use the same seated pose.
  eye(station,dt,yaw,pitch) {
    if(station==='helm'){
      const eye=vessel.attach.eye.at, joint=vessel.attach['crew.neck']?.at;
      if(!joint) return eye;
      // Turn about the nape so a downward glance clears the collar.
      const height=eye[1]-joint[1], reach=Math.hypot(eye[0]-joint[0],eye[2]-joint[2]);
      const bend=clamp(-.58*pitch,-.49,.75), c=Math.cos(bend), s=Math.sin(bend);
      const offset=reach*c+height*s;
      return M4.xform(vessel.crewPose(Boat.rudder),[joint[0]+Math.sin(yaw)*offset,
        joint[1]+height*c-reach*s,joint[2]+Math.cos(yaw)*offset]);
    }
    const foot=vessel.attach[`crew.${station}.feet`].at, height=this.sitting ? .94 : 1.52;
    this.eyeHeight=this.motion.matches ? height : lerp(this.eyeHeight,height,-Math.expm1(-9*dt));
    return [foot[0],foot[1]+this.eyeHeight,foot[2]];
  }
};

export { DeckWalk };
