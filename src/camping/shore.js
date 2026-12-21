import { UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, setReadout } from '../ui/dom.js';
import { campBenchSeat, campCanvasHeight } from '../world/camp-canopy-layout.js';
import { Globe } from '../world/geography.js';
import { canvas } from '../render/context.js';
import { add3, angWrap, clamp, lerp, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { PineCampSite } from './site.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';

import { Chart } from '../navigation/chart.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Keys, resetInput } from '../input/helm.js';


import { CampLife } from './life.js';
import { applyCampText, campText } from './text.js';
import { advanceShoreGait, bindShoreButtonTouches, campPostStepBlocker, slideCampStep, SHORE_WALK_SPEED } from './controls.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { voyagePosition } from '../voyage/position.js';
import { Anchorage } from '../voyage/anchorage.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { S, underway } from '../voyage/state.js';
import { StoryEvents } from '../story/events.js';

// The ship remains under Anchorage.restrain while the player walks in chart metres.
const CampShore = {
  active:false, standing:null, site:PineCampSite, player:null, anchor:null,
  motion:matchMedia('(prefers-reduced-motion: reduce)'),
  held:new Set(), releasedOnBoat:new Set(), stick:{x:0,y:0,pointer:null},
  init() {
    this.landButton=byId('shore-land'); this.approach=byId('shore-approach');
    this.controls=byId('shore-controls'); this.seatButton=byId('shore-seat');
    bindShoreButtonTouches(this.controls);
    this.landButton.onclick=()=>this.land();
    this.drop=byId('shore-drop');
    this.drop.onclick=()=>Anchorage.drop(true);
    this.go=byId('shore-go');
    this.go.onclick=()=>{
      if (Anchorage.point || !this.idle()) return;
      Chart.select(Chart.woodlandAnchorage,true);
      Chart.updateRoute();
      PassagePilot.start();
    };
    byId('shore-return').onclick=()=>this.returnToBoat();
    byId('shore-help').onclick=()=>UI.togglePanel('help');
    this.seatButton.onclick=()=>this.toggleSeat();
    this.pad=byId('shore-move');
    const move=e=>{
      if (this.stick.pointer!==e.pointerId) return;
      const r=this.pad.getBoundingClientRect(), half=r.width*.5;
      const x=(e.clientX-r.left-half)/(half*.70), y=(r.top+half-e.clientY)/(half*.70);
      const scale=Math.max(1,Math.hypot(x,y));
      this.stick.x=x/scale; this.stick.y=y/scale;
      this.pad.style.setProperty('--stick-x',(this.stick.x*half*.55)+'px');
      this.pad.style.setProperty('--stick-y',(-this.stick.y*half*.55)+'px');
    };
    this.pad.onpointerdown=e=>{
      if (!this.active || e.button!==0 || this.stick.pointer!==null) return;
      e.preventDefault();
      this.stick.pointer=e.pointerId; this.pad.setPointerCapture(e.pointerId); move(e);
    };
    this.pad.onpointermove=move;
    this.pad.onpointerup=this.pad.onpointercancel=this.pad.onlostpointercapture=e=>{
      if (this.stick.pointer===e.pointerId) this.resetStick();
    };
    this.syncLanguage();
    byId('game-language').addEventListener('change',()=>queueMicrotask(()=>{
      this.syncLanguage();
      this.syncLanding();
      if (this.active) {
        this.syncSeat();
        CampLife.syncControls();
      }
    }));
  },
  syncLanguage() {
    applyCampText(this.controls);
    setReadout(this.landButton,campText('goAshore'));
    setReadout(this.go,campText('goAnchorage'));
  },
  nearWater(point,range) {
    const w=this.site.landingWater;
    return Math.abs(point.z-w.z)<=range && Math.hypot(Globe.dx(point.x-w.x),point.z-w.z)<=range;
  },
  idle() {
    return underway && !PassagePilot.target && !Cabin.active && !Cabin.shift && !DeckWalk.previousView &&
      Activity.fishing==='off' && !Activity.naturalist && !Activity.temple && Activity.trial!=='sailing' &&
      !FogVoyage.live && !MailRelay.live && !OffshoreMail.live && !document.querySelector('dialog[open]');
  },
  nearLanding(point) {
    return this.nearWater(point,25);
  },
  canLand() {
    const point=Anchorage.point;
    return !this.active && point && this.nearLanding(point) && this.idle() &&
      Boat.area<=.08 && Math.hypot(Boat.u,Boat.v)<=.72 &&
      Anchorage.contains(point,Weather.absX(),Weather.absZ()) &&
      !Anchorage.exposed(point);
  },
  syncLanding() {
    if (!this.landButton) return;
    const point=Anchorage.point;
    const can=!!(point && this.canLand());
    if (this.landButton.hidden===can) this.landButton.hidden=!can;
    let advice='', offer=false, drop=false, watch=false;
    const water=this.site.landingWater;
    const distance=Math.hypot(Globe.dx(Weather.absX()-water.x),Weather.absZ()-water.z);
    const guiding=PassagePilot.target===Chart.woodlandAnchorage;
    if (!can && !this.active && underway && distance<=(point ? 72 : 450) && (guiding || this.idle())) {
      const range=campText('shoreRange',{metres:Math.ceil(distance)});
      if (guiding || distance>25 && !point) {
        advice=range;
        offer=!guiding;
      } else if (point) {
        advice=!this.nearLanding(point) ? campText('shoreTooFar') :
          Anchorage.landingWarning(point) || campText('shoreSettle');
      } else {
        const result=Anchorage.dropSurvey(false,true);
        if (typeof result==='string') advice=result;
        else if (result) {
          drop=this.nearLanding(result);
          const rough=drop && Anchorage.landingWarning(result);
          watch=!!rough;
          advice=!drop ? campText('shoreApproach') : rough || campText('shoreDrop');
        }
      }
    }
    if (offer && S.simT<Anchorage.adviceUntil) {
      const reason=Anchorage.dropSurvey();
      if (typeof reason==='string') advice=campText('shoreJoin',{advice,reason});
    }
    if (this.drop.hidden===drop) this.drop.hidden=!drop;
    if (drop) setReadout(this.drop,campText(watch?'shoreWatch':'shoreAnchor'));
    if (this.go.hidden===offer) this.go.hidden=!offer;
    if (advice) setReadout(byId('shore-advice'),campText('shoreClose',{advice}));
    if (this.approach.hidden===!!advice) this.approach.hidden=!advice;
  },
  land() {
    if (!this.canLand()) return false;
    const anchor=Anchorage.point;
    if (typeof Anchorage.survey(anchor,Boat.ship,Freight.cargoKg,voyagePosition())==='string') return false;
    this.active=true; this.anchor=anchor; this.ship=Boat.ship;
    this.player={...this.site.landing}; this.stride=0; this.gaitAmount=0; this.bob=0;
    this.stepDistance=0; this.rightStep=false;
    const target=this.site.world(1.3,-.7);
    this.face(target,-.12);
    this.crossing=this.motion.matches ? null :
      {x:Cam.pos[0]+Waves.originX,y:Cam.pos[1],z:Cam.pos[2]+Waves.originZ,t:0};
    for (const code of Object.keys(Keys)) if (Keys[code]) this.releasedOnBoat.add(code);
    closeDeckTools(); resetInput(); Cam.glanceUntil=0;
    document.documentElement.toggleAttribute('data-ashore',true);
    this.controls.hidden=false;
    this.canvasHeight=campCanvasHeight(CampLife.roof,(u,v)=>this.site.ground(u,v));
    CampLife.enter(this.site);
    StoryEvents.emit('camp',this.site.id);
    this.syncLanding(); this.syncSeat(); Cam.update(0);
    canvas.focus({preventScroll:true});
    Anchorage.save();
    return true;
  },
  returnToBoat() {
    if (!this.active) return false;
    for (const key of this.held) this.releasedOnBoat.add(key);
    CampLife.leave(); CampAudio.leave(); resetInput();
    this.active=false; this.player=this.anchor=this.ship=this.crossing=this.standing=null;
    document.documentElement.removeAttribute('data-ashore');
    this.controls.hidden=true;
    Cam.first=true; Cam.update(0); Anchorage.save(); this.syncLanding();
    canvas.focus({preventScroll:true});
    return true;
  },
  ground(x,z) {
    const p=this.site.local(x,z);
    return this.site.ground(p.u,p.v);
  },
  distanceTo(u,v) {
    if (!this.player) return Infinity;
    const p=this.site.local(this.player.x,this.player.z);
    return Math.hypot(p.u-u,p.v-v);
  },
  face(point,pitch) {
    this.yaw=Math.atan2(Globe.dx(point.x-this.player.x),point.z-this.player.z);
    this.pitch=pitch;
  },
  look(dx,dy) {
    this.yaw=angWrap(this.yaw-dx*.004);
    this.pitch=clamp(this.pitch-dy*.0035,-1.2,1.15);
  },
  get seated() { return !!this.standing; },
  canSit() {
    const from=this.site.local(this.player.x,this.player.z);
    return Math.hypot(from.u-campBenchSeat.u,from.v-campBenchSeat.v)<=2.4 &&
      !campPostStepBlocker(CampLife.roof,from,campBenchSeat);
  },
  syncSeat() {
    const near=this.seated || this.canSit();
    if (this.seatButton.hidden===near) this.seatButton.hidden=!near;
    setReadout(this.seatButton,campText(this.seated ? 'stand' : 'sit'));
  },
  toggleSeat() {
    if (!this.active || (!this.seated && !this.canSit())) return;
    this.resetMovement();
    this.bob=this.gaitAmount=0;
    if (this.seated) this.stand();
    else {
      this.standing=this.player;
      this.player=this.site.world(campBenchSeat.u,campBenchSeat.v);
      this.face(this.site.fire,-.27);
    }
    this.syncSeat(); Cam.update(0);
  },
  stand() {
    // The last standing spot is clear. Never start a walking step inside the seat.
    this.player=this.standing;
    this.standing=null;
  },
  resetStick() {
    const id=this.stick.pointer;
    this.stick.pointer=null; this.stick.x=this.stick.y=0;
    if (!this.pad || id===null) return;
    if (this.pad.hasPointerCapture(id)) this.pad.releasePointerCapture(id);
    this.pad.style.removeProperty('--stick-x'); this.pad.style.removeProperty('--stick-y');
  },
  resetMovement() {
    this.held.clear(); this.resetStick();
  },
  handleKey(e) {
    if (this.releasedOnBoat.has(e.code)) {
      if (e.repeat) { e.preventDefault(); return true; }
      this.releasedOnBoat.delete(e.code);
    }
    if (!this.active) return false;
    if (document.querySelector('dialog[open]') || e.target.closest?.('select,input,textarea')) return true;
    if (['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'].includes(e.code)) {
      this.held.add(e.code); e.preventDefault();
    }
    if (e.code==='Escape' && !e.repeat) { e.preventDefault(); this.returnToBoat(); }
    return true;
  },
  releaseKey(code) {
    this.held.delete(code); this.releasedOnBoat.delete(code);
  },
  walk(dx,dz) {
    const p=this.site.local(this.player.x+dx,this.player.z+dz);
    p.u=clamp(p.u,-10,10); p.v=clamp(p.v,-9,8);
    const r=Math.hypot(p.u,p.v);
    if (r<.91) {
      // Keep the last approach direction even if a full stride hits the centre.
      const previous=r>.001 ? p : this.site.local(this.player.x,this.player.z);
      const angle=Math.atan2(previous.u,previous.v);
      p.u=.91*Math.sin(angle); p.v=.91*Math.cos(angle);
    }
    const next=slideCampStep(CampLife.roof,this.site.local(this.player.x,this.player.z),p);
    if (!next || this.site.ground(next.u,next.v)<.65) return;
    this.player=this.site.world(next.u,next.v);
  },
  update(dt,viewDt) {
    if (this.anchor!==Anchorage.point || this.ship!==Boat.ship ||
        !Anchorage.contains(this.anchor,Weather.absX(),Weather.absZ())) {
      this.returnToBoat(); return;
    }
    if (this.crossing) {
      this.crossing.t+=viewDt;
      if (this.crossing.t>=1.2) this.crossing=null;
    }
    const down=(a,b)=>Number(this.held.has(a) || this.held.has(b));
    const forward=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')+this.stick.y;
    const right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+this.stick.x;
    const length=Math.hypot(forward,right);
    let footfall=false, distance=0;
    if (length>.04) {
      if (this.seated) this.stand();
      const sn=Math.sin(this.yaw), cs=Math.cos(this.yaw), step=SHORE_WALK_SPEED*viewDt/Math.max(1,length);
      const previous=this.player;
      this.walk((sn*forward-cs*right)*step,(cs*forward+sn*right)*step);
      distance=Math.hypot(Globe.dx(this.player.x-previous.x),this.player.z-previous.z);
      // Measure the movement accepted by the terrain so blocked input
      // and the initial boat-to-shore camera transition stay silent.
      if (!this.crossing) {
        const strideMetres=.73;
        this.stepDistance+=distance;
        if (this.stepDistance>=strideMetres) {
          this.stepDistance%=strideMetres;
          this.rightStep=!this.rightStep;
          footfall=true;
        }
      }
      this.syncSeat();
    }
    advanceShoreGait(this,this.crossing?0:distance,viewDt,this.motion.matches);
    CampLife.update(dt);
    if(footfall) {
      const {wetness,sand}=CampLife.sample().listener;
      CampAudio.step(this.rightStep,Math.min(1,length,distance/(SHORE_WALK_SPEED*viewDt)),wetness,sand);
    }
  },
  camera(cam) {
    let x=Globe.dx(this.player.x-Waves.originX), z=this.player.z-Waves.originZ;
    const uv=this.site.local(this.player.x,this.player.z);
    let y=this.site.ground(uv.u,uv.v)+(this.seated?1.03:1.59)+this.bob;
    const roof=CampLife.roof;
    if (uv.u>roof.uMin-.4 && uv.u<roof.uMax+.4 && uv.v>roof.vMin-.4 && uv.v<roof.vMax+.4) {
      // Duck under the low rear edge, including the sag in the middle of the canvas.
      const u=clamp((uv.u-roof.uMin)/(roof.uMax-roof.uMin),0,1);
      const v=clamp((uv.v-roof.vMin)/(roof.vMax-roof.vMin),0,1);
      const high=this.canvasHeight(u,v)-.21;
      const edge=Math.min(uv.u-roof.uMin,roof.uMax-uv.u,uv.v-roof.vMin,roof.vMax-uv.v);
      y=lerp(y,Math.min(y,high),smooth(-.4,-.14,edge));
    }
    if (this.crossing) {
      const c=this.crossing, t=smooth(0,1.2,c.t);
      x+=Globe.dx(c.x-this.player.x)*(1-t); z+=(c.z-this.player.z)*(1-t);
      const beach=this.site.local(x+Waves.originX,z+Waves.originZ);
      y=Math.max(lerp(c.y,y,t),this.site.ground(beach.u,beach.v)+.80);
    }
    const level=Math.cos(this.pitch);
    cam.pos=[x,y,z]; cam.dir=[Math.sin(this.yaw)*level,Math.sin(this.pitch),Math.cos(this.yaw)*level];
    cam.tgt=add3(cam.pos,cam.dir); cam.up=[0,1,0]; cam.fov=65*Math.PI/180;
  }
};

export { CampShore };
