import { Cam } from '../voyage/camera.js';
import { Activity } from '../voyage/activity.js';
import { TAU, lerp, mix3, mulberry32, norm3, smooth } from '../core/math.js';
import { seasonLength } from './climate.js';
import { Sky } from './sky.js';
import { Weather } from './weather.js';
import { S, underway } from '../voyage/state.js';
import { voyageRate } from '../voyage/aboard.js';

/* ---------- meteors ---------- */
// One weather year is 48 days. Sporadic meteors come all year, more in the
// local late summer and autumn and more toward dawn. One shower a year peaks on
// day 16.5: some 25-30 a clear night at the peak (one every 20-odd seconds of
// play, mostly faint), half that a night either side. Each slot's meteor is
// fixed by the clock; how many of them a sailor sees depends on how clear and
// dark the night is.
const DAY=1440, YEAR_DAYS=seasonLength/DAY, SHOWER_PEAK=16.5, SHOWER_SPREAD=1.2;
const SPORADIC=.02, SHOWER=.38, DAWN_MAX=1.4, TRAIN=1.8;
const NightMeteors = {
  seed:79019, interval:8, window:-1, time:-Infinity, next:null, active:null,
  head:new Float32Array(4), tail:new Float32Array(4),
  // Meteors per slot from the shower, by time on the weather clock.
  shower(time) {
    const off=((time/DAY-SHOWER_PEAK)%YEAR_DAYS+1.5*YEAR_DAYS)%YEAR_DAYS-YEAR_DAYS/2;
    return SHOWER*Math.exp(-((off/SHOWER_SPREAD)**2));
  },
  // Sporadic meteors per slot: about 40% more in the local late summer and autumn.
  sporadic(time,latitude) {
    return SPORADIC*(1+.4*Math.sign(latitude)*Math.cos(TAU*(time/DAY-19)/YEAR_DAYS));
  },
  encounter(slot,latitude=Sky.lightSample.latitude) {
    const random=mulberry32(this.seed^Math.imul(slot,1013904223));
    const when=slot*this.interval+lerp(1,7,random());
    const shower=this.shower(when), sporadic=this.sporadic(when,latitude)*DAWN_MAX;
    const roll=random();
    if(roll>=shower+sporadic) return null;
    const showerTrack=roll<shower;
    // How clear and dark the night must be for this one to be seen.
    const odds=showerTrack ? roll/shower : (roll-shower)/sporadic;
    const fireball=random()<.095;
    // Few bright ones, many faint. A fireball flares once or twice on its way.
    const bright=fireball ? 1 : .25+.75*random()**2.5;
    const flares=[lerp(.3,.6,random()),random()<.5 ? lerp(.65,.92,random()) : 2];
    // Nearby shower paths share a radiant. Sporadic meteors and fireballs can
    // cross from any bearing. Bearings are fixed in the world, independent of aim.
    const radiant=showerTrack && !fireball;
    const bearing=radiant ? lerp(.29,1.43,random()) : TAU*random();
    const altitude=lerp(.28,.94,random());
    const span=fireball ? lerp(.22,.37,random()) : lerp(.09,.21,random());
    const side=radiant || random()>=.5 ? 1 : -1;
    const cross=span*lerp(.65,1.08,random())*side;
    return {when,fireball,shower:showerTrack,odds,bright,flares,from:this.direction(bearing,altitude),
      to:this.direction(bearing+cross,Math.max(.065,altitude-span)),duration:fireball ? 1.24 : .82};
  },
  direction(bearing,altitude) {
    const radius=Math.cos(altitude);
    return [radius*Math.sin(bearing),Math.sin(altitude),radius*Math.cos(bearing)];
  },
  clearSky(W) {
    return Sky.sunDir[1]<-.17 && Sky.stars>.075 && W.cloud<.78 && W.rain<.3 &&
      underway && !document.hidden && !Activity.temple && !Weather.paused &&
      Weather.hourTgt===null && Weather.timeFlow<=1/60;
  },
  // Faint ones need a dark, clear sky: haze, cloud and moonlight hide most of them.
  seen(event,W) {
    const clarity=smooth(.075,.6,Sky.stars)*(1-smooth(.45,.78,W.cloud));
    const hour=Weather.hour<12 ? Weather.hour+24 : Weather.hour;
    const dawn=event.shower ? 1 : lerp(.6,DAWN_MAX,smooth(19,29,hour))/DAWN_MAX;
    return this.clearSky(W) && event.odds<clarity*dawn;
  },
  approaching(W,framed) {
    const n=this.next;
    if(!n || !this.seen(n,W) || n.when<=S.wt || n.when-S.wt>3*Weather.clockFlow*60)return false;
    return [n.from,n.to].every(dir=>framed(...dir.map((v,i)=>Cam.pos[i]+100*v)));
  },
  update(W) {
    this.head[3]=0;
    const time=S.wt, slot=Math.floor(time/this.interval);
    const continuous=time>=this.time && time-this.time<=1.2;
    if(slot!==this.window || !continuous) {
      this.window=slot;
      this.next=this.encounter(slot);
      this.active=null;
    }
    const eligible=this.clearSky(W) && voyageRate()===1;
    const next=this.next;
    if(next && time>=next.when) {
      // Never replay missed sky events after a preview jump, loading, fast
      // travel or a change in local sky conditions.
      if(continuous && this.time<next.when && eligible && this.seen(next,W)) {
        next.startedAt=S.simT-(time-next.when)/(Weather.clockFlow*60);
        this.active=next;
      }
      this.next=null;
    }
    this.time=time;
    const event=this.active;
    if(!event) return;
    const elapsed=S.simT-event.startedAt;
    if(event.trail && eligible && elapsed>=event.duration && elapsed<10){
      const fade=smooth(event.duration,10,elapsed);
      this.head.set(event.to);
      this.tail.set(norm3(mix3(event.from,event.to,.42+.51*fade)));
      this.head[3]=1.25*(1-fade*fade);
      return;
    }
    // A fireball leaves a faint smoke train along its whole path that widens and fades.
    if(event.fireball && eligible && elapsed>=event.duration && elapsed<event.duration+TRAIN){
      const age=(elapsed-event.duration)/TRAIN;
      this.head.set(event.to);
      this.tail.set(event.from);
      this.head[3]=(1-age)*(1-age);
      this.tail[3]=2+age;
      return;
    }
    if(!eligible || elapsed>=event.duration) {this.active=null;return;}
    const progress=elapsed/event.duration;
    const flare=event.flares.reduce((sum,at)=>sum+1.8*Math.exp(-(((progress-at)/.045)**2)),1);
    this.head.set(norm3(mix3(event.from,event.to,progress)));
    this.tail.set(norm3(mix3(event.from,event.to,Math.max(0,progress-(event.fireball ? .6 : .35)))));
    this.head[3]=smooth(0,.09,progress)*event.bright*(event.fireball ? flare : 1)*
      (event.trail ? 2.4-1.15*smooth(.45,1,progress) : 1-smooth(.64,1,progress));
    this.tail[3]=Number(event.fireball);
  }
};

export { NightMeteors };
