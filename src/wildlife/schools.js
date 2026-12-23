import sceneLabels from '../core/scene-identifiers.js';
import { Boat } from '../vessels/boat-state.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { State, beginPass, bindBlock, draw, endPass, generateMips, makeBuffer, makeMesh, makeTarget, makeTexture, setU, textureView, trilinear, updateBuffer as writeBuffer } from '../render/gpu.js';
import { TAU, angWrap, clamp, lerp, mix3, mulberry32, scale3, smooth } from '../core/math.js';
import { PR } from '../render/programs.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { splash } from '../vessels/sailing.js';
import { Fish } from './flying-fish.js';
import { Birds } from './seabirds.js';
import { Cam } from '../voyage/camera.js';
import { S } from '../voyage/state.js';
import { voyageRandom } from '../core/voyage-seed.js';
import { writeSubmergedSchoolMotion } from './submerged-school-motion.js';
import { workedWaterNear, Fishing, FishingVisual, feedingCell, feedingTurn, fishingGroundAt, permitsShoalFeedingSign, schoolProfile, FishingEcology } from '../voyage/aboard.js';

/* ---------------- lantern jelly bloom ---------------- */
// Each patch samples a submerged animal through its own piece of moving water.
// The same seeded colony is present if the ship turns back or returns by another route.
// A 5×5 grid of points the bell is drawn on, and one instance per animal: head and life, eight floats each.
const jellyMesh=(()=>{
  const points=[], indices=[];
  for(let z=0;z<5;z++)for(let x=0;x<5;x++){
    points.push(x*.5-1,z*.5-1);
    if(x<4&&z<4){const k=z*5+x;indices.push(k,k+5,k+1,k+1,k+5,k+6);}
  }
  return makeMesh([{loc:0,size:2,data:new Float32Array(points)}],new Uint16Array(indices),[{loc:1,size:4},{loc:2,size:4}]);
})();
const LanternJellies = {
  cells:[], cx:NaN, cz:NaN, spacing:15,
  // A seven-by-seven neighborhood with at most four animals per cell.
  poses:new Float32Array(49*4*8), uploadedPoses:[],
  populate(gx,gz,area){
    this.cells.length=0;this.cx=gx;this.cz=gz;
    for(let z=gz-3;z<=gz+3;z++)for(let x=gx-3;x<=gx+3;x++){
      const r=mulberry32(Math.imul(x,78233)^Math.imul(z,191891)^548725);
      const ax=(x+.19+.40*r())*this.spacing,az=(z+.42+.40*r())*this.spacing;
      const n=2+Math.floor(3*r());
      for(let i=0;i<n;i++){
        const dx=ax+(r()-.5)*7.6,dz=az+(r()-.5)*7.6;
        const reach=SeaRegions.metric(area,area.x+dx,area.z+dz);
        const edge=1-smooth(area.inner*area.inner,area.R*area.R,reach*reach);
        const pose=[dx,dz,(.49+.52*r())*(i?.80:1.18),.14+.44*r(),TAU*r(),1.78+.92*r(),0,edge];
        if(edge>.015 && Islands.chartDepth(area.x+dx,area.z+dz)<-2.5)this.cells.push(pose);
      }
    }
  },
  draw(W){
    if(!SeaRegions.weights[4])return;
    const area=SeaRegions.places[4];
    const ox=Globe.dx(area.x-Waves.originX),oz=area.z-Waves.originZ, x=Boat.x-ox,z=Boat.z-oz;
    const ix=Math.floor(x/this.spacing),iz=Math.floor(z/this.spacing);
    if(ix!==this.cx||iz!==this.cz)this.populate(ix,iz,area);
    // A pose is fixed for its cell: only a change in draw membership rewrites the CPU copy of the instances.
    let n=0;
    for(const pose of this.cells){
      if(Math.hypot(pose[0]-x,pose[1]-z)>=50)continue;
      if(this.uploadedPoses[n]!==pose){
        this.uploadedPoses[n]=pose;
        this.poses.set(pose,8*n);
      }
      n++;
    }
    this.uploadedPoses.length=n;
    if(!n)return;
    const P=PR.jellies;Waves.bind(P);setU(P,'uVP',Cam.vp);setU(P,'uEye',Cam.pos);
    setU(P,'uTime',S.simT);setU(P,'uOffset',[ox,oz]);setU(P,'uAmbient',Sky.ambTop);setU(P,'uSunlight',Sky.sunCol);
    setU(P,'uVis',[1-smooth(-.13,.08,Sky.sunDir[1]),1-.76*Math.max(W.storm,.70*W.rain,.70*W.fogA)]);
    draw(P,jellyMesh,State.blended,0,jellyMesh.count,n,{data:this.poses,length:8*n});
  }
};

