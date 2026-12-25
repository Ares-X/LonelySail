import { Boat } from '../vessels/boat-state.js';
import { inView, TAU, add3, angWrap, clamp, cross3, mix3, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { coastMaterial } from '../shaders/vessels.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { splash } from '../vessels/sailing.js';
import { Fish, Soup } from './flying-fish.js';
import { Schools } from './schools.js';
import { RT } from '../render/targets.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { sideRandom, voyageRandom } from '../core/voyage-seed.js';
import { Snd } from '../voyage/aboard.js';

/* ---------------- seabirds ---------------- */
const BIRD_MAX = 80, CLOSE_BIRDS = 26, CLOSE_TRIS = 238;
// A suppressed call must not change the random stream used by flight and fishing.
const soaringRandom=mulberry32(0x534f4152);
const birdSoundRandom = sideRandom(0x25a9f348);
// Opportunistic tern dives and their spray are visual, not voyage draws.
const ternDiveRandom = mulberry32(0x5445524e);
const ternSprayRandom = mulberry32(0x54535052);
// Every bird near the eye has a neck, curved airfoils and dark primaries that survive a bank.
// Positions are fractions of half-span in the bird's moving frame.
const ALBATROSS={white:[.86,.85,.79],grey:[.72,.71,.68],primary:[.21,.20,.19],gold:[.66,.51,.33]};
function buildGlidingBird(mesh, point, halfSpan, flap, wrist, t, {white,grey,primary,gold}=ALBATROSS) {
  const at=(fore,side,up)=>point(fore*halfSpan,side*halfSpan,up*halfSpan);
  const origin=point(0,0,0);
  const normal=(fore,side,up)=>norm3(point(fore,side,up).map((v,i)=>v-origin[i]));
  const profile=[[-.37,.022,.020,.012],[-.26,.070,.058,.013],[-.10,.104,.095,0],
    [.05,.114,.102,.006],[.16,.086,.084,.036],[.23,.066,.068,.079],[.286,.072,.073,.096],[.342,.046,.045,.091]];
  let prev=null, prevN=null;
  for (let i=0;i<profile.length;i++) {
    const [x,ry,rz,h]=profile[i], a=profile[Math.max(0,i-1)], b=profile[Math.min(profile.length-1,i+1)];
    const ring=[], ringN=[];
    for (let j=0;j<10;j++) {
      const angle=j*TAU/10, c=Math.cos(angle), s=Math.sin(angle);
      ring.push(at(x,ry*c,h+rz*s)); ringN.push(normal(-((b[1]-a[1])*c*c+(b[2]-a[2])*s*s+(b[3]-a[3])*s)/(b[0]-a[0]),c,s));
    }
    if (prev) for (let j=0;j<10;j++) {
      const k=(j+1)%10;
      mesh.tri(prev[j],ring[j],ring[k],white,[prevN[j],ringN[j],ringN[k]]);
      mesh.tri(prev[j],ring[k],prev[k],white,[prevN[j],ringN[k],prevN[k]]);
    }
    prev=ring;prevN=ringN;
  }
  const bill=at(.425,0,.075);
  for (let j=0;j<10;j++) mesh.tri(prev[j],bill,prev[(j+1)%10],gold);
  mesh.tri(at(-.22,.045,.024),at(-.52,.098,.022),at(-.49,0,.022),grey);
  mesh.tri(at(-.22,.045,.024),at(-.49,0,.022),at(-.22,-.045,.024),grey);
  mesh.tri(at(-.22,-.045,.024),at(-.49,0,.022),at(-.52,-.098,.022),grey);
  const cuts=[[.045,.13,-.23],[.18,.157,-.217],[.31,.173,-.191],[.43,.16,-.174],[.54,.127,-.165],
    [.65,.078,-.17],[.74,.026,-.181],[.82,-.031,-.193],[.90,-.106,-.202],[.96,-.166,-.207],[1,-.216,-.219]];
  for (const side of [-1,1]) {
    // Washout bends progressively through the wrist. The outer vanes move with air load.
    const twist=wrist*.63+side*.062*Math.sin(t*1.3+.8)+.053*Math.sin(t*1.8);
    let last=null,lastN=null,z=.023,across=0,prior=0;
    for (const [q,front,back] of cuts) {
      const angle=flap+twist*smooth(.25,.9,q);
      const dq=q-prior; across+=dq*Math.cos(angle); z+=dq*Math.sin(angle); prior=q;
      const arch=.11*(front-back), ridge=.64*front+.36*back;
      const row=[at(front,across*side,z),at(ridge,across*side,z+arch),at(back,across*side,z-.015*(1-q))];
      const norm=[normal(.40,-side*Math.sin(angle),Math.cos(angle)),normal(.035,-side*Math.sin(angle),Math.cos(angle)),
        normal(-.12,-side*Math.sin(angle),Math.cos(angle))];
      if (last) for (let j=0;j<2;j++) {
        const col=mix3(grey,primary,smooth(.66,.98,q-.055*j));
        mesh.tri(last[j],row[j],last[j+1],col,[lastN[j],norm[j],lastN[j+1]]);
        mesh.tri(last[j+1],row[j],row[j+1],col,[lastN[j+1],norm[j],norm[j+1]]);
      }
      if (last && q>=.74 && q<1) {
        const length=(1-q)*.25+.026;
        const tip=at(back-length,side*(across+.065),z-.021+Math.sin(angle)*.065);
        mesh.tri(last[2],row[2],tip,mix3(grey,primary,.28+.65*smooth(.70,.98,q)),[lastN[2],norm[2],norm[2]]);
      }
      last=row;lastN=norm;
    }
  }
}
const Birds = {
  list: [], soup: null, albaT: 60, vT: 50, flocked: new Set(), callT: 3,
  init() { this.soup = new Soup(BIRD_MAX*20+CLOSE_BIRDS*CLOSE_TRIS,coastMaterial.flightFeathers); },
  add(o,random=voyageRandom) { if (this.list.length >= BIRD_MAX) return null; const b = Object.assign({ ph: random() * TAU, bank: 0, t: 0, flapK: 0, glide: 0 }, o); this.list.push(b); return b; },
  soarAcrossSwell(){
    const [fx,fz]=Boat.fwd();
    for(const [along,across,height] of [[21,-38,5],[14,-46,4],[29,-18,8]]){
      const x=Boat.x+fx*along+fz*across,z=Boat.z+fz*along-fx*across;
      this.add({kind:'alba',mode:'line',p:[x,Waves.height(x,z)+height,z],
        v:[10*fz,0,-10*fx],span:3.3,spd:10,life:20,
        cBody:[.88,.89,.86],cWing:[.068,.074,.084]},soaringRandom);
    }
  },
  spawnAlbatross() {
    const f = Boat.fwd(), s = voyageRandom() < 0.5 ? 1 : -1;
    this.add({ kind: 'alba', mode: 'escort', p: [Boat.x - f[0] * 260 + f[1] * s * 90, 18, Boat.z - f[1] * 260 - f[0] * s * 90], v: [f[0] * 11, 0, f[1] * 11],
      span: 3.3, spd: 11, rad: 35 + voyageRandom() * 40, ang: voyageRandom() * TAU, dirn: voyageRandom() < 0.5 ? 1 : -1, life: 110 + voyageRandom() * 90,
      cBody: [0.82, 0.82, 0.8], cWing: [0.09, 0.08, 0.08] });
  },
  spawnFlock(I) {
    const cx = I.x - Waves.originX, cz = I.z - Waves.originZ, n = 7 + Math.floor(voyageRandom() * 12);
    const top = I.type === 2 ? 25 : Math.min(I.H * 0.7 + 25, 160);
    for (let i = 0; i < n; i++) {
      const a = voyageRandom() * TAU, rr = I.R * (0.4 + voyageRandom() * 0.5), alt = 20 + voyageRandom() * top;
      this.add({ kind: 'gull', mode: 'circle', island: I.id, c: [cx, cz], rad: rr, alt, ang: a, dirn: voyageRandom() < 0.7 ? 1 : -1, p: [cx + Math.cos(a) * rr, alt, cz + Math.sin(a) * rr], v: [0, 0, 0],
        span: 1.25, spd: 7 + voyageRandom() * 2, life: 1e9, cBody: [0.8, 0.8, 0.8], cWing: [0.55, 0.56, 0.58] });
    }
  },
  spawnV() {
    const a = voyageRandom() * TAU, d = 50 + voyageRandom() * 150, dir = [Math.cos(a + 1.57), Math.sin(a + 1.57)];
    const c = [Boat.x + Math.cos(a)*d - dir[0]*230, Boat.z + Math.sin(a)*d - dir[1]*230], alt = 15 + voyageRandom()*25;
    const n = 7 + Math.floor(voyageRandom() * 6);
    for (let i = 0; i < n; i++) {
      const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      const fore = -row*3.5 + voyageRandom()*2, across = side*(row*3.2 + voyageRandom()*1.4);
      this.add({ kind: 'goose', mode: 'line', p: [c[0]+dir[0]*fore+dir[1]*across,alt+voyageRandom()*1.8,c[1]+dir[1]*fore-dir[0]*across],
        v: [dir[0]*13, 0, dir[1]*13], span: 1.6, spd: 13, life: 90, cBody: [.31,.29,.25], cWing: [.24,.23,.21] });
    }
  },
  makeRoom(slots,coloniesOnly=false) {
    const limit=BIRD_MAX-slots;
    if(this.list.length<=limit)return;
    const [x,y,z]=coloniesOnly?[Boat.x,Boat.y,Boat.z]:Cam.pos;
    const range=b=>Math.hypot(b.p[0]-x,b.p[1]-y,b.p[2]-z);
    // Island colonies can fill every slot before departure. Leave nearby birds and active hunts alone.
    const candidates=coloniesOnly ? this.list.filter(b=>b.mode==='circle' && range(b)>650) : this.list;
    candidates.sort((a,b)=>range(a)-range(b));
    if(!coloniesOnly){this.list.length=limit;return;}
    while(this.list.length>limit && candidates.length)this.list.splice(this.list.indexOf(candidates.pop()),1);
  },
  morningPass() {
    // Start at the moment a local flock crosses the sail. From here each bird flies in world space.
    const slots = 9, cam = Cam.pos, fv = Cam.dir, view = Cam.view;
    const right = [view[0],view[4],view[8]], up = [view[1],view[5],view[9]];
    const tan = Math.tan(Cam.fov*.5), width = tan*RT.w/RT.h;
    this.list = this.list.filter(b => !b.pass);
    this.makeRoom(slots);
    for (let i=0;i<slots;i++) {
      const near = i===0, n = i-1, span = near?3.3:1.44+.13*Math.sin(i*4.17);
      // An albatross banks out across the bow. Gulls coming upwind behind
      // it reach the ship in succession, each at its natural flight speed.
      const lowPair=n===4 || n===5;
      const depth = near ? 26 : 38+8.6*n+(n===4?4:0);
      const x = near ? -.36 : -.59+.015*n+.040*Math.sin(n*2.9)+(n===4?.15:0);
      const y = near ? .50 : (lowPair?.008:.10)+.027*Math.cos(n*2.5);
      const p = cam.map((v,k)=>v+depth*(fv[k]+right[k]*x*width+up[k]*y*tan));
      const along = near?7.7:-7.1, cross = near?5.3:3.4;
      this.add({ pass:true, lowPass:lowPair, kind:near?'alba':'gull', mode:'line', span, p, v:[along*fv[0]+cross*right[0],0,along*fv[2]+cross*right[2]],
        spd:Math.hypot(along,cross), ph:i*2.399, bank:near?.56:(lowPair?.57:.30)*Math.cos(i*2), flapK:near?.03:.52+.24*Math.sin(i),
        life:near?16:35, cBody:[.85,.83,.74], cWing:near?[.55,.54,.51]:[.66,.66,.66] });
    }
  },
  spawnHunters(sc,encounter) {
    const {random=voyageRandom,approach=165}=encounter || {};
    // Gannets from miles around stack up over a party of big hunters.
    const party=!!sc.party, n=party ? 24 : sc.whale ? 20 : 3+Math.floor(random()*4);
    if(encounter || party)this.makeRoom(n,true);
    const first=this.list.length;
    for (let i = 0; i < n; i++) {
      const a=random()*TAU;
      this.add({kind:'tern',mode:'hunt',school:sc,rad:(party?5:10)+random()*15,alt:(sc.whale || party?5:10)+random()*10,ang:a,dirn:random()<.5?1:-1,
        p:[sc.x+Math.cos(a)*approach,30,sc.z+Math.sin(a)*approach],v:[0,0,0],span:party?1.75:sc.whale?1.34:.95,spd:9,life:sc.life,
        leadHunter:i===0,dive:0,divePoint:null,cBody:[.85,.85,.85],cWing:party?[.36,.36,.37]:sc.whale?[.21,.24,.27]:[.7,.7,.72]},random);
    }
    return this.list.slice(first);
  },
  update(dt, W) {
    const day = Sky.sunDir[1] > -0.02, sy = Sky.sunDir[1];
    // The westerlies carry small parties low across the crests.
    this.nextSoar=Math.max(0,(this.nextSoar||0)-dt);
    if(day && W.westerly>.6 && W.storm<.65 && !this.nextSoar && !this.list.some(b=>b.kind==='alba')){
      this.soarAcrossSwell();
      this.nextSoar=48;
    }
    // albatross companion in open ocean
    this.albaT -= dt;
    if (this.albaT <= 0) { this.albaT = 140 + voyageRandom() * 200; if (day && W.storm < 0.7 && Islands.nearestShore(Boat.x, Boat.z).d > 2500 && !this.list.some(b => b.kind === 'alba')) this.spawnAlbatross(); }
    // skeins of birds at dawn / dusk
    this.vT -= dt;
    if (this.vT <= 0) { this.vT = 90 + voyageRandom() * 160; if (sy > -0.06 && sy < 0.3 && W.storm < 0.4 && voyageRandom() < 0.7) this.spawnV(); }
    // colonies over islands
    for (const I of Islands.active) {
      const d = Math.hypot(I.x - Weather.absX(), I.z - Weather.absZ()) - I.R;
      if (d < 3500 && !I.outerSkerry && !this.flocked.has(I.id) && day) { this.flocked.add(I.id); this.spawnFlock(I); }
    }
    const ax = Weather.absX(), az = Weather.absZ();
    for (const id of [...this.flocked]) {
      const I = Islands.active.find(island => island.id === id);
      if (!I || Math.hypot(I.x - ax, I.z - az) - I.R > 6000) { this.flocked.delete(id); this.list = this.list.filter(b => b.island !== id); }
    }
    // update
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i]; b.t += dt; b.life -= dt;
      let tgt = null, spd = b.spd;
      if (b.mode === 'escort') {
        b.ang += b.dirn * spd / b.rad * dt * 0.8;
        const alt = 6 + 9 * (0.5 + 0.5 * Math.sin(b.t * 0.21)) + Math.sin(b.ang * 2) * 3;
        const fo = Boat.fwd();
        tgt = [Boat.x + fo[0] * 25 + Math.cos(b.ang) * b.rad, Math.max(alt, Waves.height(b.p[0], b.p[2]) + 3), Boat.z + fo[1] * 25 + Math.sin(b.ang) * b.rad];
        if (b.life < 0) b.mode = 'leave';
      } else if (b.mode === 'leave') {
        const dx = b.p[0] - Boat.x, dz = b.p[2] - Boat.z, l = Math.hypot(dx, dz) || 1;
        tgt = [b.p[0] + dx / l * 100, b.p[1] + 8, b.p[2] + dz / l * 100];
        if (l > 1800) { this.list.splice(i, 1); continue; }
      } else if (b.mode === 'circle') {
        b.ang += b.dirn * spd / b.rad * dt;
        b.alt += Math.sin(b.t * 0.3 + b.ph) * dt * 2;
        tgt = [b.c[0] + Math.cos(b.ang) * b.rad, b.alt, b.c[1] + Math.sin(b.ang) * b.rad];
      } else if (b.mode === 'line') {
        if (b.kind==='alba') {
          // Briefly ride up the wind and then level out through the pass.
          const bank=.46*Math.cos(.82*b.t+.12)+.13*Math.cos(.31*b.t);
          b.bank+=(bank-b.bank)*-Math.expm1(-1.8*dt);
          const turn=-Math.tan(b.bank)*2.5/b.spd*dt, c=Math.cos(turn), s=Math.sin(turn);
          const vx=b.v[0]; b.v[0]=vx*c+b.v[2]*s; b.v[2]=b.v[2]*c-vx*s;
          const clearance=Waves.height(b.p[0]+.55*b.v[0],b.p[2]+.55*b.v[2])+2.1-b.p[1];
          b.v[1]+=(Math.max(clearance*2,.55*Math.cos(.72*b.t)-.38)-b.v[1])*-Math.expm1(-1.3*dt);
        } else b.v[1]=Math.sin(b.t+b.ph)*.3;
        b.p=add3(b.p,scale3(b.v,dt));
        if (b.life < 0) { this.list.splice(i, 1); continue; }
      } else if (b.mode === 'hunt') {
        const sc = b.school;
        if (b.life < 0 || (sc.whale ? sc.whale.state==='deep' : !Schools.list.includes(sc))) { b.mode='leave'; b.life=0; b.school=null; continue; }
        if (b.dive > 0) {
          const offset=b.divePoint;
          b.dive-=dt; spd=16;
          tgt=[sc.x+(offset?.dx ?? Math.cos(b.ang)*sc.R*.5),-1,sc.z+(offset?.dz ?? Math.sin(b.ang)*sc.R*.5)];
          const h = Waves.height(b.p[0], b.p[2]);
          if (b.p[1] < h+.2) {
            const [x,,z]=b.p;
            if (Islands.heightAt(x,z)<-.4) {
              splash(x,z,12,2.5,.5,.6,.3,sc,ternSprayRandom);
              Fish.surfaceRing(x,z,Math.sin(b.ang),Math.cos(b.ang),true,sc.seed,1.7,sc.schoolId);
            }
            b.dive=0; b.p[1]=h+.3; b.v[1]=4;
          }
        } else {
          b.ang += b.dirn * spd / b.rad * dt;
          tgt = [sc.x + Math.cos(b.ang) * b.rad, b.alt, sc.z + Math.sin(b.ang) * b.rad];
          const sign=sc.feedingSign;
          if (b.leadHunter && sign && b.lastFeedingWindow!==sign.window && sc.t-sign.time<3 &&
              Math.hypot(b.p[0]-sc.x,b.p[2]-sc.z)<29) {
            b.lastFeedingWindow=sign.window;
            b.dive=3.2; b.divePoint=sign;
          } else if (ternDiveRandom()<dt*.09) { b.dive=2; b.divePoint=null; }
        }
      }
      if (tgt) {
        const dv = [tgt[0] - b.p[0], tgt[1] - b.p[1], tgt[2] - b.p[2]], l = Math.hypot(...dv) || 1;
        const want = scale3(dv, Math.min(spd, l * 0.8 + 2) / l);
        const k = 1 - Math.exp(-dt * (b.kind === 'alba' ? 0.7 : 1.6));
        const nv = mix3(b.v, want, k);
        const h0 = Math.atan2(b.v[0], b.v[2]), h1 = Math.atan2(nv[0], nv[2]);
        b.bank += (clamp(angWrap(h1 - h0) / dt * 0.5, -1.1, 1.1) - b.bank) * (1 - Math.exp(-dt * 3));
        b.v = nv; b.p = add3(b.p, scale3(b.v, dt));
      }
      // flapping: albatross glides, others flap in bouts
      const climb = b.v[1];
      const wantFlap = b.kind === 'alba' ? (climb > 1 ? 1 : 0) : b.kind === 'goose' ? 1 : (Math.sin(b.t * 0.7 + b.ph) > -0.2 || climb > 0.5 ? 1 : 0);
      b.flapK += (wantFlap - b.flapK) * (1 - Math.exp(-dt * 2));
      b.ph += dt * (b.kind === 'alba' ? 5 : b.kind === 'goose' ? 6.5 : 8) * (0.3 + 0.7 * b.flapK);
    }
    // calls
    this.callT -= dt;
    if (this.callT <= 0) {
      this.callT = 2 + birdSoundRandom() * 5;
      // Daytime colonies can remain aloft after dusk; do not schedule new calls
      // in deep night. Leave existing short phrases and the visible birds alone.
      if (Snd.ready && sy > -.10) {
        let calling = null, distance = 0, best = Infinity;
        for (const bird of this.list) {
          if (bird.kind === 'alba') continue;
          const d = Math.hypot(bird.p[0]-Cam.pos[0], bird.p[1]-Cam.pos[1], bird.p[2]-Cam.pos[2]);
          if (d >= 220) continue;
          // Near birds carry, but neighbours in a flock can answer from their own bearing.
          const score = d*(.75+.5*birdSoundRandom())*(bird === this.lastCaller ? 1.6 : 1);
          if (score < best) { calling = bird; distance = d; best = score; }
        }
        this.lastCaller = calling;
        if (calling) Snd.gull(1-distance/240, Snd.location(...calling.p)[1], calling.kind, calling, birdSoundRandom);
      }
    }
  },
  build(vp, mirrorVP) {
    if (this.drawTime===S.simT && this.drawView===vp && this.drawList===this.list &&
        this.drawListLength===this.list.length) return;
    const soup = this.soup;
    soup.begin();
    let closeBirds=0;
    for (const b of this.list) {
      const [x,y,z]=b.p, span=b.span;
      const detailed=closeBirds<CLOSE_BIRDS && Math.hypot(x-Cam.pos[0],y-Cam.pos[1],z-Cam.pos[2])<(b.kind==='alba' ? 115 : 80);
      // Preserve the original detail budget and order across camera turns.
      if (detailed) closeBirds++;
      // Include flexed wing tips and birds visible only in the reflection.
      const radius=.75*span;
      if (!inView(vp,x,z,radius,radius,y) && !inView(mirrorVP,x,z,radius,radius,y)) continue;
      const f = norm3(b.v[0] || b.v[2] ? b.v : [1, 0, 0]);
      let r = norm3(cross3(f, [0, 1, 0])); let u = cross3(r, f);
      const cb = Math.cos(b.bank), sb = Math.sin(b.bank);
      const r2 = add3(scale3(r, cb), scale3(u, sb)), u2 = add3(scale3(u, cb), scale3(r, -sb)); r = r2; u = u2;
      const P = (a, c, d) => [x + f[0]*a + r[0]*c + u[0]*d, y + f[1]*a + r[1]*c + u[1]*d, z + f[2]*a + r[2]*c + u[2]*d];
      const fl=Math.sin(b.ph)*.75*b.flapK+(1-b.flapK)*.25, fl2=Math.sin(b.ph-.6)*.95*b.flapK+(1-b.flapK)*-.77;
      const L = span * 0.5;
      if (detailed) {
        // Coast birds are stouter than an albatross and carry a broader wing for their span.
        const coast=b.kind!=='alba', point=coast?(fore,side,up)=>P(fore*1.19,side,up*1.12):P;
        const coat=coast ? {white:b.cBody,grey:b.cWing,primary:scale3(b.cWing,.25),gold:[.59,.44,.23]} : ALBATROSS;
        buildGlidingBird(soup,point,L,fl+.048*Math.sin(b.t*1.45+.2),fl2,b.t,coat); continue;
      }
      const nose=P(L*.35,0,L*.07), tail=P(-L*.41,0,0), top=P(.04*L,0,.115*L), belly=P(.03*L,0,-.085*L);
      const left=P(.03*L,-.079*L,0), right=P(.03*L,.079*L,0);
      for (const [a,z] of [[left,top],[top,right],[right,belly],[belly,left]]) {
        soup.tri(nose,a,z,b.cBody); soup.tri(tail,z,a,b.cBody);
      }
      soup.tri(nose,P(.29*L,.044*L,.023*L),P(.48*L,0,.035*L),[.59,.44,.23]);
      soup.tri(tail, P(-L*.55,L*.125,.025*L), P(-L*.55,-L*.125,.025*L), b.cWing);
      for (const sd of [1, -1]) {
        const w1 = L * 0.45, w2 = L * 0.55;
        const e = P(0.0, sd * w1 * Math.cos(fl), w1 * Math.sin(fl));
        const tipOff = [sd * w2 * Math.cos(fl + fl2 * 0.6), w2 * Math.sin(fl + fl2 * 0.6)];
        const tip = add3(e, add3(scale3(r, tipOff[0]), add3(scale3(u, tipOff[1]), scale3(f, -L * 0.18))));
        const sf=P(L*.12,sd*L*.05,0), sbk=P(-L*.18,sd*L*.05,0);
        const ef=add3(e,scale3(f,L*.14)), eb=add3(e,scale3(f,-L*.14));
        const wrist=add3(scale3(ef,.49),scale3(tip,.51)), trailing=add3(scale3(eb,.58),scale3(tip,.42));
        soup.tri(sf,ef,sbk,b.cWing); soup.tri(sbk,ef,eb,b.cWing);
        soup.tri(ef,wrist,eb,b.cWing); soup.tri(eb,wrist,trailing,b.cWing);
        soup.tri(wrist,tip,trailing,[.075,.072,.069]);
      }
    }
    soup.end();
    this.drawTime=S.simT;
    this.drawView=vp;
    this.drawList=this.list;
    this.drawListLength=this.list.length;
  },
  shift(dx, dz) { this.list.forEach(b => { b.p[0] -= dx; b.p[2] -= dz; if (b.c) { b.c[0] -= dx; b.c[1] -= dz; } }); }
};

export { Birds };
