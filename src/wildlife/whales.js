import { Boat } from '../vessels/boat-state.js';
import { SeaRegions } from '../world/geography.js';
import { M4, TAU, inView, add3, angWrap, clamp, lerp, scale3, smooth } from '../core/math.js';
import { State, drawPoints, fullscreen, setU } from '../render/gpu.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Islands } from '../world/coastlines.js';
import { Spray, splash } from '../vessels/sailing.js';
import { PR } from '../render/programs.js';
import { RT } from '../render/targets.js';
import { Cam } from '../voyage/camera.js';
import { sideRandom, voyageRandom } from '../core/voyage-seed.js';
import { Cabin, Snd, VoyageLog } from '../voyage/aboard.js';
import { S } from '../voyage/state.js';
import { voyage, fromRlyeh, isVoyagePreview } from '../voyage/catalog.js';
import { seaClimateAt } from '../world/climate.js';
import { whaleHabitat, whalePod } from './whale-migration.js';
import { Birds } from './seabirds.js';

/* ---------------- whales ---------------- */
const whaleSongRandom=sideRandom(0x5768616c);
const sprayRandom=sideRandom(0x94b10);
const migrationRandom=sideRandom(0x94beef);
function quietSea(W) {
  return (1-smooth(3,5.15,W.wind))*(1-smooth(.65,1.7,Waves.Hs))*(1-smooth(.6,1.54,Boat.speed));
}
const nextPassage=()=>-Math.log1p(-migrationRandom())*360;
const Whales = {
  migrationIn:voyage || fromRlyeh || isVoyagePreview() ? Infinity : nextPassage(),
  list: [], songT: 30, gyreIn:1.3, passes:0, nearGlow:0, impact:new Float32Array(4), impactStrength:0,
  newWhale(x,z,wp,breach,surfMax) {
    return { x,z,y:-8, heading:Math.atan2(wp[0]-x,wp[1]-z), spd:2.2, pitch:0, roll:0, bend:0, fluke:0,
      state:'approach', t:0, wp, surf:0, surfMax, breach, blown:false, breath:null, splashed:false, vy:0, life:0, model:M4.ident() };
  },
  spawn(close) {
    const f = Boat.fwd(), a = (voyageRandom() - 0.5) * 1.6, d = close ? 150 : 260 + voyageRandom() * 200;
    const ca = Math.cos(a), sa = Math.sin(a);
    const dir = [f[0] * ca - f[1] * sa, f[1] * ca + f[0] * sa];
    const x = Boat.x + dir[0] * d, z = Boat.z + dir[1] * d;
    const side = voyageRandom() < 0.5 ? 1 : -1, sx = [f[1], -f[0]];
    const wp = [Boat.x + f[0] * 70 + sx[0] * side * (35 + voyageRandom() * 50), Boat.z + f[1] * 70 + sx[1] * side * (35 + voyageRandom() * 50)];
    this.list.push(this.newWhale(x,z,wp,close || voyageRandom()<.3,2+Math.floor(voyageRandom()*3)));
  },
  surfacePass() {
    const d=Math.hypot(Cam.dir[0],Cam.dir[2]) || 1, fx=Cam.dir[0]/d, fz=Cam.dir[2]/d;
    // Surface off the beam and travel obliquely past the bow in world space.
    const x=Cam.pos[0]+fx*25+fz*6, z=Cam.pos[2]+fz*25-fx*6;
    const w=this.newWhale(x,z,[x+fx*55-fz*180,z+fz*55+fx*180],false,3);
    w.pass=true; w.state='surface'; w.t=2.8; w.life=11; w.blown=true;
    w.y=Waves.height(x,z)-.57; w.pitch=.075;
    w.model=M4.trs([x,w.y,z],w.heading,-w.pitch,0);
    this.startBreath(w,.55);
    this.list=this.list.filter(old=>!old.pass); this.list.push(w);
  },
  migrate(dt,W) {
    if ((this.migrationIn-=dt)>0) return;
    this.migrationIn=nextPassage();
    if (this.list.length || W.storm>.6) return;
    // A random patch of sea, independent of the helm and camera bearings.
    const bearing=migrationRandom()*TAU, range=110+470*migrationRandom();
    const x=Boat.x+Math.sin(bearing)*range, z=Boat.z+Math.cos(bearing)*range;
    const climate=seaClimateAt(x+Waves.originX,z+Waves.originZ,S.wt);
    const habitat=whaleHabitat({latitude:90*climate.latitude,time:S.wt,shore:Islands.nearestShore(x,z).d,
      depth:-Islands.heightAt(x,z),current:climate.current,waterC:climate.waterC});
    if (!habitat || migrationRandom()>=habitat.density) return;
    const pod=whalePod(habitat,migrationRandom);
    const fx=Math.sin(pod.heading), fz=Math.cos(pod.heading), group=[];
    const length=pod.speed*(38+pod.blows*pod.interval);
    for(let i=0;i<pod.size;i++){
      const calf=pod.pair && i===1;
      const offset=calf ? 5 : Math.ceil(i/2)*(i%2?1:-1)*(pod.species==='blue'?64:17);
      const behind=calf ? 3 : i*9;
      const px=x+fz*offset-fx*behind, pz=z-fx*offset-fz*behind;
      // Reject the whole passage if a member would surface on the beach.
      for(let s=0;s<=length+20;s+=20)
        if(Islands.heightAt(px+fx*s,pz+fz*s)>-13) return;
      const w=this.newWhale(px,pz,[px+fx*length,pz+fz*length],i===0 && pod.breach,calf?pod.blows*2:pod.blows);
      const scale=calf?.48:pod.species==='blue'?1.38:pod.species==='gray'?.85:1;
      Object.assign(w,{pod,scale,calf,spd:pod.speed,crossing:true,t:-i*.85,interval:calf?pod.interval/2:pod.interval,
        slaps:i===0?pod.slaps:0});
      group.push(w);
    }
    this.list.push(...group);
    // One local passage per dive. A submerged pod doesn't occupy an encounter slot.
    this.migrationIn+=pod.diveMinutes*60;
    if (pod.feeding && Sky.sunDir[1]>.02) {
      const whale=group[0];
      const patch={whale,get x(){return whale.x;},get z(){return whale.z;},R:25,life:70,seed:migrationRandom()*1e6};
      pod.birds=Birds.spawnHunters(patch,{random:migrationRandom,approach:45}).length;
    }
  },
  observe() {
    for (const w of this.list) {
      const {pod,breath}=w;
      if (!pod || pod.noted || !breath) continue;
      let key;
      if (breath.heard && Sky.sunDir[1]<-.08 && breath.age>=breath.delay) key='whaleNight';
      else if (Sky.sunDir[1]>.02 && breath.age>.45 && breath.age<2.4 && breath.visibility>.3 &&
               inView(Cam.vp,breath.p[0],breath.p[2],2,3,breath.p[1]+2)) {
        if (pod.pair && w.calf) key='whaleCalf';
        else if (pod.birds && pod.size>1 && pod.breathed>1) key='whaleFeeding';
        else if (!pod.pair && pod.species==='gray' && !pod.feeding && pod.phase!=='breeding') key='whaleCoast';
      }
      if (key) { VoyageLog.whale(key); pod.noted=true; }
    }
  },
  update(dt, W) {
    const gyre=SeaRegions.places[4], weight=SeaRegions.weights[4]||0;
    const dark=(1-smooth(-.13,.06,Sky.sunDir[1]))*(1-.78*Math.max(W.storm,.65*W.rain,.70*W.fogA));
    const impact=this.impact;
    if(impact[3]>0){impact[2]+=dt;impact[3]=this.impactStrength*dark*(1-smooth(.55,7.4,impact[2]));}
    // The migrating whale crosses the ship's course. The surface encounter then
    // uses the same breathing, dive, ballistic breach and return as wild whales.
    if(weight<.035)this.gyreIn=1.3;
    else if(W.storm<.66 && (this.gyreIn-=dt*weight)<=0 && !this.list.length){
      const f=Boat.fwd(), n=this.passes++, side=n%2?-1:1, fore=25+3*Math.sin(n*4.19), across=side*(16+3*Math.sin(n));
      const x=Boat.x+f[0]*fore+f[1]*across,z=Boat.z+f[1]*fore-f[0]*across;
      const dx=.84*f[0]-.58*side*f[1],dz=.84*f[1]+.58*side*f[0];
      if([0,15,30,45,60,75,90].every(s=>Islands.heightAt(x+s*dx,z+s*dz)<-30)){
        const w=this.newWhale(x,z,[x+90*dx,z+90*dz],true,2);
        w.state='surface';w.t=4.4;w.y=Waves.height(x,z)-.49;w.pitch=.07;w.gyre=true;
        w.model=M4.trs([x,w.y,z],w.heading,-w.pitch,0);
        this.list.push(w);this.gyreIn=56+9*Math.sin(n*2.41)+(1-dark)*17;
      }else this.gyreIn=8;
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i]; w.t += dt; w.life += dt;
      const range=SeaRegions.metric(gyre,w.x+Waves.originX,w.z+Waves.originZ);
      w.glow=dark*(1-smooth(gyre.inner*gyre.inner,gyre.R*gyre.R,range*range));
      if (w.breath && (w.breath.age+=dt)>5.05) w.breath=null;
      if (w.pod && w.state!=='deep' && w.state!=='breach' && Boat.u>1.5) {
        const dx=w.x-Boat.x,dz=w.z-Boat.z,[fx,fz]=Boat.fwd();
        if (dx*fx+dz*fz>0 && Math.hypot(dx,dz)<85 && Math.abs(dx*fz-dz*fx)<23) {
          w.state='deep'; w.t=0;
        }
      }
      const random=w.pod?sprayRandom:voyageRandom;
      const sw = Math.sin(w.life * 1.1);
      let yT = w.y, pT = 0, k = 1.2;
      w.fluke = sw * 0.25; w.bend = sw * 0.12;
      if (w.state === 'approach' || w.state === 'shallow') {
        yT = w.state === 'approach' ? -8 : (w.breach && w.surf >= 1 ? -9.5 : -4.5);
        const tgtH = Math.atan2(w.wp[0] - w.x, w.wp[1] - w.z);
        w.heading += clamp(angWrap(tgtH - w.heading), -0.15 * dt, 0.15 * dt);
        const wait=w.state==='approach'?14:w.pod?w.interval-11:11;
        if (w.life >= (w.diveUntil ?? 0) && (w.t > wait || (!w.pod && Math.hypot(w.x - Boat.x, w.z - Boat.z) < 90))) {
          if (w.breach && w.surf >= 1 && w.y < -8) { w.state = 'breach'; w.t = 0; w.vy = 15.5; w.splashed = false; w.roll = 0; }
          else if (!(w.breach && w.surf >= 1)) { w.state = 'surface'; w.t = 0; w.blown = false; }
        }
      } else if (w.state === 'surface') {
        const fx=Math.sin(w.heading)*3.1, fz=Math.cos(w.heading)*3.1;
        const fore=Waves.height(w.x+fx,w.z+fz), aft=Waves.height(w.x-fx,w.z-fz), sea=.5*(fore+aft);
        if (w.t < 8.5) {
          const rollOver=smooth(2.5,7.8,w.t), arch=Math.sin(Math.PI*clamp((w.t-1.5)/7,0,1));
          yT=sea+(-.55+.14*arch)*(w.scale??1); pT=.11-.19*rollOver+.5*Math.atan2(fore-aft,6.2); k=1.35;
          w.bend-=.24*arch;
        }
        else { yT = -3; pT = -0.32; k = 0.8; }
        if (w.t > 2.4 && !w.blown) { w.blown=true; this.startBreath(w,0); }
        if (w.t > 11) {
          w.surf++;
          if (w.surf >= w.surfMax) {
            w.state=w.slaps?'slap':w.pod?.species==='blue'?'deep':'fluke'; w.t=0;
          }
          else {
            w.state = 'shallow'; w.t = 0;
            if (!w.crossing) {
              const f=[Math.sin(w.heading),Math.cos(w.heading)];
              w.wp=[w.x+f[0]*200+(voyageRandom()-.5)*120,w.z+f[1]*200+(voyageRandom()-.5)*120];
            }
          }
        }
      } else if (w.state==='slap') {
        // Lift the flukes clear, then drive them back through the surface.
        const lift=Math.sin(Math.PI*Math.min(1,w.t/1.75));
        w.pitch=-.12-.53*lift; w.y=Waves.height(w.x,w.z)-1.6; w.fluke=-.25*lift;
        if(w.t>=1.64 && w.t-dt<1.64) {
          const [x,,z]=M4.xform(w.model,[0,0,-8.5]);
          splash(x,z,95,4,4,1.3,.43,null,random);
          if (Snd.ready) Snd.breach(...Snd.location(x,0,z),4);
        }
        if(w.t>=2.2){w.t=0; if(--w.slaps===0)w.state='deep';}
      } else if (w.state === 'fluke') {
        const e = smooth(0, 5, w.t);
        w.pitch = lerp(-0.25, -1.28, e); w.y = lerp(-1.4, -6.5, e * e); w.fluke = -0.2 * e; w.bend = 0.15 * e;
        if (w.t > 3.2 && w.t - dt <= 3.2) { const m = M4.xform(w.model, [0, 0, -8.5]); splash(m[0], m[2], 60, 3, 3, 1.4, 0.5,null,random); }
        if (w.t > 7) { w.state = 'deep'; w.t = 0; }
      } else if (w.state === 'deep') {
        yT = -30; pT = -0.3; k = 0.5; if (w.t > 25) { this.list.splice(i, 1); continue; }
      } else if (w.state === 'breach') {
        w.vy -= 9.81 * dt; w.y += w.vy * dt;
        w.pitch = clamp(Math.atan2(w.vy, 3.5), -1.3, 1.35);
        if (w.y > -6) w.roll = Math.min(w.roll + dt * 0.5, 0.55);
        w.fluke = Math.sin(w.t * 3) * 0.3;
        if (w.vy > 0 && w.y > -3 && !w.splashed) {
          w.splashed = true; splash(w.x, w.z, 320, 5, 4, 1.6, 0.35,null,random);
          if(w.glow>.01){this.impactStrength=.65*w.glow/dark;impact.set([w.x,w.z,0,.65*w.glow]);}
        }
        if (w.vy < 0 && w.y < -1 && w.splashed !== 2) {
          w.splashed = 2; const m = M4.xform(w.model, [0, 0, 2]);
          if(w.glow>.01){this.impactStrength=w.glow/dark;impact.set([m[0],m[2],0,w.glow]);}
          for (let j = 0; j < 900; j++) { const a = random() * TAU, r = random() * 7; Spray.emit([m[0] + Math.cos(a) * r, Waves.height(m[0], m[2]), m[2] + Math.sin(a) * r], [Math.cos(a) * 3.5, 4 + random() * 11, Math.sin(a) * 3.5], 3, 2.4, j % 3 ? 0.9 : 0.35, 0.2 + random() * 0.45,random); }
          if (Snd.ready) Snd.breach(...Snd.location(...m), -w.vy, w.roll);
        }
        if (w.y < -12) { w.state = w.pod?'shallow':'deep'; w.t = 0; w.roll = 0; w.breach = false; }
      }
      if (w.state !== 'fluke' && w.state !== 'breach' && w.state!=='slap') { w.y += (yT - w.y) * (1 - Math.exp(-dt * k)); w.pitch += (pT - w.pitch) * (1 - Math.exp(-dt * 1.5)); w.roll *= Math.exp(-dt); }
      const spd = w.state === 'breach' ? 3.5 : w.spd;
      const ch = Math.cos(w.pitch);
      w.x += Math.sin(w.heading) * spd * ch * dt; w.z += Math.cos(w.heading) * spd * ch * dt;
      w.model = M4.trs([w.x, w.y, w.z], w.heading, -w.pitch, w.roll);
      if(w.scale && w.scale!==1) for(let j=0;j<12;j++)w.model[j]*=w.scale;
      if (Math.hypot(w.x - Boat.x, w.z - Boat.z) > 3000) this.list.splice(i, 1);
    }
    // song
    this.songT -= dt;
    if (this.songT <= 0) {
      this.songT = 9 + whaleSongRandom() * 16;
      const singer = this.list[0];
      const quiet=quietSea(W);
      if(singer?.pod && (singer.pod.species!=='humpback' || singer.pod.feeding || !quiet)) return;
      if (Snd.ready && singer && (Sky.sunDir[1] < 0 || whaleSongRandom() < 0.5)) {
        const location=Snd.location(singer.x, singer.y, singer.z);
        if (this.songBusy(singer,location[0])) return;
        if (singer.reserveEncounterSong) {
          // Give the presenter one chance to resume its deferred cue, even after catch-up steps.
          singer.reserveEncounterSong=false;
        } else {
          const below=!!singer.pod && Cabin.interior;
          const stop=Snd.song(...location, singer, singer.pod?quiet*(below?1.25:.55):1, below);
          if (singer.awaitingEncounterSong) singer.songBusyUntil=stop;
        }
      }
    }
  },
  songBusy(w,range) {
    return Number.isFinite(w.songBusyUntil) && Snd.songStart(range) < w.songBusyUntil;
  },
  startBreath(w,age) {
    const p=M4.xform(w.model,[0,.83,3.15]), course=[Math.sin(w.heading),Math.cos(w.heading)];
    p[0]-=course[0]*w.spd*age; p[2]-=course[1]*w.spd*age;
    p[1]=Math.max(p[1],Waves.height(p[0],p[2])+.08);
    w.breath={p,course,age};
    if(!w.pod) {
      w.breath.visibility=1;
      if(Snd.ready) Snd.blow(...Snd.location(...p),w.surf/w.surfMax);
      return;
    }
    w.pod.breathed=(w.pod.breathed??0)+1;
    const distance=Math.hypot(p[0]-Cam.pos[0],p[1]-Cam.pos[1],p[2]-Cam.pos[2]);
    const W=Weather.cur, gale=smooth(6,10,W.wind);
    const range=lerp(w.pod?.species==='blue'?1700:960,190,gale)*(1-.94*W.fogA);
    const b=w.breath;
    const light=lerp(.08,1,smooth(-.13,.08,Sky.sunDir[1]));
    b.visibility=light*(1-smooth(.52*range,range,distance));
    const quiet=quietSea(W);
    const reach=lerp(140,900,quiet);
    const gain=(1-smooth(.55*reach,reach,distance))*(.45+quiet);
    if (Snd.ready && gain>0) {
      Snd.blow(...Snd.location(...p),w.surf/w.surfMax,gain);
      b.heard=quiet>.4 && gain>.2; b.delay=distance/343;
    }
  },
  drawBreaths(omit) {
    const P=PR.whaleBreath;
    for (const w of this.list) {
      const b=w.breath; if (!b || b===omit) continue;
      const spout=w.pod?.species;
      const speed=spout?w.spd:2.2;
      const size=w.calf?.57:1;
      const height=spout==='blue'?2.35:spout==='gray'?.81:1;
      const spread=spout==='blue'?.28:spout==='gray'?1.38:spout==='humpback'?.84:1;
      const fade=spout ? smooth(6,10,Weather.cur.wind) : 0;
      const opacity=b.visibility*(1-smooth(1.15,spout==='gray'?3.2:4.85,b.age*(1+fade*1.65)));
      if (opacity<=0) continue;
      setU(P,'uSpout',[height*size,spread*size,speed,spout?opacity:1]);
      setU(P,'uVP',Cam.vp); setU(P,'uOrigin',b.p); setU(P,'uCourse',b.course);
      setU(P,'uAge',b.age); setU(P,'uFocal',RT.h/(2*Math.tan(.5*Cam.fov))); setU(P,'uWind',Boat.tw);
      const tint=add3(scale3(Sky.ambTop,1.24),scale3(add3(Sky.sunCol,Sky.moonCol),.32));
      setU(P,'uTint',tint); drawPoints(P,fullscreen,State.blended,0,144);
    }
  },
  shadow() {
    let best = null, bd = 1e9;
    for (const w of this.list) { const d = Math.hypot(w.x - Cam.pos[0], w.z - Cam.pos[2]); if (d < bd) { bd = d; best = w; } }
    this.nearGlow=best?.glow || 0;
    if (!best) return [0,0,0,-100];
    return [best.x,best.z,best.heading,-best.y];
  },
  shift(dx, dz) { this.impact[0]-=dx;this.impact[1]-=dz;this.list.forEach(w => { w.x -= dx; w.z -= dz; w.wp[0] -= dx; w.wp[1] -= dz;
    if (w.breath) { w.breath.p[0]-=dx; w.breath.p[2]-=dz; }
  }); }
};

export { Whales };
