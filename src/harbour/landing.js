import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { Cam } from '../voyage/camera.js';
import { PassagePilot } from '../navigation/pilotage.js';
import { Anchorage } from '../voyage/anchorage.js';
import { underway } from '../voyage/state.js';
import { resetInput } from '../input/helm.js';
import { byId, closeDeckTools, setReadout, toast } from '../ui/dom.js';
import { Globe } from '../world/geography.js';
import { harbourWorks } from '../world/landmarks.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';
import { Sky } from '../world/sky.js';
import { M4, add3, lerp, mix3, norm3, smooth, radiansPerDegree } from '../core/math.js';
import { vessel } from '../render/scene-resources.js';
import { canvas } from '../render/context.js';
import { LandingPass } from '../render/passes/landing.js';
import { Ledger } from '../storage/ledger.js';
import { Snd } from '../audio/soundscape.js';
import { DeckFoley } from '../audio/deck-detail.js';
import { harbourAt } from './port.js';
import { PortOffice } from './port-office.js';
import { PierScene } from './pier-scene.js';
import { PierFigure } from './pier-figure.js';

// Going ashore at a harbour (docs/story-design.md, “港镇与上岸”). Once the boat is tied up the player may step ashore:
// half a second from the deck to the harbour's one landing camera, which faces the town with the boat behind. Ashore the
// same 3D world goes on drawing and is shown in whole art pixels snapped to the palette (src/render/passes/landing.js),
// with what can be used marked on a pixel layer above it (pier-scene.js). The first landing at a port soaks in like ink;
// later ones dissolve the frame into pixels. Going back plays the dissolve backwards. Only 起航港 has a landing yet: on its
// stores lighter, looking forward under the awning.
const landings={
  home:{
    at:[.3,-7.6], yaw:10, pitch:-.06, fov:58,
    // Lighter-local metres above the deck (src/world/landmarks.js, buildHarbourWorks) of what the scene shows.
    person:[-1.25,-4.2],
    looks:[
      {id:'crates',name:'货箱',box:[[-.03,0,-4.31],[1.39,.9,-3.29]],
        text:()=>'货箱码在篷下，侧面用炭笔写着收货的铺子：一只写着饭馆，一只写着船匠肖。字被潮气洇开了。'},
      {id:'fenders',name:'护舷',box:[[1.6,0,-5.05],[1.86,2.3,-4.75]],
        text:()=>'立柱上挂着一串旧护舷，绳子磨得发亮，贴船的那一面压出了一道道印子。'+(Weather.cur.rain>.15 ? '雨水顺着绳股往下滴。' : '')},
      {id:'pennant',name:'桅顶小旗',box:[[-1.8,3.9,4.6],[.15,5.25,4.9]],
        text:()=>Weather.cur.wind>7 ? '桅顶的三角旗被风扯得笔直，噼啪作响。' :
          Weather.cur.wind>2.5 ? '桅顶的三角旗一阵一阵地扬起来，又落下去。' : '桅顶的三角旗垂着，偶尔动一下。'}
    ],
    office:[[-1.85,0,.4],[-.1,2.6,2.25]],
    talk:[
      '篷下站着个老妇人，手里捧着一只玻璃浮球，正用衣角慢慢地擦。',
      '她看见你，停了手，上下打量了一会儿。',
      '浮球上有几道刻痕。她的拇指一直按在那里，没有挪开。',
      '过了一阵，她朝收货台那边偏了偏头，又低下头去擦那只浮球。'
    ]
  }
};
const STEP=.5, INK=1.5, DISSOLVE=1.3, PAN=3.5*radiansPerDegree;

