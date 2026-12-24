import { angWrap, clamp, lerp, smooth } from '../core/math.js';
import { campBed, campBenchSeat, campCanvasHeight } from '../world/camp-canopy-layout.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { Anchorage, CampLife, CampShore } from '../voyage/aboard.js';
import { CampfireSimulation } from './campfire.js';
import { S } from '../voyage/state.js';
import { campText } from './text.js';
import { PineCampSite } from './site.js';
import { Weather } from '../world/weather.js';
import { slideCampStep, SHORE_WALK_SPEED } from './controls.js';

// The ring of stones and a step's clearance round it.
const HEARTH=1.32;
const seat={id:'bench',u:campBenchSeat.u,v:campBenchSeat.v,rise:1.03,look:PineCampSite.fire,pitch:-.25};
// Down on one knee beside the grate, close enough to see the skin turn. The sea is still over the far stones.
const kneel={id:'grate',u:-.62,v:1.22,rise:.97,look:PineCampSite.fire,pitch:-.42};
// Lying down, with the head under the low side of the canvas: the fire is off the right foot, the sea beyond it.
const bed={id:'bed',u:campBed.u,v:campBed.v+.62,rise:.52,look:PineCampSite.world(-1.05,0),pitch:.06};

// The canvas camp on Windswept Pine Island, as a place to walk ashore (shore.js).
export const PineCamp={
  site:PineCampSite, name:'pine', get title() { return campText('campTitle'); }, get area() { return campText('campArea'); }, reach:25, pace:SHORE_WALK_SPEED,
  seat, rest:'rest',
  nightSight:0, lantern:null, // CampLife carries it: the clearing's own ground shader reads it there.
  enter() {
    this.canvasHeight=campCanvasHeight(CampLife.roof,(u,v)=>this.site.ground(u,v));
    CampLife.enter(this.site);
  },
  leave() { CampLife.leave(); CampAudio.leave(); },
  update(dt) { CampLife.update(dt); },
  // The fish decides where the cook is: down by the grate while it is on, back where he sat afterwards.
  attend(cooking) {
    if (cooking) { this.sat=CampShore.stance; CampShore.settle(kneel); }
    else if (CampShore.stance===kneel) { if (this.sat) CampShore.settle(this.sat); else CampShore.stand(); }
  },
  things() {
    const {stance}=CampShore, things=CampLife.things();
    // From the blankets there is nothing to reach for. The order there is sleep itself (otherwise).
    if (stance?.id==='bed') return [];
    things.push({id:'bed',u:campBed.u,v:campBed.v,h:.12,r:.55,reach:2.7,act:[campText('lieDown'),()=>CampShore.settle(bed)]});
    if (!stance) things.push({id:'bench',u:seat.u,v:seat.v,h:.4,r:.5,reach:2.1,act:[campText('sit'),()=>{ CampLife.wood.stack(); CampShore.settle(seat); }]});
    return things;
  },
  canRest() { return CampShore.stance?.id==='bed'; },
  // Nobody turns in again just after waking.
  otherwise() {
    if (!this.canRest()) return null;
    const up=[campText('getUp'),()=>CampShore.stand()], morning=Weather.hour>5 && Weather.hour<10;
    return morning ? {act:up} : {act:[campText('sleep'),()=>Anchorage.rest()],also:up};
  },
  gaze(from,yaw) {
    const range=Math.hypot(from.u,from.v);
    if (range>4.2 || range<.2) return undefined;
    const fire=this.site.fire, {player}=CampShore;
    if (Math.abs(angWrap(Math.atan2(fire.x-player.x,fire.z-player.z)-yaw))>.55) return undefined;
    return -.8*Math.atan(1.2/range);
  },
  step(from,p) {
    const {uMin,uMax,vMin,vMax}=this.site.walk;
    p.u=clamp(p.u,uMin,uMax); p.v=clamp(p.v,vMin,vMax);
    const r=Math.hypot(p.u,p.v);
    if (r<HEARTH) {
      // Keep the last approach direction even if a full stride hits the centre.
      const previous=r>.001 ? p : from;
      const angle=Math.atan2(previous.u,previous.v);
      p.u=HEARTH*Math.sin(angle); p.v=HEARTH*Math.cos(angle);
    }
    const next=slideCampStep(CampLife.roof,from,p);
    return next && !this.site.pines.some(t=>Math.hypot(next.u-t.u,next.v-t.v)<.42) && this.site.ground(next.u,next.v)>=.65 ? next : null;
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
};