/* ---------------- fish schools (bait balls) ---------------- */
// Night swimmers belong to world-space shoals. Sample their continuous swim
// paths at earlier simulation times to recover each animal's own phosphor trail.
// A streak of swimmer: its two ends (reach), then width, energy, kind and phase (mark); one instance each, six corners.
const swimmerMesh=makeMesh([],null,[{loc:0,size:4},{loc:1,size:4}]);
const StarTide = {
  span:92, spacing:23, size:768, visible:0, stamp:-1, count:0, cx:0, cz:0,
  positions:new Float32Array(49*6*11*8), boatHistory:[],
  sampleBoat(){
    const recent=this.boatHistory;
    if(!SeaRegions.weights[2]){recent.length=0;return;}
    const x=Weather.absX(),z=Weather.absZ(),t=S.simT;
    if(recent.length && Math.hypot(x-recent[0].x,z-recent[0].z)>40) recent.length=0;
    if(!recent.length || t-recent[0].t>=.24){
      recent.unshift({x,z,t});
      if(recent.length>20) recent.pop();
    }
  },
  init(){
    this.tex=makeTexture({label:sceneLabels['star-trail'],size:[this.size,this.size],format:'rgba8unorm',mips:true,target:true,filter:trilinear});
    this.target=makeTarget({color:[textureView(this.tex)]});
  },
  mark(ax,az,bx,bz,width,energy,kind,phase){
    const p=this.positions, i=this.count++*8;
    p[i]=ax; p[i+1]=az; p[i+2]=bx; p[i+3]=bz;
    p[i+4]=width; p[i+5]=energy; p[i+6]=kind; p[i+7]=phase;
  },
  school(ix,iz,t){
    const seed=Math.imul(ix,73856093)^Math.imul(iz,19349663)^7246;
    const rand=mulberry32(seed), anchorX=(ix+.66+.68*rand())*this.spacing-this.cx, anchorZ=(iz+.66+.68*rand())*this.spacing-this.cz;
    if(Math.max(Math.abs(anchorX),Math.abs(anchorZ))>this.span*.5+13) return;
    const phase=rand()*TAU, yaw=rand()*TAU, ux=Math.cos(yaw), uz=Math.sin(yaw);
    const radius=3.5+rand()*6, aspect=.46+rand()*.41, rate=(rand()<.5?-1:1)*(.24+rand()*.18);
    const rays=rand()<.33, count=3+Math.floor(rand()*4);
    for(let n=0;n<count;n++){
      const lag=n*(rays?.51:.39)+(rand()-.5)*.17, r=radius*(.68+.59*rand()), lane=(rand()-.5)*(rays?3.6:2.7);
      const fin=rand()*TAU, len=rays?1.43+1.04*rand():.92+.70*rand();
      const life=2.30+1.82*rand(), brightness=.57+.40*rand();
      let headX=0,headZ=0,nextX=0,nextZ=0, boatIndex=0;
      for(let j=0;j<=10;j++){
        const age=j/10, time=t-age*life, turn=phase+time*rate-lag+.35*Math.sin(time*.16+phase);
        const forward=r*Math.cos(turn)+2.15*Math.sin(time*.117+fin*.15);
        const side=r*aspect*Math.sin(turn)+lane+.54*Math.sin(time*.83+fin)+1.4*Math.sin(time*.19+phase);
        let x=anchorX+ux*forward-uz*side, z=anchorZ+uz*forward+ux*side;
        // The school parts around the passing hull. Apply its historical
        // position to old samples so turning now cannot bend a shed trail.
        const past=this.boatHistory;
        if(past.length){
          while(boatIndex+1<past.length && past[boatIndex+1].t>=time) boatIndex++;
          const a=past[boatIndex],b=past[boatIndex+1]||a;
          const k=clamp((a.t-time)/Math.max(.001,a.t-b.t),0,1);
          const dx=x-(lerp(a.x,b.x,k)-this.cx),dz=z-(lerp(a.z,b.z,k)-this.cz);
          const radius=3.2+Boat.ship.beam*.60, gap=Math.hypot(dx,dz);
          if(gap<radius){
            const flight=(radius-gap)*smooth(radius,.28*radius,gap)/Math.max(.08,gap);
            x+=dx*flight; z+=dz*flight;
          }
        }
        if(j===0){headX=x;headZ=z;}
        else{
          const width=(rays?.31:.23)*(.72+1.55*age);
          this.mark(x,z,nextX,nextZ,width,age-.1,0,fin);
          if(j===1){
            const dx=headX-x,dz=headZ-z,k=len/Math.max(.001,Math.hypot(dx,dz));
            this.mark(headX-dx*k*.53,headZ-dz*k*.53,headX+dx*k*.47,headZ+dz*k*.47,
              (rays?.52:.29)*len,brightness, rays?2:1,t*(rays?2.1:6.4)+fin);
          }
        }
        nextX=x; nextZ=z;
      }
    }
  },
  update(W){
    this.visible=Sky.night*(1-smooth(.13,.63,W.storm))*(1-.88*smooth(.12,.8,W.fogA))*
      (1-.75*W.rain)*(1-.62*smooth(.53,.95,W.cloud));
    if(SeaRegions.weights[2]*this.visible<.001){this.visible=0;this.count=0;this.stamp=-1;return;}
    if(!this.tex) this.init();
    const t=S.simT, x=Weather.absX(), z=Weather.absZ();
    if(Math.floor(t*30)===Math.floor(this.stamp*30) && Math.abs(x-this.cx)<2 && Math.abs(z-this.cz)<2) return;
    this.stamp=t;this.count=0;
    const step=this.span/this.size;
    this.cx=Math.round(x/step)*step;this.cz=Math.round(z/step)*step;
    const gx=Math.floor(x/this.spacing-.5),gz=Math.floor(z/this.spacing-.5);
    for(let iz=gz-3;iz<=gz+3;iz++) for(let ix=gx-3;ix<=gx+3;ix++) this.school(ix,iz,t);
    beginPass(this.target,{clear:[0,0,0,0],label:sceneLabels['star-trail']});
    setU(PR.nightSwimmers,'uScale',2/this.span);
    draw(PR.nightSwimmers,swimmerMesh,State.additive,0,6,this.count,{data:this.positions,length:this.count*8});
    endPass();
    generateMips(this.tex,sceneLabels['star-trail-mips']);
  }
};