export const HarbourLanding={
  tiedShip:null, phase:'aboard', since:0, port:null, mode:null, from:null, muffle:0, talking:-1,
  init() {
    this.card=byId('harbour-berth'); this.tie=byId('berth-tie'); this.go=byId('berth-land');
    this.tie.onclick=()=>this.toggleTie();
    this.go.onclick=()=>this.land();
    byId('pier-caption-next').onclick=()=>this.advance();
    PierScene.init(spot=>this.act(spot));
    PierFigure.init(landings.home.person);
    addEventListener('keydown',event=>this.key(event),true);
    this.compare();
  },
  get berth() { const port=harbourAt(); return port && landings[port.id] ? port : null; },
  // The boat lies tied up: by the player, or at the berth where the voyage has not yet begun.
  get held() { return Boat.ship!==null && !!this.berth && (!underway || this.tiedShip===Boat.ship); },
  canTie() {
    return underway && !!this.berth && this.tiedShip!==Boat.ship && !Anchorage.point && !PassagePilot.target &&
      Activity.fishing==='off' && !Activity.temple && Boat.ground<=0 && Boat.area<=.12 && Math.hypot(Boat.u,Boat.v)<=.72;
  },
  canLand() {
    return this.phase==='aboard' && this.held && Activity.survival==='aboard' && Activity.fishing==='off' &&
      !Activity.naturalist && !document.querySelector('dialog[open]');
  },
  toggleTie() {
    if (this.tiedShip===Boat.ship) { this.tiedShip=null; this.rope(); this.sync(); return; }
    if (!this.canTie()) return;
    PassagePilot.stop(); resetInput();
    this.tiedShip=Boat.ship; this.rope(); this.sync();
  },
  // Every frame from the frame loop: the HUD card.
  sync() {
    const port=this.berth, tied=this.tiedShip===Boat.ship && !!port, show=this.phase==='aboard' && underway && !!port &&
      (tied || this.canTie() || Math.hypot(Boat.u,Boat.v)<2.2);
    if (this.card.hidden===show) this.card.hidden=!show;
    if (!show) return;
    setReadout(byId('harbour-berth-note'),tied ? '缆已系好。' : this.canTie() ? '船已停稳，可以系缆。' : '收帆减速，靠稳后系缆。');
    setReadout(this.tie,tied ? '解缆' : '系缆');
    this.tie.disabled=!tied && !this.canTie();
    this.go.hidden=!tied;
  },
  land() {
    if (!this.canLand()) return false;
    this.port=this.berth; this.spot=landings[this.port.id];
    const known=Ledger.loaded && Ledger.state.navigation.landed.includes(this.port.id);
    this.mode=known ? 'dissolve' : 'ink';
    if (Ledger.loaded && !known) {
      const id=this.port.id;
      Ledger.change(account=>{ if (!account.navigation.landed.includes(id)) account.navigation.landed.push(id); })
        .catch(error=>toast('上岸记录未写入 · '+error.message,'warn'));
    }
    closeDeckTools(); resetInput(); Cam.glanceUntil=0;
    this.from=this.deckEye(); this.begin('step');
    document.documentElement.toggleAttribute('data-pier',true);
    this.card.hidden=true;
    this.footsteps();
    return true;
  },
  returnAboard() {
    if (this.phase!=='ashore') return false;
    PierScene.quiet(); this.talking=-1;
    this.begin('leave');
    return true;
  },
  begin(phase) { this.phase=phase; this.since=performance.now(); },
  // Presentation runs on the page clock, so a slow simulation step never stretches the step or the dissolve. Before the
  // frame is drawn: how the landing pass shows it.
  frame(now) {
    const ashore=this.phase==='reveal' || this.phase==='ashore' || this.phase==='leave';
    this.muffle+=((ashore ? 1 : 0)-this.muffle)*.08;
    if (this.phase==='aboard') { this.sync(); return; }
    const t=(now-this.since)*.001;
    if (this.phase==='step' && t>=STEP) { this.begin('reveal'); PierScene.layout(); PierScene.canvas.hidden=false; return; }
    if (this.phase==='reveal' && t>=(this.mode==='ink' ? INK : DISSOLVE)) { this.begin('ashore'); return; }
    if (this.phase==='leave' && t>=DISSOLVE) {
      PierScene.canvas.hidden=true;
      Object.assign(LandingPass,{block:1,quantize:0,soak:9,hideRain:false}); LandingPass.release();
      this.from=this.deckEye(); this.begin('stepBack'); this.footsteps();
      return;
    }
    if (this.phase==='stepBack' && t>=STEP) {
      this.phase='aboard'; this.port=this.spot=null;
      document.documentElement.removeAttribute('data-pier');
      Cam.first=true; canvas.focus({preventScroll:true});
      return;
    }
    if (!ashore) return;
    // The art pixel, the palette between its night and day steps, and less dither in fog, where a flat grey would
    // otherwise break into noise between two steps.
    const block=PierScene.block, W=Weather.cur;
    let e=1, soak=9;
    if (this.phase==='reveal' && this.mode==='ink') soak=smooth(0,INK,t)*1.12;
    else if (this.phase==='reveal') e=smooth(0,.75,t);
    else if (this.phase==='leave') e=1-smooth(.45,DISSOLVE,t);
    Object.assign(LandingPass,{block:lerp(1,block,e), quantize:e, soak, day:1-Sky.night,
      spread:.16*(1-.8*smooth(.08,.7,W.fogA)), hideRain:PierScene.pixelRain && e>.5});
  },
  // After the frame is drawn with this frame's camera: the pixel layer, placed with the same view.
  overlay(now) {
    if (this.phase!=='reveal' && this.phase!=='ashore' && this.phase!=='leave') return;
    const vp=Cam.vp, w=canvas.width, h=canvas.height, t=(now-this.since)*.001;
    PierScene.place(p=>{
      const cw=vp[3]*p[0]+vp[7]*p[1]+vp[11]*p[2]+vp[15];
      if (cw<=.01) return null;
      const x=(vp[0]*p[0]+vp[4]*p[1]+vp[8]*p[2]+vp[12])/cw, y=(vp[1]*p[0]+vp[5]*p[1]+vp[9]*p[2]+vp[13])/cw;
      return [(x*.5+.5)*w,(.5-y*.5)*h];
    },this.scenePoints());
    PierScene.draw(now,this.phase==='ashore' ? 1 : this.phase==='leave' ? 1-smooth(0,.6,t) :
      this.mode==='ink' ? smooth(.7*INK,INK,t) : smooth(.55,DISSOLVE,t));
  },
  // The landing camera's pose this frame: the lighter floats, so the deck rides the swell under you.
  pose() {
    const {port,spot}=this, work=harbourWorks[port.id];
    const cx=Globe.dx(port.x-Waves.originX)+work.x, cz=port.z-Waves.originZ+work.z, deck=Waves.height(cx,cz)+work.deck;
    const yaw=spot.yaw*radiansPerDegree, level=Math.cos(spot.pitch);
    return {pos:[cx+spot.at[0],deck+1.62,cz+spot.at[1]], dir:[Math.sin(yaw)*level,Math.sin(spot.pitch),Math.cos(yaw)*level],
      fov:spot.fov*radiansPerDegree, local:(x,y,z)=>[cx+x,deck+y,cz+z]};
  },
  deckEye() {
    const pos=M4.xform(Boat.model,vessel.attach.eye.at), toward=this.pose().pos;
    return {pos, dir:norm3([toward[0]-pos[0],0,toward[2]-pos[2]])};
  },
  camera(cam,aspect) {
    const pose=this.pose(), t=(performance.now()-this.since)*.001;
    let {pos,dir}=pose;
    if (this.phase!=='step' && this.phase!=='stepBack') {
      // The pointer turns your head a little.
      const yaw=Math.atan2(dir[0],dir[2])-PierScene.pan*PAN, level=Math.hypot(dir[0],dir[2]);
      dir=[Math.sin(yaw)*level,dir[1],Math.cos(yaw)*level];
    } else {
      if (this.phase==='stepBack') this.from=this.deckEye();
      const e=smooth(0,STEP,t), k=this.phase==='step' ? e : 1-e;
      // Two strides: the eye dips at each footfall.
      pos=mix3(this.from.pos,pos,k); pos[1]-=.06*Math.abs(Math.sin(k*Math.PI*2));
      dir=norm3(mix3(this.from.dir,dir,k));
    }
    cam.pos=pos; cam.dir=dir; cam.tgt=add3(pos,dir); cam.up=[0,1,0]; cam.fov=pose.fov; cam.near=.1;
    cam.updateMatrices(aspect);
  },
  scenePoints() {
    const {spot}=this, P=this.pose().local, corners=([[x0,y0,z0],[x1,y1,z1]])=>
      [[x0,y0,z0],[x1,y0,z0],[x0,y1,z0],[x1,y1,z0],[x0,y0,z1],[x1,y0,z1],[x0,y1,z1],[x1,y1,z1]].map(p=>P(...p));
    return {
      person:{foot:P(spot.person[0],0,spot.person[1]), crown:P(spot.person[0],1.58,spot.person[1]),
        corners:corners([[spot.person[0]-.3,0,spot.person[1]-.25],[spot.person[0]+.3,1.62,spot.person[1]+.25]])},
      looks:spot.looks.map(look=>({id:look.id,name:look.name,text:look.text,corners:corners(look.box)})),
      office:corners(spot.office)
    };
  },
  act(spot) {
    if (this.phase!=='ashore') return;
    if (spot.kind==='look') PierScene.say(spot.text());
    else if (spot.kind==='talk') { this.talking=0; PierScene.say(this.spot.talk[0],true); }
    else if (spot.id==='office') PortOffice.open();
    else if (spot.id==='aboard') this.returnAboard();
  },
  advance() {
    if (this.talking>=0 && ++this.talking<this.spot.talk.length) { PierScene.say(this.spot.talk[this.talking],true); return; }
    this.talking=-1; PierScene.quiet();
  },
  key(event) {
    if (this.phase!=='ashore' || document.querySelector('dialog[open]') || event.ctrlKey || event.metaKey || event.altKey) return;
    if (PierScene.caption && (event.key==='Enter' || event.key===' ' || event.key==='Escape')) {
      if (event.key==='Escape') { this.talking=-1; PierScene.quiet(); } else this.advance();
    } else if (event.key==='Escape') this.returnAboard();
    else return;
    event.preventDefault(); event.stopImmediatePropagation();
  },
  // The slice's A/B switches, shown with ?pierab: the person as a pixel sprite or a 3D figure in the quantized frame,
  // bright light kept whole or quantized, and rain from the 3D frame or drawn in pixels.
  compare() {
    if (!new URLSearchParams(location.search).has('pierab')) return;
    byId('pier-ab').hidden=false;
    const person=byId('pier-ab-person'), light=byId('pier-ab-light'), rain=byId('pier-ab-rain');
    const label=()=>{
      setReadout(person,'行人：'+(PierScene.sprite ? 'B 像素精灵' : 'A 3D 模型'));
      setReadout(light,'灯光：'+(LandingPass.light ? '全分辨率叠加' : '一起量化'));
      setReadout(rain,'雨：'+(PierScene.pixelRain ? '像素雨' : '3D 雨量化'));
    };
    person.onclick=()=>{ PierScene.sprite=!PierScene.sprite; label(); };
    light.onclick=()=>{ LandingPass.light=LandingPass.light ? 0 : 1; label(); };
    rain.onclick=()=>{ PierScene.pixelRain=!PierScene.pixelRain; label(); };
    label();
  },
  rope() {
    if (Snd.ready && Snd.ctx.state==='running') DeckFoley.cue(Snd,'release',Snd.ctx.currentTime,1,.5,-.2);
  },
  // Two footfalls: off the deck, onto the planks. Wet soles when it rains.
  footsteps() {
    if (!Snd.ready || Snd.ctx.state!=='running' || document.hidden) return;
    const kind=Weather.cur.rain>.2 ? 'wetStep' : 'dryStep', start=Snd.ctx.currentTime;
    [.12,.38].forEach((delay,i)=>{
      if (DeckFoley.cue(Snd,kind,start+delay,.94+.08*i,.42,i ? .12 : -.12)) return;
      const out=Snd.fxPan(i ? .12 : -.12,.05);
      Snd.tone(start+delay,.12,170,105,.09,out,'triangle',.012);
      Snd.burst(Snd.pink,start+delay,.15,kind==='wetStep' ? 1220 : 790,.92,.18,'bandpass',out,.007,600,.5)
        .s.addEventListener('ended',()=>out.disconnect(),{once:true});
    });
  }
};
