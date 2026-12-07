/* ---------------- whales ---------------- */
const VS_BREATH = PREC + `
uniform mat4 uVP;
uniform vec3 uOrigin; uniform vec2 uCourse,uWind;
uniform float uAge,uFocal;
out float vAlpha,vPhase;
float hash(float k){return fract(sin(k*39.337+4.16)*3748.31);}
void main(){
  float id=float(gl_VertexID), phase=hash(id+.63), side=mod(id,2.)*2.-1.;
  float pair=floor(id*.5), birth=(pair+.42*hash(pair+.2))*1.62/72.;
  float t=clamp(uAge-birth,0.,3.9), pressure=1.-smoothstep(.62,1.64,birth);
  float rise=1.-exp(-1.75*t), roll=smoothstep(.18,1.55,t), spread=t*(.46+.17*t);
  vec2 crosswind=vec2(uCourse.y,-uCourse.x);
  // Paired nostrils feed a low, broad fan as the whale still travels through the sea.
  vec3 p=uOrigin;
  p.xz+=uCourse*(2.2*birth+.45*rise+side*(.065+.72*t)+(hash(id+8.)-.5)*spread);
  p.xz+=crosswind*((phase-.5)*spread*2.+side*(.10+.65*t));
  p.xz+=uWind*(.045*t+.095*t*t);
  p.y+=(2.35+1.95*pressure+.72*hash(id+3.))*rise+.23*t-.13*t*t;
  p.y+=.19*roll*sin(2.4*t+phase*6.28);
  vec4 clip=uVP*vec4(p,1.);
  gl_Position=clip;
  float diameter=.25+(.55+.61*phase)*t+(.31+.20*phase)*roll*t;
  gl_PointSize=clamp(diameter*uFocal/max(.3,clip.w),1.,90.);
  vAlpha=smoothstep(0.,.04,uAge-birth)*(1.-smoothstep(.60,3.25,t))
       *(.163+.066*phase)*(.61+.39*pressure);
  vPhase=phase*6.283+t*.77;
}`;
const FS_BREATH = PREC + `
in float vAlpha,vPhase; uniform vec3 uTint; out vec4 o;
void main(){
  vec2 p=gl_PointCoord*2.-1.;
  float radial=dot(p,p);
  float curl=sin(5.2*p.y+vPhase+1.1*sin(5.*p.x-vPhase));
  float eddy=.76+.24*curl*sin(6.5*p.x+.7*vPhase);
  float a=vAlpha*exp(-2.1*radial)*eddy*(1.-smoothstep(.50,1.,radial));
  o=vec4(uTint*a,a);
}`;
const Whales = {
  list: [], timer: 120, songT: 30, gyreIn:1.3, passes:0, nearGlow:0, impact:new Float32Array(4), impactStrength:0,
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
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 60;
      if (!this.list.length && W.storm < 0.55 && voyageRandom() < 0.15 + 0.6 * Weather.F.whale) { this.spawn(false); this.timer = 220 + voyageRandom() * 240; }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i]; w.t += dt; w.life += dt;
      const range=SeaRegions.metric(gyre,w.x+Waves.originX,w.z+Waves.originZ);
      w.glow=dark*(1-smooth(gyre.inner*gyre.inner,gyre.R*gyre.R,range*range));
      if (w.breath && (w.breath.age+=dt)>5.05) w.breath=null;
      const sw = Math.sin(w.life * 1.1);
      let yT = w.y, pT = 0, k = 1.2;
      w.fluke = sw * 0.25; w.bend = sw * 0.12;
      if (w.state === 'approach' || w.state === 'shallow') {
        yT = w.state === 'approach' ? -8 : (w.breach && w.surf >= 1 ? -9.5 : -4.5);
        const tgtH = Math.atan2(w.wp[0] - w.x, w.wp[1] - w.z);
        w.heading += clamp(angWrap(tgtH - w.heading), -0.15 * dt, 0.15 * dt);
        if (w.t > (w.state === 'approach' ? 14 : 11) || Math.hypot(w.x - Boat.x, w.z - Boat.z) < 90) {
          if (w.breach && w.surf >= 1 && w.y < -8) { w.state = 'breach'; w.t = 0; w.vy = 15.5; w.splashed = false; w.roll = 0; }
          else if (!(w.breach && w.surf >= 1)) { w.state = 'surface'; w.t = 0; w.blown = false; }
        }
      } else if (w.state === 'surface') {
        const fx=Math.sin(w.heading)*3.1, fz=Math.cos(w.heading)*3.1;
        const fore=Waves.height(w.x+fx,w.z+fz), aft=Waves.height(w.x-fx,w.z-fz), sea=.5*(fore+aft);
        if (w.t < 8.5) {
          const rollOver=smooth(2.5,7.8,w.t), arch=Math.sin(Math.PI*clamp((w.t-1.5)/7,0,1));
          yT=sea-.55+.14*arch; pT=.11-.19*rollOver+.5*Math.atan2(fore-aft,6.2); k=1.35;
          w.bend-=.24*arch;
        }
        else { yT = -3; pT = -0.32; k = 0.8; }
        if (w.t > 2.4 && !w.blown) { w.blown=true; this.startBreath(w,0); }
        if (w.t > 11) {
          w.surf++;
          if (w.surf >= w.surfMax) { w.state = 'fluke'; w.t = 0; }
          else { w.state = 'shallow'; w.t = 0; const f = [Math.sin(w.heading), Math.cos(w.heading)]; w.wp = [w.x + f[0] * 200 + (voyageRandom() - .5) * 120, w.z + f[1] * 200 + (voyageRandom() - .5) * 120]; }
        }
      } else if (w.state === 'fluke') {
        const e = smooth(0, 5, w.t);
        w.pitch = lerp(-0.25, -1.28, e); w.y = lerp(-1.4, -6.5, e * e); w.fluke = -0.2 * e; w.bend = 0.15 * e;
        if (w.t > 3.2 && w.t - dt <= 3.2) { const m = M4.xform(w.model, [0, 0, -8.5]); splash(m[0], m[2], 60, 3, 3, 1.4, 0.5); }
        if (w.t > 7) { w.state = 'deep'; w.t = 0; }
      } else if (w.state === 'deep') {
        yT = -30; pT = -0.3; k = 0.5; if (w.t > 25) { this.list.splice(i, 1); continue; }
      } else if (w.state === 'breach') {
        w.vy -= 9.81 * dt; w.y += w.vy * dt;
        w.pitch = clamp(Math.atan2(w.vy, 3.5), -1.3, 1.35);
        if (w.y > -6) w.roll = Math.min(w.roll + dt * 0.5, 0.55);
        w.fluke = Math.sin(w.t * 3) * 0.3;
        if (w.vy > 0 && w.y > -3 && !w.splashed) {
          w.splashed = true; splash(w.x, w.z, 320, 5, 4, 1.6, 0.35);
          if(w.glow>.01){this.impactStrength=.65*w.glow/dark;impact.set([w.x,w.z,0,.65*w.glow]);}
        }
        if (w.vy < 0 && w.y < -1 && w.splashed !== 2) {
          w.splashed = 2; const m = M4.xform(w.model, [0, 0, 2]);
          if(w.glow>.01){this.impactStrength=w.glow/dark;impact.set([m[0],m[2],0,w.glow]);}
          for (let j = 0; j < 900; j++) { const a = voyageRandom() * TAU, r = voyageRandom() * 7; Spray.emit([m[0] + Math.cos(a) * r, Waves.height(m[0], m[2]), m[2] + Math.sin(a) * r], [Math.cos(a) * 3.5, 4 + voyageRandom() * 11, Math.sin(a) * 3.5], 3, 2.4, j % 3 ? 0.9 : 0.35, 0.2 + voyageRandom() * 0.45); }
          if (Snd.ready) Snd.breach(...Snd.location(...m), -w.vy, w.roll);
        }
        if (w.y < -12) { w.state = 'deep'; w.t = 0; w.roll = 0; w.breach = false; }
      }
      if (w.state !== 'fluke' && w.state !== 'breach') { w.y += (yT - w.y) * (1 - Math.exp(-dt * k)); w.pitch += (pT - w.pitch) * (1 - Math.exp(-dt * 1.5)); w.roll *= Math.exp(-dt); }
      const spd = w.state === 'breach' ? 3.5 : w.spd;
      const ch = Math.cos(w.pitch);
      w.x += Math.sin(w.heading) * spd * ch * dt; w.z += Math.cos(w.heading) * spd * ch * dt;
      w.model = M4.trs([w.x, w.y, w.z], w.heading, -w.pitch, w.roll);
      if (Math.hypot(w.x - Boat.x, w.z - Boat.z) > 3000) this.list.splice(i, 1);
    }
    // song
    this.songT -= dt;
    if (this.songT <= 0) {
      this.songT = 9 + voyageRandom() * 16;
      const singer = this.list[0];
      if (Snd.ready && singer && (Sky.sunDir[1] < 0 || voyageRandom() < 0.5)) {
        Snd.song(...Snd.location(singer.x, singer.y, singer.z), singer);
      }
    }
  },
  startBreath(w,age) {
    const p=M4.xform(w.model,[0,.83,3.15]), course=[Math.sin(w.heading),Math.cos(w.heading)];
    p[0]-=course[0]*w.spd*age; p[2]-=course[1]*w.spd*age;
    p[1]=Math.max(p[1],Waves.height(p[0],p[2])+.08);
    w.breath={p,course,age};
    if (Snd.ready) Snd.blow(...Snd.location(...p), w.surf / w.surfMax);
  },
  drawBreaths(omit) {
    const P=PR.whaleBreath;
    for (const w of this.list) {
      const b=w.breath; if (!b || b===omit) continue;
      gl.useProgram(P.p); gl.bindVertexArray(emptyVAO);
      setU(P,'uVP',Cam.vp); setU(P,'uOrigin',b.p); setU(P,'uCourse',b.course);
      setU(P,'uAge',b.age); setU(P,'uFocal',RT.h/(2*Math.tan(.5*Cam.fov))); setU(P,'uWind',Boat.tw);
      const tint=add3(scale3(Sky.ambTop,1.24),scale3(add3(Sky.sunCol,Sky.moonCol),.32));
      setU(P,'uTint',tint); gl.drawArrays(gl.POINTS,0,144);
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
