import { Boat } from '../vessels/boat-state.js';
import { SeaRegions } from '../world/geography.js';
import { M4, TAU, add3, angWrap, clamp, lerp, scale3, smooth } from '../core/math.js';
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
import { Cabin, Snd } from '../voyage/aboard.js';
import { BLOWHOLE, FLUKES, SNOUT, TAIL, airborne, bendBody, bodyPoint, newBody, setSpine } from './whale-body.js';

/* ---------------- whales ---------------- */
const whaleSongRandom=sideRandom(0x5768616c);
const sprayRandom=sideRandom(0x94b10);
function quietSea(W) {
  return (1-smooth(3,5.15,W.wind))*(1-smooth(.65,1.7,Waves.Hs))*(1-smooth(.6,1.54,Boat.speed));
}
const GRAVITY=9.81;
// A humpback leaves the water at the speed she can swim, no more: the sea stops carrying her as she rises out of it.
const LEAP=8.7, LEAP_PITCH=1.14;
// The path of a surfacing: up through a long hump of water 4.5 s after she starts, and down again.
const CREST=4.5, HUMP=4.8, HUMP_LENGTH=11.5;
const humpSlope=s=>-2*s*HUMP/(HUMP_LENGTH*HUMP_LENGTH)*Math.exp(-(s*s)/(HUMP_LENGTH*HUMP_LENGTH));
// A sounding dive turns the same path down, as steep as she stands when the flukes leave the water.
const SOUNDING=1.24;
const soundingPitch=s=>-SOUNDING*smooth(0,10.5,s);

