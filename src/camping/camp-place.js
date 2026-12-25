import { angWrap, clamp, lerp, smooth } from '../core/math.js';
import { campBed, campBenchSeat, campCanopyPosts, campCanvasHeight } from '../world/camp-canopy-layout.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { prepareLandingSurvey } from '../world/coastlines.js';
import { Anchorage, CampCooking, CampLife, CampShore } from '../voyage/aboard.js';
import { CampfireSimulation } from './campfire.js';
import { S } from '../voyage/state.js';
import { campText } from './text.js';
import { Tide } from '../world/tide.js';
import { Weather } from '../world/weather.js';
import { campAnchorage } from '../navigation/camp-anchorages.js';
import { slideCampStep, SHORE_WALK_SPEED } from './controls.js';

// The ring of stones and a step's clearance round it.
const HEARTH=1.32;
// How far ahead the rolled canvas is laid out, and the middle of the ground it takes, from its fire.
const AHEAD=3.1, PLOT={u:-1.2,v:1.9};

// A beach to walk ashore on with the canvas over one shoulder (shore.js). Every beach is the same camp on other ground.
export const campPlace=beach=>({
  beach, name:beach.name, mark:campAnchorage(beach.name), get title() { return campText('camp-'+beach.name); }, get area() { return campText('campArea',{place:this.title}); },
  get site() { return CampLife.beach===beach ? CampLife.site : beach; },
  reach:25, holds:true, pace:SHORE_WALK_SPEED, rest:'rest',
  nightSight:0, lantern:null, // CampLife carries it: the ground shader reads it there.
  // Where the body is in each stance, what it turns to and how high the eyes are.
  get seat() { return {id:'bench',u:campBenchSeat.u,v:campBenchSeat.v,rise:1.03,look:this.site.fire,pitch:-.25}; },
  // Down on one knee beside the grate, close enough to see the skin turn. The sea is still over the far stones.
  get kneel() { return {id:'grate',u:-.62,v:1.22,rise:.97,look:this.site.fire,pitch:-.42}; },
  // Lying down, with the head under the low side of the canvas: the fire is off the right foot, the sea beyond it.
  get bed() { return {id:'bed',u:campBed.u,v:campBed.v+.62,rise:.52,look:this.site.world(-1.05,0),pitch:.06}; },
  // The finest ground takes a few seconds to survey. Have it ready before the boat reaches the beach.
  approach(distance) { if (distance<700 && beach.island.bedrock) prepareLandingSurvey(beach.island); },
  get fireside() { return CampLife; },
  enter() { CampLife.enter(beach); this.measure(); },
  leave() { CampLife.leave(); CampAudio.leave(); },
  update(dt) { CampLife.update(dt); },
  measure() { this.canvasHeight=campCanvasHeight(CampLife.roof,(u,v)=>this.site.ground(u,v)); },
  // The fish decides where the cook is: down by the grate while it is on, back where he sat afterwards.
  attend(cooking) {
    if (cooking) { this.sat=CampShore.stance; CampShore.settle(this.kneel); }
    else if (CampShore.stance?.id==='grate') { if (this.sat) CampShore.settle(this.sat); else CampShore.stand(); }
  },

  // The ground under the captain's eyes, before the canvas is up. Near old stones it is their fire that is meant.
  get plot() {
    const {player,yaw}=CampShore, p=beach.local(player.x+AHEAD*Math.sin(yaw),player.z+AHEAD*Math.cos(yaw));
    const {uMin,uMax,vMin,vMax}=beach.walk, old=CampLife.hearth;
    const u=clamp(p.u-PLOT.u,uMin,uMax), v=clamp(p.v-PLOT.v,vMin,vMax);
    const at=old && Math.hypot(u-old.u,v-old.v)<1.5 ? old : {u,v};
    return {u:at.u,v:at.v,refusal:beach.refuses(at.u,at.v)};
  },
  pitch() {
    if (!CampLife.pitch(this.plot)) return;
    this.measure();
    Anchorage.save();
  },
  strike() {
    if (CampCooking.round) return;
    CampLife.strike();
    this.measure();
    Anchorage.save();
  },
  things() {
    const {stance}=CampShore, things=CampLife.things();
    // From the blankets there is nothing to reach for. The order there is sleep itself (otherwise).
    if (stance?.id==='bed') return [];
    if (!CampLife.up) return things;
    things.push({id:'bed',u:campBed.u,v:campBed.v,h:.12,r:.55,reach:2.7,act:[campText('lieDown'),()=>CampShore.settle(this.bed)]});
    if (stance) return things;
    const {u,v}=campBenchSeat, post=campCanopyPosts(CampLife.roof).find(({front,side})=>front && side>0);
    things.push({id:'bench',u,v,h:.4,r:.5,reach:2.1,act:[campText('sit'),()=>{ CampLife.wood.stack(); CampShore.settle(this.seat); }]});
    if (!CampCooking.round) things.push({id:'canvas',u:post.u,v:post.v,h:1.5,r:.22,reach:1.7,act:[campText('strikeCamp'),()=>this.strike()]});
    return things;
  },
  canRest() { return CampShore.stance?.id==='bed'; },
  // Nobody turns in again just after waking.
  otherwise() {
    if (!CampLife.up) {
      const {refusal}=this.plot;
      return {act:refusal ? [campText(refusal)] : [campText('pitchCamp'),()=>this.pitch()]};
    }
    if (!this.canRest()) return null;
    const up=[campText('getUp'),()=>CampShore.stand()], morning=Weather.hour>5 && Weather.hour<10;
    return morning ? {act:up} : {act:[campText('sleep'),()=>Anchorage.rest()],also:up};
  },
  gaze(from,yaw) {
    const range=Math.hypot(from.u,from.v);
    if (!CampLife.up || range>4.2 || range<.2) return undefined;
    const {fire}=this.site, {player}=CampShore;
    if (Math.abs(angWrap(Math.atan2(fire.x-player.x,fire.z-player.z)-yaw))>.55) return undefined;
    return -.8*Math.atan(1.2/range);
  },
  step(from,p) {
    const {site}=this, {uMin,uMax,vMin,vMax}=beach.walk;
    // The water's edge moves with the tide. Uphill is always open, so nobody is caught by the flood.
    const edge=Math.min(Math.max(.55,Tide.level+.15),site.ground(from.u,from.v));
    p.u=clamp(p.u,uMin-site.u,uMax-site.u); p.v=clamp(p.v,vMin-site.v,vMax-site.v);
    const r=Math.hypot(p.u,p.v);
    if (CampLife.hearth && r<HEARTH) {
      // Keep the last approach direction even if a full stride hits the centre.
      const previous=r>.001 ? p : from;
      const angle=Math.atan2(previous.u,previous.v);
      p.u=HEARTH*Math.sin(angle); p.v=HEARTH*Math.cos(angle);
    }
    const next=CampLife.up ? slideCampStep(CampLife.roof,from,p) : p;
    return next && !site.trees.some(t=>Math.hypot(next.u-t.u,next.v-t.v)<.42) && site.ground(next.u,next.v)>=edge ? next : null;
  },
  footfall(right,pace) {
    const {wetness,sand}=CampLife.sample().listener;
    CampAudio.step(right,pace,wetness,sand);
  },
  eye(uv,rise,bob) {
    const y=this.site.ground(uv.u,uv.v)+(rise ?? 1.59)+bob, roof=CampLife.roof;
    if (uv.u<=roof.uMin-.4 || uv.u>=roof.uMax+.4 || uv.v<=roof.vMin-.4 || uv.v>=roof.vMax+.4) return y;
    // Duck under the low rear edge, including the sag in the middle of the canvas.
    const u=clamp((uv.u-roof.uMin)/(roof.uMax-roof.uMin),0,1);
    const v=clamp((uv.v-roof.vMin)/(roof.vMax-roof.vMin),0,1);
    const high=this.canvasHeight(u,v)-.21;
    const edge=Math.min(uv.u-roof.uMin,roof.uMax-uv.u,uv.v-roof.vMin,roof.vMax-uv.v);
    return lerp(y,Math.min(y,high),smooth(-.4,-.14,edge));
  },
  // The fire burns down through the night at its own pace, hurried like the sky, and the lantern is put out.
  night(hours) {
    const {elapsed,lantern}=CampLife.sample(), lamp=lantern[3];
    const asleep=CampfireSimulation.restore(CampLife.fire.checkpoint(),S.simT);
    let slept=0;
    return {pitch:.19,frame(t,seconds) {
      const s=CampLife.sample(), passed=hours*60*smooth(.08,.91,t);
      asleep.rest(Math.max(0,passed-slept),S.simT); slept=Math.max(slept,passed);
      s.elapsed=elapsed+seconds;
      s.lantern[3]=lamp*(1-smooth(0,.31,t));
      s.fire=asleep.snapshot(S.simT);
      CampLife.illumination.update(s.elapsed,s.weather.windX,s.weather.windZ,s.fire);
    }};
  }
});
