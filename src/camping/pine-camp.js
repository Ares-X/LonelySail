import { clamp, lerp, smooth } from '../core/math.js';
import { campBenchSeat, campCanvasHeight } from '../world/camp-canopy-layout.js';
import { CampAudio } from '../audio/camp-ambience.js';
import { CampLife } from '../voyage/aboard.js';
import { campText } from './text.js';
import { PineCampSite } from './site.js';
import { campPostStepBlocker, slideCampStep, SHORE_WALK_SPEED } from './controls.js';

// The canvas camp on Windswept Pine Island, as a place to walk ashore (shore.js).
export const PineCamp={
  site:PineCampSite, name:'pine', get title() { return campText('campTitle'); }, get area() { return campText('campArea'); }, reach:25, pace:SHORE_WALK_SPEED,
  seat:{u:campBenchSeat.u,v:campBenchSeat.v,look:PineCampSite.fire,pitch:-.27},
  rest:{ask:'rest',confirm:'restConfirm'},
  nightSight:0, lantern:null, // CampLife carries it: the clearing's own ground shader reads it there.
  enter() {
    this.canvasHeight=campCanvasHeight(CampLife.roof,(u,v)=>this.site.ground(u,v));
    CampLife.enter(this.site);
  },
  leave() { CampLife.leave(); CampAudio.leave(); },
  update(dt) { CampLife.update(dt); },
  syncControls() { CampLife.syncControls(); },
  canRest() { return CampLife.inReach() && CampLife.sample().fire.state!=='out'; },
  canSit(from) {
    return Math.hypot(from.u-campBenchSeat.u,from.v-campBenchSeat.v)<=2.4 && !campPostStepBlocker(CampLife.roof,from,campBenchSeat);
  },
  step(from,p) {
    p.u=clamp(p.u,-10,10); p.v=clamp(p.v,-9,8);
    const r=Math.hypot(p.u,p.v);
    if (r<.91) {
      // Keep the last approach direction even if a full stride hits the centre.
      const previous=r>.001 ? p : from;
      const angle=Math.atan2(previous.u,previous.v);
      p.u=.91*Math.sin(angle); p.v=.91*Math.cos(angle);
    }
    const next=slideCampStep(CampLife.roof,from,p);
    return next && this.site.ground(next.u,next.v)>=.65 ? next : null;
  },
  footfall(right,pace) {
    const {wetness,sand}=CampLife.sample().listener;
    CampAudio.step(right,pace,wetness,sand);
  },
  eye(uv,seated,bob) {
    const y=this.site.ground(uv.u,uv.v)+(seated?1.03:1.59)+bob, roof=CampLife.roof;
    if (uv.u<=roof.uMin-.4 || uv.u>=roof.uMax+.4 || uv.v<=roof.vMin-.4 || uv.v>=roof.vMax+.4) return y;
    // Duck under the low rear edge, including the sag in the middle of the canvas.
    const u=clamp((uv.u-roof.uMin)/(roof.uMax-roof.uMin),0,1);
    const v=clamp((uv.v-roof.vMin)/(roof.vMax-roof.vMin),0,1);
    const high=this.canvasHeight(u,v)-.21;
    const edge=Math.min(uv.u-roof.uMin,roof.uMax-uv.u,uv.v-roof.vMin,roof.vMax-uv.v);
    return lerp(y,Math.min(y,high),smooth(-.4,-.14,edge));
  },
  // The fire sinks to coals and the lantern goes out while the sky turns.
  night() {
    const {elapsed,lantern}=CampLife.sample(), lamp=lantern[3];
    return {pitch:.76,frame(t,seconds) {
      const s=CampLife.sample(), fire=s.fire, fade=1-smooth(0,.42,t);
      s.elapsed=elapsed+seconds;
      s.lantern[3]=lamp*(1-smooth(0,.31,t));
      CampLife.illumination.update(s.elapsed,s.weather.windX,s.weather.windZ,{
        flame:fire.flame*fade, embers:lerp(.4,fire.embers,fade), smoke:lerp(.12,fire.smoke,fade)
      });
    }};
  }
};
