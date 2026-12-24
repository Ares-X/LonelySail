import { CampLife, UI } from '../voyage/aboard.js';
import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, closeDeckTools, setReadout } from '../ui/dom.js';
import { Globe } from '../world/geography.js';
import { canvas } from '../render/context.js';
import { add3, angWrap, clamp, lerp, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Tide } from '../world/tide.js';
import { Weather } from '../world/weather.js';
import { campBeaches } from './beaches.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { Chart } from '../navigation/chart.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Keys, resetInput } from '../input/helm.js';
import { campPlace } from './camp-place.js';
import { TowerLives } from './tower-life.js';
import { applyCampText, campText } from './text.js';
import { advanceShoreGait, bindShoreButtonTouches } from './controls.js';
import { Reach } from './reach.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { voyagePosition } from '../voyage/position.js';
import { Anchorage } from '../voyage/anchorage.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { S, underway } from '../voyage/state.js';
import { StoryEvents } from '../story/events.js';

// Where a crew can go ashore. A place owns its ground, what stands in the way of a step and the things on it.
const camps=campBeaches.map(campPlace), places=[...camps,...TowerLives];

// The ship remains under Anchorage.restrain while the player walks in chart metres.
const CampShore = {
  // The pine clearing is part of that island's ground, visited or not. The place is the nearest landing.
  camp:campBeaches[0], place:camps[0],
  active:false, standing:null, stance:null, player:null, anchor:null,
  get site() { return this.place.site; },
  // The pine landing shares its mark with a sailing scene, which the chart owns.
  get mark() { return this.place.mark || Chart.woodlandAnchorage; },
  motion:matchMedia('(prefers-reduced-motion: reduce)'),
  held:new Set(), releasedOnBoat:new Set(), stick:{x:0,y:0,pointer:null},
  init() {
    this.landButton=byId('shore-land'); this.approach=byId('shore-approach');
    this.controls=byId('shore-controls'); this.hint=byId('shore-walk-hint'); this.note=byId('shore-note');
    bindShoreButtonTouches(this.controls);
    Reach.init();
    this.landButton.onclick=()=>this.land();
    this.drop=byId('shore-drop');
    this.drop.onclick=()=>Anchorage.drop(true);
    this.go=byId('shore-go');
    this.go.onclick=()=>{
      if (Anchorage.point || !this.idle()) return;
      Chart.select(this.mark,true);
      Chart.updateRoute();
      PassagePilot.start();
    };
    byId('shore-return').onclick=()=>this.returnToBoat();
    byId('shore-help').onclick=()=>UI.togglePanel('help');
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
      if (this.active) this.offer();
    }));
  },
  syncLanguage() {
    applyCampText(this.controls);
    this.controls.setAttribute('aria-label',this.place.area);
    this.controls.querySelector('header strong').textContent=this.place.title;
    setReadout(this.landButton,campText('goAshore'));
    this.nameAnchorage();
  },
  nameAnchorage() {
    this.anchorage=campText('anchorage-'+this.place.name);
    setReadout(this.go,campText('goAnchorage',{anchorage:this.anchorage}));
  },
  // While the captain is ashore the place stays the one they stand on.
  chooseLanding() {
    if (this.active) return;
    const x=Weather.absX(), z=Weather.absZ();
    const away=({site:{landingWater:w}})=>Math.hypot(Globe.dx(x-w.x),z-w.z);
    const nearest=places.reduce((best,place)=>away(place)<away(best)?place:best);
    if (nearest!==this.place) { this.place=nearest; this.nameAnchorage(); }
    nearest.approach?.(away(nearest));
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
    if (point.moorings) return point.moorings===this.place.moorings;
    return this.nearWater(point,this.place.reach);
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
    this.chooseLanding();
    const point=Anchorage.point;
    const can=!!(point && this.canLand());
    if (this.landButton.hidden===can) this.landButton.hidden=!can;
    let advice='', offer=false, drop=false, watch=false, tie=false;
    const water=this.site.landingWater;
    const distance=Math.min(Math.hypot(Globe.dx(Weather.absX()-water.x),Weather.absZ()-water.z),
      this.place.moorings?.range(Weather.absX(),Weather.absZ()) ?? Infinity);
    const guiding=PassagePilot.target===this.mark, {anchorage}=this;
    if (!can && !this.active && underway && distance<=(point ? 72 : this.place.hail ?? 450) && (guiding || this.idle())) {
      const range=campText('shoreRange',{anchorage,metres:Math.ceil(distance)});
      if (guiding || distance>this.place.reach && !point) {
        advice=range;
        offer=!guiding;
      } else if (point) {
        advice=!this.nearLanding(point) ? campText('shoreTooFar',{anchorage}) :
          Anchorage.landingWarning(point) || campText('shoreSettle');
      } else {
        const result=Anchorage.dropSurvey(false,true);
        if (typeof result==='string') advice=result;
        else if (result) {
          drop=this.nearLanding(result);
          const rough=drop && Anchorage.landingWarning(result);
          watch=!!rough; tie=!!result.moorings;
          advice=!drop ? campText('shoreApproach',{anchorage}) : rough || campText(result.moorings ? 'shoreTieAdvice' : 'shoreDrop');
        }
      }
    }
    if (offer && S.simT<Anchorage.adviceUntil) {
      const reason=Anchorage.dropSurvey();
      if (typeof reason==='string') advice=campText('shoreJoin',{advice,reason});
    }
    if (this.drop.hidden===drop) this.drop.hidden=!drop;
    if (drop) setReadout(this.drop,campText(tie?'shoreTie':watch?'shoreWatch':'shoreAnchor'));
    if (this.go.hidden===offer) this.go.hidden=!offer;
    if (advice) setReadout(byId('shore-advice'),campText('shoreClose',{advice}));
    if (this.approach.hidden===!!advice) this.approach.hidden=!advice;
  },
  land() {
    if (!this.canLand()) return false;
    const anchor=Anchorage.point;
    if (typeof Anchorage.survey(anchor,Boat.ship,Freight.cargoKg,voyagePosition(),Tide.level)==='string') return false;
    this.active=true; this.anchor=anchor; this.ship=Boat.ship;
    this.player={...this.site.landing}; this.stride=0; this.gaitAmount=0; this.bob=0;
    this.stepDistance=0; this.rightStep=false; this.stillness=0;
    this.face(this.site.firstLook,-.12);
    // A longer pull from the anchorage to the beach takes longer to row.
    const row=Math.hypot(Globe.dx(this.player.x-Cam.pos[0]-Waves.originX),this.player.z-Cam.pos[2]-Waves.originZ);
    this.crossing=this.motion.matches ? null :
      {x:Cam.pos[0]+Waves.originX,y:Cam.pos[1],z:Cam.pos[2]+Waves.originZ,t:0,seconds:clamp(row/45,1.2,2.8),row:true};
    for (const code of Object.keys(Keys)) if (Keys[code]) this.releasedOnBoat.add(code);
    closeDeckTools(); resetInput(); Cam.glanceUntil=0;
    document.documentElement.toggleAttribute('data-ashore',true);
    this.syncLanguage();
    this.controls.hidden=false;
    this.place.enter(this);
    StoryEvents.emit('camp',this.site.id);
    this.syncLanding(); Cam.update(0); this.offer();
    canvas.focus({preventScroll:true});
    Anchorage.save();
    return true;
  },
  returnToBoat() {
    if (!this.active) return false;
    for (const key of this.held) this.releasedOnBoat.add(key);
    this.place.leave(); resetInput(); Reach.leave();
    this.active=false; this.player=this.anchor=this.ship=this.crossing=this.standing=this.stance=null;
    for (const name of ['data-ashore','data-settled']) document.documentElement.removeAttribute(name);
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
    this.stir();
    this.yaw=angWrap(this.yaw-dx*.004);
    this.pitch=clamp(this.pitch-dy*.0035,-1.2,1.15);
  },
  get seated() { return !!this.stance; },
  // The roof that keeps the rain off the view (rain.vert.wgsl): the canvas of a camp in sight, or the room the captain is in.
  get shelter() {
    const camp=CampLife.sample();
    if (!camp) return this.active && this.place.shelter;
    const {uMin,uMax,vMin,vMax}=CampLife.roof;
    return {origin:[camp.firePoint[0],camp.firePoint[2]],axes:camp.roofAxes,heights:camp.roofHeights,bounds:[uMin,uMax,vMin,vMax]};
  },
  hearthOf(tower) { return TowerLives.find(({keeper})=>keeper.tower.sea===tower)?.fireside; },
  // This step's sample of the fire the captain is beside, if there is one.
  get fire() { return this.active && this.place.fireside?.sample() || null; },
  // Sit or lie down: a stance is where the body is, how high the eyes are and what they turn to.
  settle(stance) {
    if (!this.active) return;
    this.resetMovement();
    this.ease();
    this.bob=this.gaitAmount=0;
    this.standing??=this.player; this.stance=stance; this.stillness=0;
    this.player=this.site.world(stance.u,stance.v);
    this.face(stance.look,stance.pitch);
    Cam.update(0);
  },
  stand() {
    // The last standing spot is clear. Never start a walking step inside the seat.
    this.ease();
    this.player=this.standing;
    this.standing=this.stance=null;
  },
  // Let the eyes travel from where they are to the next stance instead of jumping there.
  ease() {
    if (this.motion.matches || this.crossing) return;
    this.crossing={x:Cam.pos[0]+Waves.originX,y:Cam.pos[1],z:Cam.pos[2]+Waves.originZ,yaw:this.yaw,pitch:this.pitch,t:0,seconds:.9};
  },
  // Offer what is in reach. While the captain sits still there is only the place itself to look at.
  offer() {
    if (this.crossing?.row) { Reach.show(null); return; }
    Reach.sync(this.site,this.site.local(this.player.x,this.player.z),this.place.things(),this.place.otherwise?.());
    const words=this.place.words?.() || '';
    if (this.note.hidden===!!words) this.note.hidden=!words;
    if (words) setReadout(this.note,words);
    const quiet=this.seated && this.stillness>6;
    if (quiet!==document.documentElement.hasAttribute('data-settled')) document.documentElement.toggleAttribute('data-settled',quiet);
  },
  stir() { this.stillness=0; },
  point(x,y) { this.stir(); Reach.hover(x,y); },
  // A click on the thing itself. One that only looked round, or fell on bare ground, does nothing.
  tap(x,y,touch) {
    Reach.hover(x,y); this.offer();
    if (Reach.pointed) Reach.order('act');
    if (touch) Reach.pointer=null;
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
    this.stir();
    if (e.repeat) return true;
    if (Reach.key(e.code)) e.preventDefault();
    if (e.code==='Escape') {
      e.preventDefault();
      if (this.seated) this.stand(); else this.returnToBoat();
    }
    return true;
  },
  releaseKey(code) {
    this.held.delete(code); this.releasedOnBoat.delete(code);
  },
  walk(dx,dz) {
    const next=this.place.step(this.site.local(this.player.x,this.player.z),this.site.local(this.player.x+dx,this.player.z+dz));
    if (next) this.player=this.site.world(next.u,next.v);
  },
  update(dt,viewDt) {
    if (this.anchor!==Anchorage.point || this.ship!==Boat.ship ||
        !Anchorage.contains(this.anchor,Weather.absX(),Weather.absZ())) {
      this.returnToBoat(); return;
    }
    if (this.crossing) {
      this.crossing.t+=viewDt;
      if (this.crossing.t>=this.crossing.seconds) this.crossing=null;
    }
    const down=(a,b)=>Number(this.held.has(a) || this.held.has(b));
    const forward=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')+this.stick.y;
    const right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')+this.stick.x;
    const length=Math.hypot(forward,right);
    let footfall=false, distance=0;
    if (length>.04) {
      if (this.seated) this.stand();
      const sn=Math.sin(this.yaw), cs=Math.cos(this.yaw), step=this.place.pace*viewDt/Math.max(1,length);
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
      this.stir();
      // The walk itself is the lesson. Its keys leave the screen after the first few steps.
      if (!this.hint.hidden && (this.walked=(this.walked || 0)+distance)>4) this.hint.hidden=true;
      // Walking up to something on the ground brings the eyes down to it.
      const low=forward>0 ? this.place.gaze?.(this.site.local(this.player.x,this.player.z),this.yaw) : undefined;
      if (low<this.pitch) this.pitch=lerp(low,this.pitch,Math.exp(-1.6*distance));
    }
    this.stillness+=viewDt;
    advanceShoreGait(this,this.crossing?0:distance,viewDt,this.motion.matches,this.place.pace);
    this.place.update(dt,viewDt);
    if(footfall) this.place.footfall(this.rightStep,Math.min(1,length,distance/(this.place.pace*viewDt)));
    this.offer();
  },
  camera(cam) {
    let x=Globe.dx(this.player.x-Waves.originX), z=this.player.z-Waves.originZ;
    let y=this.place.eye(this.site.local(this.player.x,this.player.z),this.stance?.rise,this.bob);
    let {yaw,pitch}=this;
    if (this.crossing) {
      const c=this.crossing, t=smooth(0,c.seconds,c.t);
      x+=Globe.dx(c.x-this.player.x)*(1-t); z+=(c.z-this.player.z)*(1-t); y=lerp(c.y,y,t);
      if (c.row) {
        const beach=this.site.local(x+Waves.originX,z+Waves.originZ);
        y=Math.max(y,this.site.ground(beach.u,beach.v)+.80);
      } else { yaw=c.yaw+angWrap(yaw-c.yaw)*t; pitch=lerp(c.pitch,pitch,t); }
    }
    const level=Math.cos(pitch);
    cam.pos=[x,y,z]; cam.dir=[Math.sin(yaw)*level,Math.sin(pitch),Math.cos(yaw)*level];
    cam.tgt=add3(cam.pos,cam.dir); cam.up=[0,1,0]; cam.fov=65*Math.PI/180;
  }
};

export { CampShore };
