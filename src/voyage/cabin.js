import { Activity } from './activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, setReadout, setReadoutAttribute, toast } from '../ui/dom.js';
import { t } from '../i18n/language.js';
import { M4, add3, clamp, cross3, dot3, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { junkShelter } from '../vessels/junk-geometry.js';
import { CabinFittings } from '../vessels/cabin-fitout.js';
import { Snd } from '../audio/soundscape.js';
import { vessel } from '../render/scene-resources.js';
import { DeckWalk } from './deck-walk.js';
import { Cam } from './camera.js';
import { readLocal, readLocalJSON, writeLocal } from '../storage/keys.js';

import { shipClock } from '../input/helm.js';



import { voyageProgressPrefix } from '../storage/keys.js';
import { activateVoyageAudio, unfoldPaper } from '../audio/voyage-audio.js';
import { DeckFoley } from '../audio/deck-detail.js';

/* ---------- a seat under the stern shelter ---------- */
const Cabin = {
  active:false, interior:false, lit:true, steady:false, tea:false, lookYaw:.18, lookPitch:-.047, shift:null,
  preference:'lone-sail.cabin-steady', notebook:voyageProgressPrefix()+'cabin-note',
  preferenceMedia:matchMedia('(prefers-reduced-motion: reduce)'),
  init() {
    this.controls=byId('cabin-controls');
    this.note=byId('cabin-notebook');
    const saved=readLocal(this.preference);
    this.steady=saved===null ? this.preferenceMedia.matches : saved==='true';
    byId('cabin-open').onclick=()=>this.open();
    byId('passage-helm').addEventListener('click',()=>this.close(),{capture:true});
    byId('cabin-leave').onclick=()=>this.close(false);
    byId('cabin-lamp').onclick=()=>{this.lit=!this.lit;this.sync();};
    byId('cabin-seat').onclick=()=>this.seat();
    byId('cabin-log').onclick=()=>this.openLog();
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>this.syncNotebookCopy()));
    byId('cabin-steady').onclick=()=>{
      this.steady=!this.steady;
      writeLocal(this.preference,String(this.steady));
      this.sync();
    };
    byId('cabin-log-form').onsubmit=e=>{
      e.preventDefault();
      if (!writeLocal(this.notebook,JSON.stringify({text:byId('cabin-log-text').value,clock:shipClock()}))) {
        setReadout(byId('cabin-log-status'),t('cabin-notebook','writeFailed'));
        return;
      }
      this.note.close();
      toast(t('cabin-notebook','saved'));
    };
    byId('cabin-log-close').onclick=()=>this.note.close();
    this.sync();
  },
  open() {
    if(this.active){this.close(false);return;}
    if(Activity.fishing!=='off' || Activity.temple || Activity.naturalist || document.querySelector('dialog[open]')) return;
    DeckWalk.close();
    closeDeckTools();
    this.interior=Boat.ship.id==='junk';
    if(this.interior) CabinFittings.load();
    this.previous={mode:Cam.mode,encounter:Cam.encounter,frameX:Cam.frameX,frameY:Cam.frameY,
      minFrameAspect:Cam.minFrameAspect,yawOff:Cam.yawOff,pitch:Cam.pitch,lensScale:Cam.lensScale,deckEye:Cam.deckEye};
    this.beginShift(true);
    this.active=true; this.lookYaw=this.interior?-.20:0; this.lookPitch=this.interior?-.086:0;
    this.tea=false;
    Object.assign(Cam,{mode:2,encounter:false,glanceUntil:0,frameX:0,frameY:0,minFrameAspect:0,lensScale:1,deckEye:null,first:true});
    if(this.interior && !this.shift) DeckFoley.doorway(true);
    this.syncNotebookCopy();
    this.sync(); byId('cabin-leave').focus({preventScroll:true});
  },
  close(immediate=true) {
    if(!this.active){if(immediate)this.shift=null;return;}
    DeckFoley.cancelSteps();
    this.beginShift(false);
    if(immediate) this.shift=null;
    this.active=false;
    Object.assign(Cam,this.previous);
    this.previous=null; Cam.first=true;
    if(this.interior && !immediate && !this.shift) DeckFoley.doorway(false);
    const restoreFocus=this.controls.contains(document.activeElement);
    this.sync();
    if(restoreFocus) byId('deck-tools-toggle').focus({preventScroll:true});
  },
  beginShift(entering) {
    this.shift=null;
    if(this.steady || this.preferenceMedia.matches || !Cam.vp) return;
    const eye=M4.xform(Boat.inv,Cam.pos);
    const cabinToCamera=this.interior?Math.max(0,Math.hypot(...eye)-8):0;
    this.shift={entering,time:0,duration:(this.interior?.76:.38)+Math.min(3.2,cabinToCamera/27),eye,
      dir:M4.xdir(Boat.inv,Cam.dir),up:M4.xdir(Boat.inv,Cam.up),fov:Cam.fov};
  },
  adjust(dx,dy) {
    this.lookYaw=clamp(this.lookYaw+dx*.004,-1.18,1.18);
    this.lookPitch=clamp(this.lookPitch-dy*.004,-.67,.32);
  },
  camera(cam) {
    // The eye remains on the actual hull. Comfort mode stabilizes the view
    // roll without freezing the relative motion of the windows and horizon.
    const local=this.interior ? junkShelter.eye : vessel.attach.eye.at;
    const yaw=this.lookYaw;
    const pitch=this.lookPitch;
    const aimed=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)];
    cam.pos=M4.xform(Boat.model,local);
    cam.up=norm3(mix3([0,1,0],M4.xdir(Boat.model,[0,1,0]),this.steady?.12:.88));
    cam.tgt=add3(cam.pos,M4.xdir(Boat.model,aimed));
    cam.fov=(this.interior?67:59)*Math.PI/180;
    cam.atCrewEye=!this.interior && !!vessel.attach['crew.neck'];
  },
  animateCamera(cam,dt) {
    const shift=this.shift;
    if(!shift) return;
    shift.time+=dt;
    const end=M4.xform(Boat.inv,cam.pos), heading=norm3(cam.tgt.map((v,i)=>v-cam.pos[i]));
    if(!shift.entering && shift.time===dt && this.interior) shift.duration+=Math.min(3.2,Math.max(0,Math.hypot(...end)-8)/27);
    const t=clamp(shift.time/shift.duration,0,1);
    if(this.interior && !shift.steps && t>=(shift.entering ? 2/3 : 1/3)){
      shift.steps=true;
      DeckFoley.doorway(shift.entering);
    }
    if(t>=1){this.shift=null;return;}
    let eye=mix3(shift.eye,end,smooth(0,1,t));
    if(this.interior){
      // Travel from the exterior via the open stern. Drop beneath the roof
      // outside the transom, then pass through the centre of the arch.
      const door=junkShelter.doorway;
      const outside=[0,3.05,-5.37];
      const way=shift.entering?[shift.eye,outside,door,end]:[shift.eye,door,outside,end];
      const part=Math.min(2,Math.floor(t*3));
      eye=mix3(way[part],way[part+1],smooth(0,1,t*3-part));
    }
    const eased=smooth(0,1,t);
    cam.pos=M4.xform(Boat.model,eye);
    const startDir=M4.xdir(Boat.model,shift.dir), startUp=M4.xdir(Boat.model,shift.up);
    const cosTurn=clamp(dot3(startDir,heading),-1,1), turn=Math.acos(cosTurn)*eased;
    const tangent=cosTurn<-.9999 ? norm3(cross3(Math.abs(startDir[1])>.9?[1,0,0]:[0,1,0],startDir)) :
      norm3(add3(heading,scale3(startDir,-cosTurn)));
    cam.tgt=add3(cam.pos,add3(scale3(startDir,Math.cos(turn)),scale3(tangent,Math.sin(turn))));
    cam.up=norm3(mix3(startUp,cam.up,eased));
    cam.fov=lerp(shift.fov,cam.fov,eased);
  },
  seat() {
    this.tea=!this.tea;
    this.lookYaw=this.tea&&this.interior?-.55:-.20;
    this.lookPitch=this.tea&&this.interior?-.33:-.086;
    if(this.tea && this.active && this.interior) {
      activateVoyageAudio();
      if(Snd.ready && Snd.ctx.state==='running'){
        const t=Snd.ctx.currentTime,out=Snd.fxPan(-.18,.12);
        const recording=Snd.playFoley('cabinCup',t,1,.33,out);
        if(recording) recording.onended=()=>out.disconnect();
        else {
          Snd.tone(t,.12,1570,910,.028,out,'sine',.006);
          const tail=Snd.burst(Snd.pink,t+.13,.29,980,.85,.044,'bandpass',out,.06,620);
          tail.s.addEventListener('ended',()=>out.disconnect(),{once:true});
        }
      }
    }
    this.sync();
  },
  syncNotebookCopy() {
    const tag = document.documentElement.dataset.gameLanguage==='zh' ? 'zh-Hans' : 'en';
    for (const [id,key] of [['cabin-log','open'],['cabin-log-title','title'],['cabin-log-save','save']]) {
      const el=byId(id);
      setReadoutAttribute(el,'lang',tag);
      setReadout(el,t('cabin-notebook',key));
    }
    const close=byId('cabin-log-close');
    setReadoutAttribute(close,'lang',tag);
    setReadoutAttribute(close,'aria-label',t('cabin-notebook','close'));
    setReadoutAttribute(byId('cabin-log-text'),'aria-label',t('cabin-notebook','body'));
    setReadoutAttribute(byId('cabin-log-status'),'lang',tag);
  },
  openLog() {
    if(!this.active || this.note.open) return;
    const saved=readLocalJSON(this.notebook);
    byId('cabin-log-text').value=typeof saved?.text==='string'?saved.text.slice(0,1200):'';
    const hasClock=typeof saved?.clock==='string';
    setReadout(byId('cabin-log-status'),t('cabin-notebook',hasClock?'previous':'current',{clock:hasClock?saved.clock:shipClock()}));
    unfoldPaper(false);
    this.note.showModal();
  },
  sync() {
    this.controls.hidden=!this.active;
    byId('cabin-lamp').hidden=!this.interior;
    byId('cabin-seat').hidden=!this.interior;
    byId('cabin-lamp').setAttribute('aria-pressed',String(this.lit));
    byId('cabin-seat').setAttribute('aria-pressed',String(this.tea));
    byId('cabin-steady').setAttribute('aria-pressed',String(this.steady));
  }
};

export { Cabin };
