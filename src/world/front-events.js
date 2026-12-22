import { inView, smooth } from '../core/math.js';
import { sideRandom } from '../core/voyage-seed.js';
import { Boat } from '../vessels/boat-state.js';
import { Birds } from '../wildlife/seabirds.js';
import { Cam } from '../voyage/camera.js';
import { S, underway } from '../voyage/state.js';
import { isVoyagePreview, voyage, fromRlyeh } from '../voyage/catalog.js';
import { VoyageLog } from '../voyage/aboard.js';
import { Globe } from './geography.js';
import { Islands, SleeperPassage } from './coastlines.js';
import { Sky } from './sky.js';
import { Waves } from './waves.js';
import { ihash } from '../core/noise.js';
import { Weather, SeaRisk } from './weather.js';
import { fillRogue, rogueChance, vortexStrength, wallAt } from './front-field.js';

const random=sideRandom(0x9301);
const birds=sideRandom(0x9302);

function returnFlock() {
  const x=Weather.absX(), z=Weather.absZ();
  const {I,d}=Islands.nearestShore(Boat.x,Boat.z);
  if (!I || d<130 || d>4000 || Sky.sunDir[1]<.02) return;
  const angle=Math.atan2(I.x-x,I.z-z), dx=Math.sin(angle), dz=Math.cos(angle);
  for(let i=0;i<12;i++) {
    const run=105+i*8, across=45*birds()-22;
    Birds.add({kind:'gull',mode:'line',span:1.6,
      p:[Boat.x-dx*run+dz*across,8+birds()*10,Boat.z-dz*run-dx*across],
      v:[dx*12,0,dz*12],spd:12,life:Math.min(85,(run+d)/12),
      cBody:[.8,.8,.8],cWing:[.32,.34,.38]},birds);
  }
}

// The advancing rim of an electrically active cell can be warm and quiet
// even when its centre is blowing a gale. Test the foot, not the observer.
function findSpout(x,z,cores) {
  let nearest=null;
  for(const {front,width:radius} of cores) {
    if(!front)continue;
    const {area,slot,activity}=front;
    if(activity<.68 || ihash(area.seed,slot,9382)>.24)continue;
    if(front.along*.91>radius*1.95)continue;
    const fx=front.x+area.cos*.91*front.along, fz=front.z+area.sin*.91*front.along;
    const dx=Globe.dx(fx-x),dz=fz-z,range=Math.hypot(dx,dz);
    if(range>5200 || (nearest && range>=nearest.range) ||
       SeaRisk.at(fx,fz).id!==area.id || Islands.heightAt(Boat.x+dx,Boat.z+dz)>-12)continue;
    const air=Weather.forecastAt(fx,fz,S.wt,Weather.hour);
    const strength=vortexStrength(activity,air.waterC,air.wind)*(1-smooth(3900,5200,range));
    if(strength>.001)nearest={x:fx,z:fz,range,strength,height:.74*radius};
  }
  return nearest;
}

function updateGroup(t) {
  const g=Waves.rogue,age=t-g.start;
  if(age<0 || age>=81 || SleeperPassage.strength>.001 || Weather.sheltered() ||
     Math.abs(g.z-Weather.absZ())>1700 || Math.abs(Globe.dx(g.x-Weather.absX()))>1700) {
    Waves.rogue=null;
    return false;
  }
  fillRogue(Waves,{...g,x:Globe.dx(g.x-Waves.originX),z:g.z-Waves.originZ},age);
  return true;
}

const FrontEvents={
  minute:null, flockAway:false, spout:null,
  field(x,z,t,area) {
    if(area.level!==1)return wallAt(time=>SeaRisk.forecast(x,z,time,area),t);
  },
  sample(x,z,cores) {
    const old=this.spout;
    this.spout=underway && !Weather.openingLee && Weather.ovr<0 && !Weather.sheltered() ? findSpout(x,z,cores) : null;
    if(old?.seen && this.spout && Math.hypot(Globe.dx(this.spout.x-old.x),this.spout.z-old.z)<100)this.spout.seen=true;
  },
  apply(o,F,p) {
    const wall=F.wall;
    const k=(1-p.amount)*(p===Weather.preview?1-Weather.openingLee:1);
    if(wall){
      o.turn=k*wall.turn;
      o.pressure+=k*(wall.pressure-1015);
      o.wind+=k*wall.gust;
      o.swell+=k*wall.swell;
    }
    if(p!==Weather.preview || !this.spout)return;
    const v=this.spout, dx=Globe.dx(Weather.absX()-v.x), dz=Weather.absZ()-v.z;
    const core=k*v.strength*(1-smooth(25,220,v.range));
    // The inflow bears across the helm and the short, steep sea builds
    // from the same local wind. No separate damage or scripted loss.
    o.turn+=core*(.85*dx-.6*dz)/Math.max(24,v.range);
    o.wind+=core*15;
    o.swell+=core*1.25;
  },
  sail(dt){
    const lead=Weather.F.wall?.lead ?? 0;
    if(lead<.16)this.flockAway=false;
    if(lead>.34 && !this.flockAway && !Weather.openingLee && Weather.ovr<0){
      this.flockAway=true;
      returnFlock();
    }
    const minute=Math.floor(S.simT/60);
    if(minute===this.minute)return;
    this.minute=minute;
    if(Waves.rogue || Weather.openingLee || Weather.ovr>=0 || SeaRisk.current.level===1 ||
       SeaRisk.current.level===4 || random()>=rogueChance(Waves.Hs) || Islands.nearestShore(Boat.x,Boat.z).d<800)return;
    const angle=Waves.windAng+(random()-.5)*1.35, cross=(random()-.5)*240;
    Waves.rogue={start:S.simT-dt,id:minute,angle,amplitude:Math.min(9.5,1.45*Waves.Hs),
      x:Weather.absX()+cross*Math.cos(angle),z:Weather.absZ()-cross*Math.sin(angle),update:updateGroup};
  },
  observe(){
    const v=this.spout,g=Waves.rogue;
    if(v && !v.seen && v.strength>.42 && v.range<2500 && Sky.sunDir[1]>.02 &&
       inView(Cam.vp,Boat.x+Globe.dx(v.x-Weather.absX()),v.z-Waves.originZ,12,20,40)){
      VoyageLog.atSea('seaFunnel');v.seen=true;
    }
    if(g && !g.noted && Waves.passageHeight(Boat.x,Boat.z)>4){
      g.firstLift??=S.simT;
      if(S.simT-g.firstLift>6){
        VoyageLog.atSea('seaGroup');g.noted=true;
      }
    }
    if(Weather.cur.pressure<999 && Weather.cur.rain>.65 && !this.crossed){
      VoyageLog.atSea('seaFront');this.crossed=true;
    }
    if(Weather.cur.pressure>1009)this.crossed=false;
  }
};

export function installFrontEvents(){
  if(!voyage && !fromRlyeh && !isVoyagePreview())Weather.events=FrontEvents;
}
