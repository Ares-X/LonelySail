import { angWrap, clamp, inView, lerp, mulberry32, smooth } from '../core/math.js';
import { drawFogShip } from '../render/passes/fog-ship.js';
import { Boat } from '../vessels/boat-state.js';
import { Activity } from './activity.js';
import { Anchorage, CampShore, DeepShadow, FogVoyage, HomeBay, MailRelay, OffshoreMail, PassagePilot, VoyageLog } from './aboard.js';
import { Cam } from './camera.js';
import { S, underway } from './state.js';
import { Islands, SleeperPassage } from '../world/coastlines.js';
import { DEPARTURE, Globe, HARBOURS } from '../world/geography.js';
import { strangeTurn } from '../world/strange-turns.js';
import { Waves } from '../world/waves.js';
import { Weather } from '../world/weather.js';

const turn={salt:5519,chance:.45};
// Minutes on the ship's clock before another may be met: three days after a sighting, a few hours after passing unseen.
const seenRest=4320, unseenRest=480;
const thick=.62, bank=.96;
// She sails no closer to the wind than this, with so little canvas left.
const closest=Math.PI-1.2;

const fields=['x','z','heading','course','speed','cruise','clear','bank','age','watched','nearest'];

export const FogShip={
  get active() { return Activity.fogShip; }, set active(value) { Activity.fogShip=value; },
  restUntil:0,
  local(e=this.active) { return [Globe.dx(e.x-Waves.originX),e.z-Waves.originZ]; },
  range(e=this.active) { const [x,z]=this.local(e); return Math.hypot(x-Boat.x,z-Boat.z); },
  // The fog lies thicker about her than over the rest of the sea, and thins as she shows herself. Its colour is never
  // quite that of the sky behind, so the last of her goes by a share of the picture instead.
  get density() { return Weather.cur.fog*Math.pow(14,1-this.active.clear); },
  get veil() { return 1-smooth(0,.8,this.active.clear); },
  // A fast passage drops to a sailing pace while she is about, so nobody overruns her unseen.
  get holdsPace() { return !!this.active && !(this.active.leaving && this.active.clear<.15); },

  begin(W) {
    if (Weather.ovr>=0 || W.fogA<thick || W.storm>.3 || W.rain>.3 || S.wt<this.restUntil || DeepShadow.active || !(Boat.u>.6)) return;
    const x=Weather.absX(), z=Weather.absZ(), seed=strangeTurn(turn,S.wt,x,z);
    if (!seed || FogVoyage.live || MailRelay.live || OffshoreMail.live || Activity.encounter?.id==='unmoored-lantern' || SleeperPassage.strength>.001 ||
        HARBOURS.some(port=>Math.hypot(Globe.dx(port.x-x),port.z-z)<1500)) return;
    const random=mulberry32(seed), hand=random()<.5?-1:1, off=.27+.17*random(), range=285+40*random(), inward=.10+.16*random();
    const cruise=Math.min(clamp(1.7+.2*W.wind,1.9,3.1),Math.max(1.1,.64*Boat.u));
    for (const side of [hand,-hand]) {
      const bearing=Boat.heading+side*off;
      const wanted=angWrap(Boat.heading-side*inward-Waves.windAng);
      const heading=angWrap(Waves.windAng+clamp(wanted,-closest,closest));
      const lx=Boat.x+range*Math.sin(bearing), lz=Boat.z+range*Math.cos(bearing);
      const open=[-60,0,90,180,270,360,480,600].every(d=>[-.35,0,.35].every(a=>
        Islands.heightAt(lx+d*Math.sin(heading+a),lz+d*Math.cos(heading+a))<-7));
      if (!open) continue;
      this.active={x:Globe.xNear(Waves.originX+lx,DEPARTURE.x),z:Waves.originZ+lz,heading,course:heading,
        speed:cruise,cruise,clear:0,bank:W.fogA,age:0,watched:0,nearest:999,leaving:false};
      this.restUntil=S.wt+unseenRest;
      return;
    }
  },

  update(W,dt) {
    const e=this.active;
    if (!e) {
      Weather.fogBank=Math.max(0,Weather.fogBank-dt*.006);
      if (underway && !document.hidden && Activity.survival==='aboard' && Activity.trial!=='sailing' && !Activity.temple &&
          !Anchorage.point && !HomeBay.held && !CampShore.active) this.begin(W);
      return;
    }
    e.age+=dt;
    e.bank=Math.min(bank,e.bank+dt*.013);
    Weather.fogBank=e.bank;
    const range=this.range(e);
    if (!e.leaving && (range<64 || range>470 || (e.watched>6 && range>e.nearest+90) || e.watched>(PassagePilot.target?75:165) || e.age>460 ||
        Weather.ovr>=0 || W.storm>.4 || Activity.survival!=='aboard')) this.leave(e);
    if (e.leaving) e.clear=Math.min(e.clear-dt/42,smooth(26,62,range));
    else if (e.age>24) e.clear=Math.min(1,e.clear+dt/48);
    if (e.leaving && e.clear<=0) { this.end(e); return; }
    e.heading=angWrap(e.heading+clamp(angWrap(e.course-e.heading),-.022*dt,.022*dt));
    // Followed closely, she draws on a little. A boat under full sail still gains on her.
    const pressed=lerp(Math.min(3.8,.85*Boat.u),e.cruise,smooth(90,170,range));
    e.speed+=clamp(Math.max(e.cruise,pressed)-e.speed,-.05*dt,.05*dt);
    e.x+=e.speed*dt*Math.sin(e.heading); e.z+=e.speed*dt*Math.cos(e.heading);
    const [x,z]=this.local(e);
    if (Islands.heightAt(x+45*Math.sin(e.heading),z+45*Math.cos(e.heading))>-4) this.leave(e);
    if (Math.exp(-range*this.density)*(1-this.veil)>.09 && Cam.vp && inView(Cam.vp,x,z,7,10)) {
      e.watched+=dt; e.nearest=Math.min(e.nearest,range);
    }
  },
  // She bears away from whoever is following, still within what the wind allows her.
  leave(e) {
    if (e.leaving) return;
    e.leaving=true;
    const [x,z]=this.local(e), dx=x-Boat.x, dz=z-Boat.z;
    const side=Math.sign(dx*Math.cos(e.heading)-dz*Math.sin(e.heading)) || 1;
    const wanted=angWrap(e.heading+side*.85-Waves.windAng);
    e.course=angWrap(Waves.windAng+clamp(wanted,-closest,closest));
  },
  end(e) {
    this.active=null;
    if (e.watched<6) return;
    this.restUntil=S.wt+seenRest;
    VoyageLog.atSea(e.nearest<170?'fogShip':'fogShipFar');
  },
  draw(P,vp,eye) { return this.active && drawFogShip(P,vp,eye,this); },
  checkpoint() { return {restUntil:this.restUntil,active:this.active && {...this.active}}; },
  restore(saved) {
    const e=saved?.active;
    this.restUntil=Number.isFinite(saved?.restUntil) ? saved.restUntil : 0;
    this.active=e && fields.every(key=>Number.isFinite(e[key])) ? {...e,clear:clamp(e.clear,0,1),leaving:!!e.leaving} : null;
    Weather.fogBank=this.active ? this.active.bank : 0;
  }
};
