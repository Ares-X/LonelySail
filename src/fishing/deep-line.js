import cues from '../i18n/angling.zh.js';
import { Globe } from '../world/geography.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { voyageRandom } from '../core/voyage-seed.js';
import { TAU, clamp, lerp, smooth } from '../core/math.js';
import { fishingBedAt } from './grounds-and-gear.js';
import { specimenVisualSeed } from './species.js';
import { DeepSoundings } from './deep-soundings.js';

/* ---------- Deep dropping: a heavy lead and a string of hooks straight down ---------- */
const DEEP_LINE=420, STRING_HOOKS=3;
// Slack the angler still feels the lead through.
const FELT_SLACK=3;
const DeepLine={
  spool:'held', out:0, slack:0, clearance:0, onBed:false, lean:0, hooks:0, baited:0, hooked:[], beat:0,
  vx:0, vz:0, last:null, bed:null,
  // The angler, the station at the rail and its sounds, handed over with each drop.
  angler:null, station:null, sound:null,
  // The line hangs from the top guide, well outboard of the gunwale.
  get tip() {
    const [x,y,z]=this.station.grip, reach=this.angler.rod.length*.9, a=this.station.bearing;
    return [x+Math.sin(a)*reach,y+.7,z+Math.cos(a)*reach];
  },
  get running() { return this.spool==='free'; },
  begin(angler,station,sound,hooks) {
    Object.assign(this,{angler,station,sound});
    this.spool='free'; this.out=0; this.slack=0; this.clearance=Infinity; this.onBed=false;
    this.lean=0; this.hooks=this.baited=hooks; this.hooked=[]; this.beat=0; this.last=null; this.vx=this.vz=0; this.sounded=false;
  },
  payOut() {
    if (!this.angler.deepWaiting || this.running || this.angler.held) return;
    this.spool='free'; this.sounded=false; this.angler.take=null; this.angler.interest*=.7;
    this.sound.play('stow',.4);
  },
  brake() {
    if (!this.angler.deepWaiting || !this.running) return;
    this.spool='held'; this.sound.stopSpool(); this.sound.play('lift');
  },
  // How the string lies decides how readily a fish finds it.
  get presentation() {
    const lie=this.onBed ? this.slack<FELT_SLACK ? .50 : .24 : lerp(.44,.30,smooth(2,14,this.clearance));
    // A struggling fish draws the rest of the shoal to the hooks still baited.
    return lie*(this.hooked.length ? 1.9 : 1);
  },
  // Hooked fish pull in short bouts. Depth and slack swallow most of it.
  get tug() {
    if (!this.hooked.length) return 0;
    let pull=0;
    for (const [i,{weight,phase}] of this.hooked.entries()) {
      const bout=smooth(.1,.8,Math.sin(this.beat*(.9+.17*i)+phase));
      pull+=bout*Math.max(0,Math.sin(this.beat*(9-i)+phase))*(.45+.55*smooth(.2,6,weight));
    }
    return Math.min(1.3,pull)*(1-.35*smooth(80,320,this.out))*(1-.7*smooth(0,FELT_SLACK*2,this.slack));
  },
  // Longer line and faster drift stream the lead out astern. A heavier one hangs straighter.
  follow(dt,tip) {
    const x=tip[0]+Waves.originX, z=tip[2]+Waves.originZ, last=this.last;
    if (last && dt>0) {
      const k=-Math.expm1(-dt/1.6);
      this.vx+=(clamp(Globe.dx(x-last.x)/dt,-12,12)-this.vx)*k;
      this.vz+=(clamp((z-last.z)/dt,-12,12)-this.vz)*k;
    }
    this.last={x,z};
  },
  update(dt) {
    const f=this.angler, tip=this.tip, grams=f.sinkerGrams;
    this.follow(dt,tip); this.beat+=dt;
    let dx=Globe.dx(f.target.x-Waves.originX-tip[0]), dz=f.target.z-Waves.originZ-tip[2];
    const surface=Waves.height(tip[0]+dx,tip[2]+dz);
    const bed=this.bed=fishingBedAt(f.target,surface), floor=surface-bed.depth;
    const fall=3.3*Math.sqrt(grams/500), before=this.out, wasOnBed=this.onBed;
    if (f.held) { f.take=null; f.interest=0; this.out-=dt*(this.slack>.5 ? 6 : 3.3*f.rod.reel/1.85); }
    const speed=Math.hypot(this.vx,this.vz);
    this.lean=Math.atan(5*speed*speed*this.out/grams);
    if (this.running) f.sinkerY=Math.max(floor,f.sinkerY-fall*dt);
    else {
      if (!this.onBed || this.slack<=.05) {
        // Off the bottom the lead swings back below the tip, trailing by its drag.
        const k=-Math.expm1(-dt/(1+this.out/45)), trail=speed>.01 ? this.out*Math.sin(this.lean)/speed : 0;
        dx+=(-this.vx*trail-dx)*k; dz+=(-this.vz*trail-dz)*k;
      }
      const off=Math.hypot(dx,dz);
      if (off>this.out) { dx*=this.out/off; dz*=this.out/off; }
      const lowest=tip[1]-Math.sqrt(Math.max(0,this.out**2-dx*dx-dz*dz));
      f.sinkerY=f.sinkerY<lowest ? lowest : Math.max(lowest,floor,f.sinkerY-fall*dt);
    }
    f.sinkerY=Math.max(f.sinkerY,floor);
    f.target={x:tip[0]+dx+Waves.originX,z:tip[2]+dz+Waves.originZ};
    this.clearance=f.sinkerY-floor; this.onBed=this.clearance<.06;
    const span=Math.hypot(dx,tip[1]-f.sinkerY,dz);
    // A free spool keeps running after the lead has stopped. The belly of line piles up.
    if (this.running) this.out=Math.min(DEEP_LINE,this.onBed ? Math.max(span,before)+2.4*dt : Math.max(span,before));
    this.slack=Math.max(0,this.out-span);
    f.bottomState=this.onBed ? 'holding' : this.running ? 'sinking' : 'hanging';
    f.windRate=f.held && dt>0 ? Math.max(0,before-this.out)/dt : 0;
    f.payoutRate=this.running && dt>0 ? Math.max(0,this.out-before)/dt : 0;
    if (dt>0) this.sound.spool(f.windRate,.35,f.payoutRate);
    // Ten-metre whippings knock through the top guide, with a heavier one every fifty.
    const mark=Math.floor(this.out/10);
    if (mark!==Math.floor(before/10) && mark>0) this.sound.play('line-mark',Math.max(mark,Math.floor(before/10))%5 ? .5 : 1);
    if (this.onBed && !wasOnBed) {
      this.sound.play('lead-seat');
      if (!this.sounded) { this.sounded=true; DeepSoundings.add(f.target,bed); }
    }
    if (this.running && this.out>=DEEP_LINE) this.brake();
    if (f.held && this.out<tip[1]-surface+2.2) { this.aboard(); return; }
    this.holdFish(dt);
    if (f.held && this.hooked.length && this.slack<=.3) { this.strike(); return; }
    if (!this.running && !f.held && this.hooks>0 && f.hookDepth>6) f.advanceFeed(dt);
    else if (!f.held) f.take=null;
    f.message=this.reading();
  },
  reading() {
    // The rod tip alone tells of the bottom coming up and of fish on the string.
    if (this.angler.held) return this.slack>.5 ? cues.deepGather : cues.deepWind;
    if (this.running) return cues.deepFalling;
    if (!this.onBed) return cues.deepHanging;
    return this.slack>=FELT_SLACK ? cues.deepSlack : {rock:cues.deepRock,sand:cues.deepSand,silt:cues.deepSilt}[this.bed.kind];
  },
  // The circle hook turns into the jaw by itself. Nothing tells the angler how long it will hold.
  hookUp(take) {
    this.hooks--;
    this.hooked.push({...take,phase:voyageRandom()*TAU,age:0,hold:15+voyageRandom()*26,bedKind:this.bed.kind,depth:this.angler.hookDepth});
    this.angler.take=null; this.angler.interest=0; this.angler.threshold=2.8+voyageRandom()*2.2;
  },
  holdFish(dt) {
    const loose=this.slack>FELT_SLACK ? 2.6 : 1;
    for (const fish of this.hooked) fish.age+=dt*(this.angler.held ? .3 : loose);
    this.hooked=this.hooked.filter(fish=>fish.age<fish.hold);
  },
  strike() {
    const f=this.angler, [main,...mates]=this.hooked.sort((a,b)=>b.weight-a.weight), feed=f.currentFeed;
    const specimen=fish=>({species:fish.species,length:fish.length,weight:fish.weight,visualSeed:specimenVisualSeed(fish),
      bite:{ground:feed.ground,hour:Weather.hour,...feed.conditions,bait:f.baitId,method:'bottom',rod:f.rodId,takeKind:fish.kind,
        depth:Math.round(fish.depth),bedKind:fish.bedKind,sinkerGrams:f.sinkerGrams,bottomState:this.onBed?'holding':'hanging',deep:true}});
    f.catchFish={...specimen(main),mates:mates.map(specimen)};
    f.take=main; this.hooked=[];
    f.setHook();
    delete f.catchFish.bite.strikeDelay;
    f.held=true;
  },
  aboard() {
    const {hooks}=this, f=this.angler;
    f.reset(); this.sound.stopSpool(); this.sound.play('lift');
    f.castError=hooks===this.baited ? cues.deepHome : hooks ? cues.deepRobbed : cues.deepBare;
  },
  // What the fish does on the way up, once it has been turned off the bottom.
  // Gas swells in a closed swim bladder; fish without one fight to the rail.
  ascent(fish,dt) {
    const f=this.angler, rise=clamp(f.fishDepth/Math.max(1,f.strikeDepth),0,1);
    if (f.rail) return;
    if (!fish.species.noBloat && rise<.42 && f.strikeDepth>60) {
      f.floated=Math.min(1,f.floated+dt*.5);
      f.stamina=Math.max(0,f.stamina-dt*.11);
      f.burst*=1-.9*f.floated;
      f.fishDepth=Math.max(.15,f.fishDepth-dt*2.1*f.floated*smooth(.1,2.5,f.fishDepth));
      return;
    }
    f.stamina=Math.max(f.stamina,(fish.species.noBloat ? .30+.55*rise : .34+.5*smooth(.4,1,rise))*smooth(4,14,f.fishDepth));
  }
};

export { DEEP_LINE, DeepLine, STRING_HOOKS };