const Whales = {
  list: [], songT: 30, gyreIn:1.3, passes:0, nearGlow:0, impact:new Float32Array(4), impactStrength:0,
  // White water thrown up by a body, and the patches bodies leave on the sea: x, z, age by their own measure, size.
  bursts:[], wash:new Float32Array(24),
  newWhale(x,z,wp,breach,surfMax) {
    const w={ x,z,y:-8, heading:Math.atan2(wp[0]-x,wp[1]-z), spd:2.2, pitch:0, roll:0,
      state:'approach', t:0, wp, surf:0, surfMax, breach, blown:false, breath:null, vy:0, life:0, out:0, body:newBody() };
    this.pose(w);
    return w;
  },
  // The whale's place in the water, then her spine about it.
  pose(w,beat=.3) {
    const m=w.model=M4.trs([w.x,w.y,w.z],w.heading,-w.pitch,w.roll);
    if(w.scale && w.scale!==1) for(let j=0;j<12;j++)m[j]*=w.scale;
    setSpine(w.body,beat);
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
    w.y=Waves.height(x,z)-.95; w.pitch=.1;
    this.pose(w);
    this.startBreath(w,.55);
    this.list=this.list.filter(old=>!old.pass); this.list.push(w);
  },
  update(dt, W) {
    const gyre=SeaRegions.places[4], weight=SeaRegions.weights[4]||0;
    const dark=(1-smooth(-.13,.06,Sky.sunDir[1]))*(1-.78*Math.max(W.storm,.65*W.rain,.70*W.fogA));
    const impact=this.impact; this.dark=dark;
    if(impact[3]>0){impact[2]+=dt;impact[3]=this.impactStrength*dark*(1-smooth(.55,7.4,impact[2]));}
    for(let i=0;i<24;i+=4) if(this.wash[i+3]>0 && (this.wash[i+2]+=dt/Math.sqrt(this.wash[i+3]))>16) this.wash[i+3]=0;
    this.bursts=this.bursts.filter(b=>(b.age+=dt)<4.6);
    // The migrating whale crosses the ship's course. The surface encounter then
    // uses the same breathing, dive, ballistic breach and return as wild whales.
    if(weight<.035)this.gyreIn=1.3;
    else if(W.storm<.66 && (this.gyreIn-=dt*weight)<=0 && !this.list.length){
      const f=Boat.fwd(), n=this.passes++, side=n%2?-1:1, fore=25+3*Math.sin(n*4.19), across=side*(16+3*Math.sin(n));
      const x=Boat.x+f[0]*fore+f[1]*across,z=Boat.z+f[1]*fore-f[0]*across;
      const dx=.84*f[0]-.58*side*f[1],dz=.84*f[1]+.58*side*f[0];
      if([0,15,30,45,60,75,90].every(s=>Islands.heightAt(x+s*dx,z+s*dz)<-30)){
        const w=this.newWhale(x,z,[x+90*dx,z+90*dz],true,2);
        w.state='surface';w.t=4.4;w.y=Waves.height(x,z)-.72;w.gyre=true;
        this.pose(w);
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
      const {body}=w, heading=w.heading;
      let yT = w.y, pT = 0, k = 1.2, beat=.3, turn=0, raise=.3, sweep=.12, rate=2.4;
      let bend=()=>0;
      body.phase+=dt*(.75+.3*Math.min(w.spd,3));
      if (w.state === 'approach' || w.state === 'shallow') {
        yT = w.state === 'approach' ? -8 : (w.breach && w.surf >= 1 ? -11.5 : -4.5);
        const tgtH = Math.atan2(w.wp[0] - w.x, w.wp[1] - w.z);
        w.heading += clamp(angWrap(tgtH - w.heading), -0.15 * dt, 0.15 * dt);
        turn=clamp(angWrap(w.heading-heading)/Math.max(dt,1e-3),-.15,.15)*.24;
        const wait=w.state==='approach'?14:w.pod?w.interval-11:11;
        if (w.life >= (w.diveUntil ?? 0) && (w.t > wait || (!w.pod && Math.hypot(w.x - Boat.x, w.z - Boat.z) < 90))) {
          if (w.breach && w.surf >= 1 && w.y < -9.6) {
            w.state = 'breach'; w.t = 0; w.vy = 1.5; w.run = w.spd; w.roll = 0; w.leapt=w.landed=false; w.tumble=w.spin=0;
            w.side=sprayRandom()<.5?-1:1;
          }
          else if (!(w.breach && w.surf >= 1)) { w.state = 'surface'; w.t = 0; w.blown = false; }
        }
      } else if (w.state === 'surface') {
        const fx=Math.sin(w.heading)*3.1, fz=Math.cos(w.heading)*3.1, size=w.scale??1;
        const fore=Waves.height(w.x+fx,w.z+fz), aft=Waves.height(w.x-fx,w.z-fz), sea=.5*(fore+aft);
        // Her back follows the path her head made through the hump: the blowhole first, the dorsal, then the tail stock.
        const since=w.t-CREST, way=since*Math.max(w.spd,2.2), slope=Math.atan2(fore-aft,6.2);
        const path=s=>Math.atan(humpSlope(s));
        yT=sea+(-.72-HUMP*(1-Math.exp(-(since*since)/13)))*size;
        pT=path(way)+.5*slope; k=lerp(1.4,3.6,smooth(0,2.4,w.t));
        bend=z=>path(way+z*size)-path(way);
        beat=.17; raise=.12; rate=3.2;
        if (w.t > 2.4 && !w.blown) { w.blown=true; this.pose(w,beat); this.startBreath(w,0); }
        const last=w.surf+1>=w.surfMax, sounds=last && !w.slaps && w.pod?.species!=='blue';
        if (w.t > (sounds ? CREST+.7 : 11)) {
          w.surf++;
          if (last) {
            w.state=w.slaps?'slap':sounds?'fluke':'deep'; w.t=0; w.way=0; w.trim=w.pitch; w.fell=false;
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
        const lift=Math.sin(Math.PI*Math.min(1,w.t/1.75)), size=w.scale??1;
        w.pitch+=(-.10-.42*lift-w.pitch)*(1-Math.exp(-dt*4)); w.y+=(Waves.height(w.x,w.z)-1.75*size-w.y)*(1-Math.exp(-dt*4));
        const curl=.75*lift; bend=z=>z<1 ? -curl*((1-z)/9)**1.4 : 0;
        beat=0; raise=.5; rate=6;
        if(w.t>=1.64 && w.t-dt<1.64) {
          const [x,,z]=bodyPoint(w,FLUKES);
          splash(x,z,60,4,4,1.3,.3,null,sprayRandom);
          this.burst(x,z,w.heading+Math.PI/2,.42*size,3.4*size,1);
          if (Snd.ready) Snd.breach(...Snd.location(x,0,z),4);
        }
        if(w.t>=2.2){w.t=0; if(--w.slaps===0)w.state='deep';}
      } else if (w.state === 'fluke') {
        // The head goes down the path at once. The tail stock follows over the arched back, then straightens behind her
        // and the weight of the falling body draws the flukes up clear of the sea.
        const size=w.scale??1, pace=lerp(Math.max(w.spd,2.1),1.95,smooth(3,8,w.way));
        w.way+=pace*dt;
        const u=w.way/size, lag=lerp(1,.34,smooth(3.4,9,u)), down=soundingPitch(u);
        w.pitch=lerp(w.trim,down,smooth(0,1.6,u));
        w.y+=(pace*Math.sin(down)+.42*size*Math.cos(Math.min(u,7)*Math.PI/3.5)*(u<3.5?1:0))*dt;
        bend=z=>soundingPitch(u+(z<0?lag*z:z))-down;
        beat=.06*(1-smooth(2,5,u)); raise=-.1; rate=5;
        const [x,y,z]=bodyPoint(w,FLUKES), sea=Waves.height(x,z);
        if (y>sea+.3) {
          w.lifted=true;
          if (sprayRandom()<dt*70) this.drip(w,[(sprayRandom()-.5)*5*size,0,-7.7],.6);
        } else if (w.lifted && !w.fell && w.t>2) {
          w.fell=true;
          splash(x,z,26,2,2.4,1,.16,null,sprayRandom);
          this.burst(x,z,w.heading+Math.PI/2,.2*size,1.2*size,.5);
        }
        if (w.t > 9 || (w.fell && y<sea-3)) { w.state = 'deep'; w.t = 0; }
      } else if (w.state === 'deep') {
        yT = Math.min(w.y,-30); pT = -0.3; k = 0.5; if (w.t > 25) { this.list.splice(i, 1); continue; }
      } else if (w.state === 'breach') {
        ({beat,raise,sweep,rate,bend}=this.leap(w,dt));
        const size=w.scale??1;
        if (w.landed && w.y<-6.5*size) { w.state = w.pod?'shallow':'deep'; w.t = 0; w.roll = 0; w.breach = false; }
      }
      if (w.state !== 'fluke' && w.state !== 'breach' && w.state!=='slap') { w.y += (yT - w.y) * (1 - Math.exp(-dt * k)); w.pitch += (pT - w.pitch) * (1 - Math.exp(-dt * (w.state==='surface'?4:1.5))); w.roll *= Math.exp(-dt); }
      const spd = w.state === 'breach' ? w.run : w.state==='fluke' ? 2.1 : w.spd;
      const ch = w.state==='breach' ? 1 : Math.cos(w.pitch);
      w.x += Math.sin(w.heading) * spd * ch * dt; w.z += Math.cos(w.heading) * spd * ch * dt;
      const {fins}=body, ease=1-Math.exp(-dt*4), glide=.10*Math.sin(body.phase*.5);
      const roll=w.state==='breach' && w.leapt ? .22*w.side : 0;
      fins[0]+=(raise+glide+roll-fins[0])*ease; fins[1]+=(raise+glide-roll-fins[1])*ease;
      fins[2]+=(sweep-fins[2])*ease;
      bendBody(body,bend,turn,dt,rate);
      this.pose(w,beat);
      // Water sheets off the skin as it leaves the sea and thins out after.
      const above=airborne(w,Waves.height(w.x,w.z));
      body.run=above>w.out+1e-5 ? Math.min(1,body.run+dt*2.6) : body.run*Math.exp(-dt*.55);
      w.out=above;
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
  // A breach. She swims up at a slant and the sea stops bearing her as she leaves it, so she slows from the first metre,
  // hangs, and topples along the length still in the water. The turn she began below lands her on her side.
  leap(w,dt) {
    const size=w.scale??1, sea=Waves.height(w.x,w.z), out=airborne(w,sea);
    const before=w.vy;
    if (!w.leapt) {
      w.vy+=(LEAP*Math.sqrt(size)-w.vy)*(1-Math.exp(-dt*5));
      w.pitch+=(LEAP_PITCH-w.pitch)*(1-Math.exp(-dt*3));
      w.run=w.vy/Math.tan(Math.max(w.pitch,.5))*.72;
      w.y+=.5*(before+w.vy)*dt;
      if (out>.06) {
        w.leapt=true;
        const [x,,z]=bodyPoint(w,[0,0,SNOUT-2]);
        splash(x,z,120,6,3.2,1.5,.2,null,sprayRandom);
        this.burst(x,z,w.heading,.55*size,1.5*size,1.3);
        if (Snd.ready) Snd.whaleRise(x,Waves.height(x,z),z,size);
        this.phosphor(x,z,w.glow,.65);
      }
      return {beat:.42,raise:-.15,sweep:.55,rate:4,bend:z=>.012*z};
    }
    const falling=w.vy<0;
    // The tail still drives until a third of her is out.
    w.vy-=GRAVITY*Math.max(0,out-(w.landed ? .03 : .08))*dt;
    if (falling) w.vy*=Math.exp(-dt*(w.landed?2.1:.5)*(1-out));
    if (!w.landed) {
      w.tumble-=.92*Math.cos(w.pitch)*smooth(.34,.72,out)*dt;
      w.spin+=(.98*smooth(.12,.5,out)-w.spin)*(1-Math.exp(-dt*3));
      if (w.t-(w.wept??0)>.03 && out>.2) {
        w.wept=w.t;
        for (let n=0;n<5;n++) this.drip(w,[(sprayRandom()-.5)*2.4,-1.1,TAIL+3+sprayRandom()*11],1.5);
      }
      const [x,y,z]=bodyPoint(w,[0,0,2.5]);
      if (falling && y<Waves.height(x,z)+1.15*size) {
        w.landed=true; w.sunk=0;
        this.burst(x,z,w.heading,size,6.4*size,1);
        this.froth(x,z,size);
        this.phosphor(x,z,w.glow,1);
        for (let n=0;n<420;n++) {
          const a=sprayRandom()*TAU, r=4.5*Math.sqrt(sprayRandom()), across=Math.cos(a), along=Math.sin(a);
          const sx=Math.sin(w.heading), cx=Math.cos(w.heading), dx=cx*across+1.5*sx*along, dz=-sx*across+1.5*cx*along;
          const px=x+dx*r, pz=z+dz*r;
          Spray.emit([px,Waves.height(px,pz),pz],[dx*4.2,3+sprayRandom()*8.5,dz*4.2],3,2.1,n%4?1:.4,.025+sprayRandom()*.06,sprayRandom);
        }
        if (Snd.ready) Snd.breach(...Snd.location(x,0,z),-w.vy+4*size,w.roll);
      }
    } else {
      w.tumble*=Math.exp(-dt*3.2); w.pitch+=((w.sunk<2.6 ? -.05 : -.55)-w.pitch)*(1-Math.exp(-dt*.7));
      w.spin*=Math.exp(-dt*.9);
      // She lies stunned in her own froth, rises a little with the air still in her, then rolls down and away.
      w.sunk+=dt; w.vy+=(w.sunk<2.6 ? .55*(1-out) : -.75)*dt;
    }
    w.pitch+=w.tumble*dt; w.roll+=w.side*w.spin*dt;
    w.run*=Math.exp(-dt*(w.landed?1.1:.1));
    w.y+=.5*(before+w.vy)*dt;
    const flung=smooth(.3,.7,out);
    return {beat:.10,raise:lerp(.1,1.05,flung),sweep:lerp(.4,-.1,flung),rate:3,
      bend:falling ? z=>-.026*z : z=>.02*z};
  },
  burst(x,z,heading,size,length,lift) {
    this.bursts.push({p:[x,Waves.height(x,z),z],course:[Math.sin(heading),Math.cos(heading)],size,length,lift,age:0,seed:Math.floor(sprayRandom()*64)});
  },
  // The oldest patch gives way to a new one.
  froth(x,z,size) {
    const {wash}=this;
    let slot=0;
    for (let i=0;i<24 && wash[slot+3];i+=4) if (!wash[i+3] || wash[i+2]>wash[slot+2]) slot=i;
    // What a small body stirs up is lace from the start and soon gone.
    wash.set([x,z,9.5*(1-size),size],slot);
  },
  drip(w,at,spread) {
    const p=bodyPoint(w,at);
    if (p[1]>Waves.height(p[0],p[2])+.1) Spray.emit(p,[0,Math.min(0,.5*w.vy),0],spread*.4,1.1,1,.035+.05*sprayRandom(),sprayRandom);
  },
  // Disturbed plankton lights the water she breaks at night.
  phosphor(x,z,glow,strength) {
    if (glow<=.01) return;
    this.impactStrength=strength*glow/this.dark; this.impact.set([x,z,0,strength*glow]);
  },
  songBusy(w,range) {
    return Number.isFinite(w.songBusyUntil) && Snd.songStart(range) < w.songBusyUntil;
  },
  startBreath(w,age) {
    const p=bodyPoint(w,BLOWHOLE), course=[Math.sin(w.heading),Math.cos(w.heading)];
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
  // White water thrown by a leaving or landing body, drawn as torn sheets that fall back and the spray that hangs over them.
  drawBursts(light) {
    const P=PR.whaleSplash;
    for (const b of this.bursts) {
      setU(P,'uVP',Cam.vp); setU(P,'uOrigin',b.p); setU(P,'uCourse',b.course); setU(P,'uAge',b.age);
      setU(P,'uShape',[b.size,b.length,b.lift,b.seed]); setU(P,'uFocal',RT.h/(2*Math.tan(.5*Cam.fov)));
      setU(P,'uWind',Boat.tw); setU(P,'uTint',light); setU(P,'uFogCol',Sky.fogCol); setU(P,'uFogDen',Weather.cur.fog);
      drawPoints(P,fullscreen,State.blended,0,Math.round(600+600*Math.min(1,b.size)));
    }
  },
  // The nearest whale as the sea sees her from above: where, which way and how deep, then how steep, how long and how far
  // her fins are raised.
  shadow() {
    let best = null, bd = 1e9;
    for (const w of this.list) { const d = Math.hypot(w.x - Cam.pos[0], w.z - Cam.pos[2]); if (d < bd) { bd = d; best = w; } }
    this.nearGlow=best?.glow || 0;
    if (!best) return {place:[0,0,0,-100],pose:[1,0,1,0]};
    return {place:[best.x,best.z,best.heading,-best.y],
      pose:[Math.cos(best.pitch),Math.sin(best.pitch),best.scale??1,Math.abs(Math.cos(best.roll))]};
  },
  shift(dx, dz) { this.impact[0]-=dx;this.impact[1]-=dz;
    for (let i=0;i<24;i+=4) { this.wash[i]-=dx; this.wash[i+1]-=dz; }
    for (const b of this.bursts) { b.p[0]-=dx; b.p[2]-=dz; }
    this.list.forEach(w => { w.x -= dx; w.z -= dz; w.wp[0] -= dx; w.wp[1] -= dz;
    if (w.breath) { w.breath.p[0]-=dx; w.breath.p[2]-=dz; }
  }); }
};

export { Whales };
