import { t } from '../i18n/language.js';
import { Boat } from '../vessels/boat-state.js';
import { bearingDeg, compassKey } from '../core/math.js';
import { byId, toast } from '../ui/dom.js';
import { Islands } from '../world/coastlines.js';
import { Globe } from '../world/geography.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { S } from './state.js';
import { waterAhead } from './sea-approach.js';

// Set one course at first sight. If the player turns, the packet keeps going.
export function passingPacket(random) {
  const [fx,fz]=Boat.fwd();
  for(const length of [106,78]){
    const start=waterAhead(random,length,-3,(x,z,_,side)=>{
      if(Math.abs(side)<10)return false;
      const across=(Math.sign(side)*14-side)/length;
      for(let d=6;d<=length*2;d+=6){
        if(Islands.heightAt(x+d*(fz*across-fx),z+d*(-fx*across-fz))>-3)return false;
      }
      return true;
    });
    if(!start)continue;
    const [x,z,side]=start, across=(Math.sign(side)*14-side)/length;
    const heading=Math.atan2(fz*across-fx,-fx*across-fz);
    const packet={x:x+Waves.originX,z:z+Waves.originZ,heading};
    return {x:packet.x,z:packet.z,packet,at:S.simT,leg:2*length*Math.hypot(1,across)};
  }
  return null;
}

export function sailPacket(event) {
  const {packet:p}=event, run=(S.simT-event.at)*2.8;
  p.x=event.x+run*Math.sin(p.heading);
  p.z=event.z+run*Math.cos(p.heading);
  return run<event.leg;
}

function withinHail(e) {
  return e?.packet && !e.hailed &&
    Math.hypot(Globe.dx(e.packet.x-Weather.absX()),e.packet.z-Weather.absZ())<=60;
}
function answer() {
  const [fx,fz]=Boat.fwd();
  for(let d=10;d<=150;d+=5){
    if(Islands.heightAt(Boat.x+d*fx,Boat.z+d*fz)>-3)
      return t('page','packetShoal',{range:d});
  }
  const W=Weather.cur;
  if(W.rain>.25)return t('page','packetRain');
  if(W.wind<1)return t('page','packetCalm');
  const from=t('navigation','compass'+compassKey(bearingDeg(Math.PI-Waves.windAng)));
  return t('page','packetWind',{from,knots:Math.round(W.wind*1.94384)});
}

export function hailPacket(event,available) {
  const button=byId('hail-packet');
  button.hidden=!available || !withinHail(event);
  if(button.hidden){button.onclick=null;return;}
  if(!button.onclick)button.onclick=()=>{
    if(!withinHail(event))return;
    event.hailed=true;
    button.hidden=true;
    toast(answer(),'encounter');
  };
}
