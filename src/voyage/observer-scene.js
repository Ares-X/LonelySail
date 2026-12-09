import { angWrap, clamp, lerp, smooth, radiansPerDegree } from '../core/math.js';
import { RT } from '../render/targets.js';
import { Boat } from '../vessels/boat-state.js';
import { Spray } from '../vessels/sailing.js';
import { Islands } from '../world/coastlines.js';
import { DEPARTURE } from '../world/geography.js';
import { Sky } from '../world/sky.js';
import { Storm, Trail } from '../world/trail-and-storm.js';
import { Waves } from '../world/waves.js';
import { NATURAL_PREVIEW, OVR, WMap, Weather } from '../world/weather.js';
import { Cam } from './camera.js';
import { voyage, voyages } from './catalog.js';
import { rebaseVoyage } from './position.js';
import { advanceSeaState } from './sea-state.js';
import { advanceVoyageHull, advanceVoyageSea, updateVoyageLantern, updateVoyageWaterEffects } from './simulation.js';
import { S } from './state.js';

// The site calls the same fleet, chart, sailing dynamics and follow camera as a voyage.
// Only the director's routes and composition belong to the observer.
export function createObserverScene(passages) {
  return {
    passages,
    preset:{name:'',f:{}},
    helm:{steer:0,sail:0,sheet:0,spill:false,ahead:false},
    present({id,hour,weather,phase}) {
      const shot=this.passages[id];
      if (!shot || ![hour,weather,phase].every(Number.isFinite)) throw Error('Invalid observer passage');
      this.shot=shot;
      const route=voyages.find(v=>v.id===shot.route);
      const mark=route.waterMark || route.region || Islands.landmarks.find(island=>island.kind===route.site) || DEPARTURE;
      Object.assign(Boat,{x:0,z:0,y:0,vy:0,v:0,yawRate:0,pitch:0,pv:0,roll:0,rv:0,rudder:0,
        u:shot.speed ?? route.speed ?? 2.7,heading:-route.course*radiansPerDegree,area:route.area ?? 1,
        sheet:.9,autoTrim:true,spill:0,waterShip:null,airRig:null});
      // The 26 metre hull needs the deeper edge of the small lagoon chart mark.
      Waves.originX=mark.x+(shot.dx ?? route.dx ?? 0); Waves.originZ=mark.z+(shot.dz ?? route.dz ?? 0);
      // Time only moves forward across camera cuts so cached effects can expire normally.
      S.simT+=100+phase; S.wt+=100+phase;
      this.course=Boat.heading;
      Islands.timer=0; Islands.update(0);
      Trail.reset(); Spray.p.fill(0); Spray.pointSpan=0; Spray.sheetCount=0; Spray.deckBursts.length=0;
      const fair=OVR.find(p=>p.name===shot.fair),wet=OVR.find(p=>p.name===shot.wet);
      const blend=lerp(...shot.blend,clamp(weather,0,1));
      // The weather system advects and evolves this mixture exactly like its authored presets.
      if (!OVR.includes(this.preset)) OVR.push(this.preset);
      this.preset.name=wet.name;
      for (const key in NATURAL_PREVIEW) {
        if (key!=='amount') this.preset.f[key]=lerp(fair.f[key] ?? 0,wet.f[key] ?? 0,blend);
      }
      Weather.hour=(hour%24+24)%24; Weather.hourTgt=null; Weather.init(this.preset);
      Sky.update(Weather.cur,Weather.hour); WMap.build();
      Waves.windAng=Weather.windBearing(Weather.cur.storm); Waves.settled=false;
      advanceSeaState(0,Weather.cur,Waves.windAng,Weather.absX(),Weather.absZ()); Waves.update(S.simT);
      Boat.y=Waves.height(0,0);
      this.shotTime=0; this.phase=phase;
      Object.assign(Cam,{mode:0,encounter:false,first:true,ty:Boat.y,dist:shot.distance,pitch:shot.pitch,
        frameX:-.46,minFrameAspect:0,helmFollow:0,departureFraming:0});
      Storm.strike=null; Storm.pending=null; Storm.flash=0; Storm.departureTimer=2+.9*weather;
      // Settle the actual hydrostatics and cloth before showing the first frame.
      for (let i=0;i<18;i++) this.tick(1/30);
      Cam.first=true; Cam.update(0);
    },
    tick(seconds) {
      const dt=Math.min(seconds,.18);
      if (!(dt>0) || !this.shot) return;
      this.shotTime+=dt;
      const wind=advanceVoyageSea(dt), w=Weather.cur;
      this.helm.steer=clamp(angWrap(this.course-Boat.heading)*1.6-.9*Boat.yawRate,-1,1);
      const {slam,landing}=advanceVoyageHull(dt,dt,w,this.helm,true);
      rebaseVoyage(landing);
      updateVoyageWaterEffects(dt,wind,slam,landing);
      this.frameCamera(dt);
      updateVoyageLantern(w); Sky.updateLighting();
      Storm.update(dt,w,seconds,true);
    },
    reframe() {
      Cam.first=true;
      this.frameCamera(0);
    },
    frameCamera(dt) {
      const aspect=RT.w/RT.h;
      // In a narrow frame a nearby crest can fill the lens. Bring the follow
      // camera closer and higher as the game's measured wave height rises.
      const roughPortrait=(1-smooth(1.02,1.42,aspect))*smooth(2.7,5.5,Waves.Hs);
      Cam.dist=this.shot.distance-3.8*roughPortrait;
      Cam.pitch=this.shot.pitch+.37*roughPortrait;
      Cam.frameY=(aspect<1.06?-.32:.02)+.24*roughPortrait;
      Cam.yawRest=Cam.yawOff=this.shot.orbit*radiansPerDegree+Math.sin((this.phase+this.shotTime)*.13)*.07-
        (voyage ? 0 : Boat.ship.followQuarter || 0);
      Cam.update(dt);
    }
  };
}