const Schools = {
  list: [], timer: 18, u: new Float32Array(24), poses: new Float32Array((60*2+6*2)*4), surfacing: [],
  bindPoses(ocean) {
    this.buffer=makeBuffer(this.poses,'uniform');
    bindBlock(ocean,'SchoolPoses',this.buffer);
  },
  visiblePose(s,angling) {
    const source=s.source || s, track=source.visibleScatter;
    if (!track || source.k<.01) return s;
    const age=S.simT-track.at;
    if (age<0 || age>=13) return s;
    // Both owners sample the old scatter from the same unshifted track.
    const sample=(x,z,t)=>{
      const drift=Fishing.scatterOffset(t), px=x+track.dx*drift, pz=z+track.dz*drift;
      return Fishing.overWater({x:px,z:pz}) ? [px,pz] : [x,z];
    };
    const ox=Waves.originX, oz=Waves.originZ;
    const ax=angling?Globe.xNear(source.x+ox,s.anchorX):s.x+ox, az=source.z+oz;
    const [x,z]=sample(ax,az,age);
    let vx=source.vx,vz=source.vz;
    if (track.step>0) {
      const [bx,bz]=sample(Globe.xNear(track.previousX+ox,ax),track.previousZ+oz,age-track.step);
      vx=(x-bx)/track.step; vz=(z-bz)/track.step;
    }
    return {...s,source,x:angling?x:x-ox,z:angling?z:z-oz,heading:source.heading,vx,vz,scatter:{...track,age}};
  },
  roamingProfile(x,z,random) {
    const gx=x+Waves.originX,gz=z+Waves.originZ;
    const ground=fishingGroundAt({x:gx,z:gz}).id;
    const profile=schoolProfile(ground,feedingCell(Math.floor(gx),Math.floor(gz)),random()<.43);
    return {...profile,course:profile.heading,schoolId:FishingEcology.roamingId(gx,gz)};
  },
  // A party of hunters holds bait against the top of a worked water, with
  // terns over it, for as long as those fish are feeding.
  gatherHunters() {
    const water=workedWaterNear(Weather.absX(),Weather.absZ());
    if (!water) return false;
    const {id,dx,dz,hunter:predator}=water, x=Boat.x+dx, z=Boat.z+dz;
    if (water.feeding && this.list.length<3 && Math.hypot(dx,dz)>70 && S.simT>=(this.partyRest.get(id) ?? 0) &&
        !this.list.some(s=>s.party===id)) {
      const s={...schoolProfile(water.ground,water.seed,true),predator,formation:'ball',count:10,party:id,x,z,R:11,
        cruise:.32,weave:.35,vx:0,vz:0,life:900,t:0,k:0,schoolId:FishingEcology.roamingId(x+Waves.originX,z+Waves.originZ)};
      this.list.push(s);
      Birds.spawnHunters(s);
    }
    return true;
  },
  // The bait scatters and the birds drift off once one of the party is hooked.
  breakParty(s,rest) {
    if (!s?.party) return;
    this.partyRest.set(s.party,S.simT+rest);
    s.life=Math.min(s.life,s.t+45);
  },
  partyRest:new Map(),
  leap:null,
  // One hunter at a time drives up through the bait and clears the water.
  leapHunter(s,dt) {
    // The bait showers away from whatever is under it.
    const tick=Math.floor(s.t/.42);
    if (s.k>.3 && s.boatAlarm<.42 && tick!==Math.floor((s.t-dt)/.42)) {
      const random=mulberry32(Math.imul(tick,0x9e3779b1)^Math.floor(s.seed*1e6)), a=random()*TAU, r=s.R*.42*Math.sqrt(random());
      splash(s.x+r*Math.cos(a),s.z+r*Math.sin(a),6+Math.floor(6*random()),.9+random(),.8,.5,.055,s,random);
    }
    const period=9.4, clock=s.t+s.seed*1.7, turn=Math.floor(clock/period), age=clock-turn*period, air=1.12;
    if (s.k<.3 || s.boatAlarm>.42 || age>air+.12) return;
    const random=mulberry32(Math.imul(turn+1,0x5bd1e995)^Math.floor(s.seed*1e6));
    const species=s.predator, length=lerp(species.length[0],species.length[1],.12+.5*random());
    const round=random()*TAU, yaw=round+1.2+.7*random(), speed=5.4, high=.62*length+.35;
    const x0=s.x+2.6*Math.sin(round), z0=s.z+2.6*Math.cos(round), u=clamp(age/air,0,1);
    const run=speed*(age-air*.5), x=x0+Math.sin(yaw)*run, z=z0+Math.cos(yaw)*run;
    if (Islands.heightAt(x,z)>-1.5) return;
    const y=Waves.height(x0,z0)-.22*length+4*high*u*(1-u);
    this.leap={species,p:[x,y,z],yaw,pitch:-Math.atan2(4*high*(1-2*u)/air,speed),roll:.5*(random()-.5),length,
      swim:S.t*16,amplitude:.17,visualSeed:turn};
    const before=age-dt;
    if (before<.06 && age>=.06 || before<air && age>=air) {
      const entry=age>=air;
      splash(x,z,entry?26:12,entry?1.9:1.2,.35*length,.62,.075,s,mulberry32(turn*2+Number(entry)));
      Fish.surfaceRing(x,z,Math.sin(yaw),Math.cos(yaw),1,S.simT,entry?2.1:1.3,s.schoolId);
    }
  },
  update(dt, W) {
    this.timer -= dt; this.leap=null;
    const day = Sky.sunDir[1] > 0.02;
    if (!this.gatherHunters() && this.timer <= 0) {
      this.timer = 24 + voyageRandom() * 42;
      if (this.list.length < 3 && W.storm < .67 && voyageRandom() < (day || W.bio>.4 ? .72 : .36)+.18*W.warm) {
        const f = Boat.fwd(), a = (voyageRandom() - 0.5) * 2.2, d = 32 + voyageRandom() * 96;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dir = [f[0] * ca - f[1] * sa, f[1] * ca + f[0] * sa];
        const sc = { x: Boat.x + dir[0] * d, z: Boat.z + dir[1] * d, R: 9 + voyageRandom() * 14,
          cruise:.28+.35*voyageRandom(), weave:.18+.27*voyageRandom(), vx:0, vz:0, life:140+voyageRandom()*120, t:0, k:0 };
        if (Islands.heightAt(sc.x,sc.z)<-.38 && Object.assign(sc,this.roamingProfile(sc.x,sc.z,voyageRandom)).species) {
          this.list.push(sc);
          if (day && voyageRandom()<.7) Birds.spawnHunters(sc);
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]; s.t += dt;
      if (s.visibleScatter) {
        if (S.simT-s.visibleScatter.at>=13) s.visibleScatter=null;
        else if (dt>0) {
          s.visibleScatter.previousX=s.x; s.visibleScatter.previousZ=s.z;
          s.visibleScatter.step=dt;
        }
      }
      if(s.species){
        // Steer away from the nearest point on the moving hull and its approaching bow.
        const dx=s.x-Boat.x,dz=s.z-Boat.z,bx=Math.sin(Boat.heading),bz=Math.cos(Boat.heading);
        const half=Boat.ship.length*.5, ahead=clamp(dx*bx+dz*bz,-half+Math.min(0,Boat.u*1.5),half+Math.max(0,Boat.u*1.5));
        const awayX=dx-bx*ahead,awayZ=dz-bz*ahead;
        const beam=Boat.ship.beam*.5+Boat.ship.hullOffset, way=Math.hypot(Boat.u,Boat.v);
        const alarm=(1-smooth(beam+.8,beam+4.4+Math.min(4.,way),Math.hypot(awayX,awayZ)))*(.10+.90*smooth(.25,2.5,way));
        s.boatAlarm=lerp(s.boatAlarm||0,alarm,-Math.expm1(-dt*(alarm>(s.boatAlarm||0)?2.2:.55)));
        s.course??=s.heading;
        let course=s.course+(s.weave??.30)*Math.sin(s.t*.14+s.seed)+.18*Math.sin(s.t*.073);
        // A shoal nearing a bank turns seaward while it still has room to turn.
        if(Islands.heightAt(s.x+2.4*Math.sin(course),s.z+2.4*Math.cos(course))>-.50){
          const left=course-1.5,right=course+1.5;
          s.course=Islands.heightAt(s.x+3*Math.sin(left),s.z+3*Math.cos(left))
                  <Islands.heightAt(s.x+3*Math.sin(right),s.z+3*Math.cos(right))?left:right;
          course=s.course;
        }
        const escape=Math.hypot(awayX,awayZ)>.08?Math.atan2(awayX,awayZ):Boat.heading+Math.PI*.5;
        course+=angWrap(escape-course)*s.boatAlarm;
        s.trailHeading??=s.heading;
        s.turnRate=clamp(angWrap(course-s.heading)*1.4,-1.1,1.1);
        s.heading+=s.turnRate*dt;
        s.trailRate=angWrap(s.heading-s.trailHeading)*.86;
        s.trailHeading+=s.trailRate*dt;
        const speed=(s.cruise??.45)*(.89+.11*Math.sin(s.t*.44+s.seed))*(1+1.9*s.boatAlarm);
        s.vx=speed*Math.sin(s.heading); s.vz=speed*Math.cos(s.heading);
      }
      const nx=s.x+s.vx*dt,nz=s.z+s.vz*dt;
      if (Islands.heightAt(nx,nz)<-.38) { s.x=nx; s.z=nz; }
      else { s.vx=0; s.vz=0; }
      s.k = smooth(0, 8, s.t) * smooth(s.life, s.life - 10, s.t);
      const range=Math.hypot(s.x-Boat.x,s.z-Boat.z);
      if (s.t>s.life || range>2500) { this.list.splice(i,1); continue; }
      if (!s.species || s.k<=.06) continue;
      const survey=Fishing.shoals.find(near=>near.source===s);
      const track=survey && this.surfaceTracks.get(survey);
      const sampled=track?.time===S.t;
      let contacts=sampled?track.contacts:0;
      // During flight and on touchdown the rod has not yet sampled this visible group.
      const casting=Fishing.phase==='cast' || Fishing.phase==='wait' && Fishing.age===0;
      if (!survey || (!sampled && casting)) {
        // Near the boat, actual fins and bodies generate the short contacts.
        // Mid-distance shoals leave wider swirls without simulating every fin.
        const nearView=range<48 || Math.hypot(s.x-Cam.pos[0],s.z-Cam.pos[2])<48;
        if (nearView) contacts=survey ? this.waterContacts(survey,dt,true,survey,true) :
          this.waterContacts(s,dt,false,this.visiblePose(s,false));
      }
      this.feedingSigns(s,W,range,contacts);
      if (s.predator?.shape==='tuna' && range<190 && dt>0) this.leapHunter(s,dt);
    }
  },
  feedingSigns(s,W,range,contacts=0) {
    if (!s.schoolId || s.k<.25) return;
    const period=8.6+.40*s.seed;
    const window=Math.floor((s.t-5+s.seed*.52)/period);
    if (window<0 || window===s.lastFeedingWindow) return;
    s.lastFeedingWindow=window;
    if (range<19 || range>145 || W.storm>.72 || s.boatAlarm>.42) return;
    if (!permitsShoalFeedingSign(s.species,{x:s.x+Waves.originX,z:s.z+Waves.originZ},W)) return;
    const directionX=Math.sin(s.heading),directionZ=Math.cos(s.heading);
    const radius=clamp(s.R*.40,2.6,4.5);
    const first=(Math.floor(s.seed*97)+window*3)%s.count;
    let sampled=0;
    for (let i=0;i<s.count && sampled<2;i++) {
      const member=(first+i)%s.count;
      const fish=feedingTurn(s,member,S.t,radius);
      if (fish.depth>Math.max(.12,.56*fish.length) || Islands.heightAt(fish.x,fish.z)>-.40) continue;
      // A true shoulder crossing has already marked this member in this simulation step.
      if (!(contacts & (1<<member)))
        Fish.surfaceRing(fish.x,fish.z,directionX,directionZ,2,s.seed+i,2.2,s.schoolId);
      // The daytime mark also guides the lead seabird; a night ripple does not.
      if (!sampled && Sky.sunDir[1]>=-.055)
        s.feedingSign={window,time:s.t,dx:fish.x-s.x,dz:fish.z-s.z};
      sampled++;
    }
  },
  surfaceTracks:new WeakMap(),
  waterContacts(s,dt,angling,shown=s,ambient=!angling) {
    if(dt<=0 || !s.species) return 0;
    let track=this.surfaceTracks.get(s);
    // Opening the tackle, changing school owners and unpausing start with a
    // fresh sample. A gap in observations is not a strike on the surface.
    if(!track || Math.abs(S.t-track.time-dt)>.001) {
      track={time:S.t,points:[]};this.surfaceTracks.set(s,track);
    }
    track.time=S.t;
    const shape=s.species.shape,form=FishingVisual.forms[shape]||FishingVisual.forms.silver;
    const radius=angling?s.radius:clamp(s.R*.40,2.6,4.5);
    // Sample the crown of the shoulder at the fish mesh's +.055 body station.
    // The body is scaled to include the long snout on needlefish.
    let fore=.055, high=.99*form[1]+(shape==='mahi'?.034:.014)*.997+.008*(1-fore);
    if(shape==='needle') {fore=(fore-.065)/1.15;high/=1.15;}
    let contacts=0;
    for(let i=0;i<s.count;i++) {
      const turn=feedingTurn(shown,i,S.t,radius),length=turn.length;
      const bend=turn.amplitude*(.26-fore)**2*Math.sin(turn.swim-8*fore);
      const side=bend*Math.cos(turn.roll)-high*Math.sin(turn.roll);
      const up=bend*Math.sin(turn.roll)+high*Math.cos(turn.roll);
      const along=fore*Math.cos(turn.pitch)+up*Math.sin(turn.pitch);
      const dx=Math.sin(turn.yaw),dz=Math.cos(turn.yaw);
      const cx=turn.x-(angling?Waves.originX:0), cz=turn.z-(angling?Waves.originZ:0);
      const x=cx+length*(along*dx+side*dz), z=cz+length*(along*dz-side*dx);
      let gap=length*(up*Math.cos(turn.pitch)-fore*Math.sin(turn.pitch))-turn.depth;
      // Away from the film, this sub-body-length offset cannot cross a crest.
      if(Math.abs(gap)<length*.27) gap+=Waves.height(cx,cz)-Waves.height(x,z);
      const gx=x+Waves.originX,gz=z+Waves.originZ,prev=track.points[i];
      if(prev && (gap>=0)!==(prev.gap>=0)) {
        const speed=Math.abs(gap-prev.gap)/dt, entry=gap<0;
        const since=gap/(gap-prev.gap);
        const hitX=x-since*Globe.dx(gx-prev.x),hitZ=z-since*(gz-prev.z);
        const mark=angling && !ambient && (!s.rise || S.simT-s.rise.at>2.4);
        if (mark) s.rise={x:hitX+Waves.originX,z:hitZ+Waves.originZ,at:S.simT,length,entry};
        Fish.surfaceRing(hitX,hitZ,dx,dz,entry,s.seed+i,mark?1.45:clamp(.34+.66*length,.40,.91),s.schoolId);
        contacts|=1<<i;
        if(entry && speed>.12) {
          const effort=clamp(speed,.12,1.4);
          // Ambient contacts can be enabled by the camera: keep their spray off the voyage RNG.
          const sprayRandom=ambient?mulberry32(Math.floor(s.seed*0x10000000)^Math.imul(i+1,0x9e3779b1)^Math.round(S.t*1000)):undefined;
          splash(hitX,hitZ,2+Math.ceil(effort*2),.28+.67*effort,
            .08+.16*length,.26+.12*effort,.026+.036*effort,s.source||s,sprayRandom);
        }
      }
      if(prev) {prev.x=gx;prev.z=gz;prev.gap=gap;}
      else track.points[i]={x:gx,z:gz,gap};
    }
    track.contacts=contacts;
    return contacts;
  },
  prepareUniforms() {
    this.u.fill(0);
    this.surfacing.length=0;
    const string=FishingVisual.risingString();
    this.survey=string.length ? [] : Fishing.shoals;
    if (!this.list.length && !this.survey.length && !string.length) return;
    this.poses.fill(0);
    const write=(s,group,angling)=>{
      if (!s.species || (!angling && s.k<.01)) return;
      s=this.visiblePose(s,angling);
      const originX=angling?Waves.originX:0, originZ=angling?Waves.originZ:0;
      const radius=angling?s.radius:clamp(s.R*.40,2.6,4.5);
      const flank=FishingVisual.color(s.species.color);
      const form=FishingVisual.forms[s.species.shape] || FishingVisual.forms.silver;
      this.poses.set([...flank,form[0]],(120+group)*4);
      this.poses.set([...FishingVisual.color(s.species.belly),form[1]],(126+group)*4);
      const visibility=angling ? s.source?.k ?? 1 : s.k;
      const near=angling?visibility:visibility*(1-smooth(16,32,Math.hypot(s.x-Boat.x,s.z-Boat.z)));
      const source=s.source||s;
      let extent=0;
      for(let i=0;i<s.count;i++){
        const turn=feedingTurn(s,i,S.t,radius),x=turn.x-originX,z=turn.z-originZ;
        const length=turn.length, slot=group*10+i;
        this.poses.set([x,z,turn.yaw,length*Math.cos(turn.pitch)],slot*4);
        extent=Math.max(extent,Math.hypot(turn.x-s.x,turn.z-s.z)+1.5*length+3.3*Math.max(0,turn.depth));
        // A deep body is visible through refraction. Submit geometry when its fins
        // or pitched nose can actually cross the film near the viewer.
        const surfaceDepth=(Math.max(form[1],form[2])+.5*Math.abs(Math.sin(turn.pitch)))*length+.04;
        writeSubmergedSchoolMotion(this.poses,(60+slot)*4,turn,s.species.id,source,surfaceDepth,S.t);
        if(near>.01 && turn.depth<surfaceDepth){
          const water=Waves.height(x,z), y=water-turn.depth;
          this.surfacing.push({species:s.species,x,y,z,water,length,turn});
        }
      }
      this.u.set([s.x-originX,s.z-originZ,extent,visibility],group*4);
    };
    this.list.forEach((s,i)=>{if (!this.survey.some(p=>p.source===s)) write(s,i,false);});
    this.survey.forEach((s,i)=>{if (!s.source || this.list.includes(s.source)) write(s,3+i,true);});
    string.forEach(({fish:{species,length},p:[x,y,z],yaw,pitch,roll,swim},i)=>{
      const group=3+i, slot=group*10, depth=Waves.height(x,z)-y, pale=.7*Fishing.floated;
      const form=FishingVisual.forms[species.shape] || FishingVisual.forms.silver, belly=scale3(FishingVisual.color(species.belly),1+2*pale);
      this.poses.set([...mix3(FishingVisual.color(species.color),belly,pale),form[0]],(120+group)*4);
      this.poses.set([...belly,form[1]],(126+group)*4);
      this.poses.set([x,z,yaw,length*Math.cos(pitch)],slot*4);
      this.poses.set([depth,roll,swim,.10],(60+slot)*4);
      // A white belly carries up from several metres down, where a school's dark backs are already lost.
      this.u.set([x,z,1.5*length+3.3*depth,4.5*smooth(16,8,depth)],group*4);
    });
    writeBuffer(this.buffer,this.poses);
  },
  shift(dx, dz) { this.list.forEach(s => { s.x -= dx; s.z -= dz; }); }
};

export { LanternJellies, Schools, StarTide };
