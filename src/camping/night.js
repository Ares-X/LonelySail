import { lerp, smooth } from '../core/math.js';
import { sideRandom } from '../core/voyage-seed.js';
import { byId, calmInterface } from '../ui/dom.js';
import { applyCampText } from './text.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Cam } from '../voyage/camera.js';
import { CampLife, CampShore, Snd } from '../voyage/aboard.js';
import { skyCapture } from '../render/passes/atmosphere.js';

const voices=sideRandom(0x71da7603);
let night=null;

function finishNight() {
  const {pitch,finish}=night;
  night=null;
  CampShore.pitch=pitch;
  Cam.update(0);
  byId('camp-night').close();
  finish();
}

export function restByFire(hours,finish) {
  if (calmInterface()) { finish(); return; }
  const panel=byId('camp-night');
  const {elapsed,lantern}=CampLife.sample();
  night={time:0,hours,elapsed,lamp:lantern[3],pitch:CampShore.pitch,finish};
  panel.oncancel=e=>{e.preventDefault();finishNight();};
  byId('camp-skip').onclick=finishNight;
  applyCampText(panel);
  panel.showModal();
}

// Borrow the view, never the voyage clock. A skip and a full night have
// one settlement, with no intermediate saves or time charged to the cargo.
export function advanceNight(dt) {
  if (!night) return false;
  const before=night.time;
  night.time+=dt;
  const t=night.time/5.6;
  if (t>=1) { finishNight(); return true; }
  const s=CampLife.sample(), fire=s.fire;
  const hour=(Weather.hour+night.hours*smooth(.08,.91,t))%24;
  Sky.update(Weather.cur,hour);
  skyCapture.time=-Infinity;
  const fade=1-smooth(0,.42,t);
  s.elapsed=night.elapsed+night.time;
  s.lantern[3]=night.lamp*(1-smooth(0,.31,t));
  CampLife.illumination.update(s.elapsed,s.weather.windX,s.weather.windZ,{
    flame:fire.flame*fade, embers:lerp(.4,fire.embers,fade), smoke:lerp(.12,fire.smoke,fade)
  });
  const look=smooth(.18,.51,t)*(1-smooth(.69,1,t));
  CampShore.pitch=lerp(night.pitch,.76,look);
  Cam.update(0);
  if (before<4.65 && night.time>=4.65 && Snd.ready) Snd.gull(.32,-.48,'tern',{},voices);
  return true;
}
