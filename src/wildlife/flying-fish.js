import { Boat } from '../vessels/boat-state.js';
import { gl } from '../render/context.js';
import { SeaRegions } from '../world/geography.js';
import { TAU, lerp, mulberry32, norm3, smooth } from '../core/math.js';
import { makeVAO, sceneProgram, setU } from '../render/webgl.js';
import { PREC } from '../shaders/sky.js';
import { OCEAN_UNI } from '../shaders/ocean.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Spray } from '../vessels/sailing.js';
import { Snd } from '../audio/soundscape.js';
import { Cam } from '../voyage/camera.js';
import { voyageRandom } from '../core/voyage-seed.js';

/* dynamic triangle soup drawn with the boat shader */
class Soup {
  constructor(maxTris, mat) {
    const n = maxTris * 3; this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.C = new Float32Array(n * 3); this.k = 0; this.count = 0;
    this.mesh = makeVAO([{ loc: 0, size: 3, data: this.P, usage: gl.DYNAMIC_DRAW }, { loc: 1, size: 3, data: this.N, usage: gl.DYNAMIC_DRAW },
    { loc: 2, size: 3, data: this.C, usage: gl.DYNAMIC_DRAW }, { loc: 3, size: 1, data: new Float32Array(n).fill(mat) }]);
  }
  begin() { this.k = 0; }
  tri(a, b, c, col, normals) {
    if ((this.k + 3) * 3 > this.P.length) return;
    let flat;
    if (!normals) {
      const bx=b[0]-a[0], by=b[1]-a[1], bz=b[2]-a[2];
      const cx=c[0]-a[0], cy=c[1]-a[1], cz=c[2]-a[2];
      flat=norm3([by*cz-bz*cy,bz*cx-bx*cz,bx*cy-by*cx]);
    }
    // Each flock is rebuilt every frame. Writing each triplet directly avoids
    // nine bulk TypedArray.set calls for every three-vertex triangle.
    let offset=this.k*3;
    for (let i=0;i<3;i++,offset+=3) {
      const p=i===0?a:i===1?b:c, n=normals ? normals[i] : flat;
      this.P[offset]=p[0]; this.P[offset+1]=p[1]; this.P[offset+2]=p[2];
      this.N[offset]=n[0]; this.N[offset+1]=n[1]; this.N[offset+2]=n[2];
      this.C[offset]=col[0]; this.C[offset+1]=col[1]; this.C[offset+2]=col[2];
    }
    this.k+=3;
  }
  end() {
    this.count = this.k; if (!this.k) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.P, 0, this.k * 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.N, 0, this.k * 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.mesh.bufs[2]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.C, 0, this.k * 3);
  }
}

/* ---------------- flying fish ---------------- */
const FISH_LIMIT=56, FISH_RINGS=44;
const Fish = {
  list:[], rings:[], passIn:.40, passes:0, count:0,
  poses:new Float32Array(FISH_LIMIT*12), contacts:new Float32Array(FISH_RINGS*8),
  init() {
    // Build the animal once. Paired pectorals open into a long, rayed fan;
    // the smaller pelvic fans and deep lower tail fork remain visible in silhouette.
    const B=new MeshBuilder(), body=[], colors=[];
    const stations=[[-.25,.012,.017],[-.17,.026,.032],[-.07,.042,.049],[.069,.050,.057],[.154,.043,.047],[.222,.025,.031],[.249,.008,.012]];
    for(const [z,w,h] of stations) {
      const ring=[], color=[];
      for(let i=0;i<=12;i++) {
        const a=TAU*i/12,y=Math.cos(a);
        ring.push([Math.sin(a)*w,y*h,z]);
        color.push(y>.45?[.040,.24,.29]:y>.12?[.13,.49,.54]:y>-.22?[.69,.87,.86]:[.82,.83,.77]);
      }
      body.push(ring); colors.push(color);
    }
    B.grid(body,colors,0);
    const fin=(a,b,c,color)=>B.tri(a,b,c,color,1);
    for(const side of [-1,1]){
      const anchor=[side*.036,.016,.083], heel=[side*.035,.006,-.076];
      const border=[[.156,.042,.041],[.246,.051,-.004],[.326,.038,-.104],[.300,.029,-.139],[.239,.020,-.158],[.170,.015,-.149],[.091,.010,-.112]]
        .map(([x,y,z])=>[side*x,y,z]);
      const fan=[anchor,...border,heel];
      for(let i=1;i<fan.length-1;i++){
        fin(anchor,fan[i],fan[i+1],i===1?[.27,.44,.48]:[.15+.030*i,.29+.036*i,.35+.038*i]);
        if(i<6){
          const ray=fan[i],cap=lerp(.004,.0018,i/6);
          fin(anchor,ray,[ray[0],ray[1]+.0008,ray[2]-cap],[.79,.88,.83]);
        }
      }
      fin([side*.025,-.015,-.085],[side*.137,.003,-.199],[side*.068,-.013,-.183],[.36,.62,.65]);
      const eye=[side*.044,.016,.149];
      B.tri([eye[0],eye[1]+.009,eye[2]], [side*.046,eye[1]-.007,eye[2]+.009],
        [side*.048,eye[1]-.006,eye[2]-.009],[.012,.032,.03],0);
    }
    fin([0,.018,-.224],[0,.093,-.320],[0,.004,-.281],[.22,.44,.47]);
    fin([0,-.011,-.224],[0,-.114,-.344],[0,.003,-.277],[.25,.45,.49]);
    this.mesh=B.build();
    this.shader=sceneProgram(PREC+`
      layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec3 aC;layout(location=3) in float aFin;
      layout(location=4) in vec4 aPose;layout(location=5) in vec4 aForward;layout(location=6) in vec4 aBank;
      uniform mat4 uVP;out vec3 vP,vN,vC;out float vFin;
      void main(){
        vec3 fore=aForward.xyz,side=normalize(vec3(fore.z,0.,-fore.x)),up=cross(fore,side);
        mat3 axes=mat3(side*aBank.y+up*aBank.x,up*aBank.y-side*aBank.x,fore);
        vec3 p=vec3(aP.x,aP.y,1.12*aP.z),normal=aN;
        if(aFin>.5 && abs(p.x)>.024){
          float w=abs(p.x);p.x*=aForward.w;p.z-=w*(1.-aForward.w)*.88;
          p.y+=w*aBank.z;normal.x-=sign(aP.x)*aBank.z*normal.y;
        }
        vP=aPose.xyz+axes*p*aPose.w;vN=axes*normal;
        float tip=aFin*smoothstep(.18,.32,abs(aP.x));vC=aC*aBank.w*mix(vec3(1.),vec3(.40,.53,.61),tip);vFin=aFin;
        gl_Position=uVP*vec4(vP,1.);
      }`,PREC+`
      uniform vec3 uEye,uSun,uDirect,uAmbient,uMoon,uMoonlight,uFog;uniform float uDensity,uMirrorPass;
      in vec3 vP,vN,vC;in float vFin;out vec4 o;
      void main(){
        if(uMirrorPass>.5 && vP.y<0.)discard;
        vec3 V=normalize(uEye-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;
        float edge=(1.-max(0.,dot(N,V)))*(1.-max(0.,dot(N,V)));
        float sun=max(0.,dot(N,uSun))+.25*vFin*max(0.,-dot(N,uSun));
        float glint=pow(max(0.,dot(N,normalize(V+uSun))),mix(18.,42.,vFin));
        float glintMoon=pow(max(0.,dot(N,normalize(V+uMoon))),22.);
        vec3 col=vC*(uAmbient*(.68+.47*edge)+uDirect*(.054+.43*sun)+uMoonlight*(.14+.60*abs(dot(N,uMoon))));
        col+=(.08+.37*vFin)*glint*uDirect+uMoonlight*.63*glintMoon;
        float haze=1.-exp(-uDensity*length(vP-uEye));o=vec4(mix(col,uFog,haze),1.);
      }`,'flying fish');
    this.instances=this.instanceBuffer(this.mesh.vao,this.poses,4,3);
    const points=[],indices=[];
    for(let z=0;z<=8;z++)for(let x=0;x<=8;x++){
      points.push((x-4)/4,(z-4)/4);
      if(x<8 && z<8){const i=z*9+x;indices.push(i,i+1,i+9,i+9,i+1,i+10);}
    }
    this.ringMesh=makeVAO([{loc:0,size:2,data:new Float32Array(points)}],new Uint16Array(indices));
    this.ringMesh.count=indices.length;
    this.ringInstances=this.instanceBuffer(this.ringMesh.vao,this.contacts,1,2);
    this.ringShader=sceneProgram(PREC+OCEAN_UNI+`
      layout(location=0) in vec2 aGrid;layout(location=1) in vec4 aSource;layout(location=2) in vec4 aDir;
      uniform mat4 uVP;out vec2 vXZ;flat out vec4 vShape;
      void main(){
        float age=aSource.z;vec2 dir=aDir.xy,across=vec2(-dir.y,dir.x);
        vec3 water=nearWavePoint(aSource.xy+aGrid*(1.85+.76*age),0.);
        vec2 d=water.xz-aSource.xy;
        vXZ=vec2(dot(across,d),dot(dir,d)-.26*age);
        vShape=vec4(age,aSource.w,aDir.z,aDir.w);
        gl_Position=uVP*vec4(water+vec3(0.,.026,0.),1.);
      }`,PREC+`
      in vec2 vXZ;flat in vec4 vShape;uniform vec3 uLight;out vec4 o;
      void main(){
        float t=vShape.x,end=vShape.w,entry=min(1.,vShape.y),foam=max(0.,vShape.y-1.),seed=vShape.z;
        vec2 q=vXZ/vec2(.80,1.13);float r=length(q), a=atan(q.y,q.x);
        float radius=.055+.66*t, aa=max(.012,fwidth(r)*.50);
        float d=r-radius-.025*sin(3.*a+seed+.6*t)-.014*sin(7.*a-seed);
        float outer=1.-smoothstep(aa,aa+.021+.008*t+.035*foam,abs(d));
        float inner=(1.-smoothstep(.013,.040+aa,abs(d+.13)))*smoothstep(.12,.38,t);
        float flank=abs(q.x)/max(.025,r),facet=.32+.68*smoothstep(-.72,.44,sin(3.*a+seed)+.60*sin(7.*a-seed-.6*t));
        float fan=smoothstep(.22,.82,flank+.20*(-q.y/max(.025,r)));
        float crest=(outer+.30*inner)*facet*fan;
        float stitch=exp(-14.*abs(q.x)-4.8*abs(q.y+.16))*(.6+.4*cos(28.*q.y))*(1.-smoothstep(.1,.53,t));
        float alpha=clamp((crest*(.41+.28*foam)+stitch*.54)*(1.-smoothstep(.09,end,t))*(.64+.36*entry),0.,1.);
        float dark=(1.-smoothstep(aa,.052+aa,abs(d+.053)))*fan*facet*(1.-smoothstep(.18,end,t))*.28;
        o=vec4(uLight*(.46*alpha+.035*dark),alpha+dark*(1.-alpha));
      }`,'flying fish surface rings');
  },
  instanceBuffer(vao,data,first,slots){
    gl.bindVertexArray(vao);const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<slots;i++){const loc=first+i;gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,slots*16,i*16);gl.vertexAttribDivisor(loc,1);}
    gl.bindVertexArray(null);return buf;
  },
  spawn(regional=0) {
    const f=Boat.fwd(),rng=regional?mulberry32(3897+Math.floor(Weather.absX()/64)*487+Math.floor(Weather.absZ()/64)*431+this.passes++*7907):voyageRandom;
    const side=rng()<.5?-1:1, startAcross=regional?side*(8.3+4*rng()):side*(7+12*rng());
    const startAhead=regional?8.2+1.08*Math.max(Boat.u,0)+2.6*rng():22+23*rng();
    const cx=Boat.x+f[0]*startAhead+f[1]*startAcross,cz=Boat.z+f[1]*startAhead-f[0]*startAcross;
    const angle=Boat.heading+(regional?-side*(1.23+.20*rng()):side*(.13+.50*rng()));
    const n=regional?Math.round(10+regional*(14+8*rng())):4+Math.floor(rng()*10);
    if(Islands.heightAt(cx,cz)>-.45 || Islands.heightAt(cx+Math.sin(angle)*18,cz+Math.cos(angle)*18)>-.45)return;
    // A file of fish startles the next one. Each has its own launch position,
    // flight path and entry, and the shoal continues across the bow after a turn.
    for(let i=0;i<n && this.list.length<FISH_LIMIT;i++){
      const file=Math.floor(i/5), rank=i%5, nearFile=Math.ceil(n/5)-2;
      const flank=regional && file>=nearFile;
      const axis=flank?Boat.heading+side*.48:angle;
      const along=regional?rank*.63+1.6*rng():8*(rng()-.5);
      const across=regional?(flank?file-nearFile-.5:file-(nearFile-1)/2)*1.26+(rng()-.5)*1.25:8*(rng()-.5);
      // A shorter file startled abreast of the hull peels outward alongside it.
      const rootX=flank?Boat.x+f[0]*.48*Boat.ship.length+f[1]*side*(3.8+.42*Boat.ship.beam):cx;
      const rootZ=flank?Boat.z+f[1]*.48*Boat.ship.length-f[0]*side*(3.8+.42*Boat.ship.beam):cz;
      const x=rootX+Math.sin(axis)*along+Math.cos(axis)*across,z=rootZ+Math.cos(axis)*along-Math.sin(axis)*across;
      const a=axis+(rng()-.5)*(regional?.30:.45), speed=(regional?8:10)+rng()*3.4;
      const delay=(flank?.87+.56*(file-nearFile):file*.52)+rank*.105+rng()*.23;
      this.list.push({p:[x,0,z],v:[Math.sin(a)*speed,2.6+rng()*1.38,Math.cos(a)*speed],
        t:-delay,ph:rng()*TAU,scale:(regional?.88:.66)+rng()*.29,
        tone:.83+.29*rng(),lead:i===0,launched:false,clearance:0});
    }
  },
  surfaceRing(x,z,dx,dz,entry,seed,end,schoolId=null) {
    if(this.rings.length === FISH_RINGS) this.rings.shift();
    this.rings.push({x,z,dx,dz,age:0,entry:+entry,seed,end,schoolId});
  },
  contact(F,entry) {
    const [x,y,z]=F.p,spd=Math.hypot(F.v[0],F.v[2]),dx=F.v[0]/spd,dz=F.v[2]/spd;
    this.surfaceRing(x,z,dx,dz,entry,F.ph,(entry?1.68:1.22)*F.scale);
    for(let i=0;i<(entry?7:4);i++){
      const across=(voyageRandom()-.5)*.98,along=(entry?.95:-.72)+voyageRandom()*.75;
      Spray.emit([x,y+.026,z],[dx*along+dz*across,.62+voyageRandom()*(entry?1.38:.90),dz*along-dx*across],.24,.38+.14*voyageRandom(),1,.033+.055*voyageRandom());
    }
    if(F.lead && Snd.ready)Snd.ripple(x,y,z,(entry?.8:.52)*F.scale,Math.abs(F.v[1]));
  },
  update(dt,W) {
    const day=smooth(-.10,.12,Sky.sunDir[1]),calm=1-smooth(.28,.76,Math.max(.93*W.rain,W.storm));
    const region=SeaRegions.weights[3]*calm*(.035+.965*day)*(1-.77*smooth(11,19,W.wind));
    if(region<.045)this.passIn=.40;
    else if((this.passIn-=dt*region)<=0){this.spawn(region);this.passIn=5.8+voyageRandom()*3.2;}
    if(W.fish>.3 && Sky.sunDir[1]>.03 && W.wind>2 && voyageRandom()<dt*.03*W.fish*(1-region))this.spawn();
    for(let i=this.rings.length-1;i>=0;i--){const ring=this.rings[i];ring.age+=dt;if(ring.age>=ring.end)this.rings.splice(i,1);}
    this.count=0;
    for(let i=this.list.length-1;i>=0;i--){
      const F=this.list[i];F.t+=dt;if(F.t<0)continue;
      if(!F.launched){F.launched=true;F.p[1]=Waves.height(F.p[0],F.p[2]);this.contact(F,false);}
      const drag=Math.exp(-.052*dt),turn=.043*Math.sin(F.ph+F.t*1.25)*dt;
      const vx=F.v[0];F.v[0]=(vx-F.v[2]*turn)*drag;F.v[2]=(F.v[2]+vx*turn)*drag;
      F.v[1]-=dt*(F.v[1]>0?3.75:2.65);
      for(let j=0;j<3;j++)F.p[j]+=F.v[j]*dt;
      const water=Waves.height(F.p[0],F.p[2]);F.clearance=F.p[1]-water;
      if((F.t>.22 && F.clearance<.015) || F.t>5.2){
        F.p[1]=water;this.contact(F,true);this.list.splice(i,1);continue;
      }
      this.count++;
    }
  },
  prepareInstances() {
    if (!this.count) return;
    let cursor=0;
    for(let i=this.list.length-1;i>=0;i--){
      const F=this.list[i];
      if(!F.launched) continue;
      const fore=norm3(F.v),bank=.20*Math.sin(F.ph+F.t*1.85)+.080*Math.sin(F.t*4.1+F.ph);
      const open=.18+.82*smooth(.012,.27,F.clearance)*smooth(0,.22,F.t);
      const tremor=.029*Math.sin(F.ph+F.t*23)+.014*Math.sin(F.t*32-F.ph);
      this.poses.set([F.p[0],F.p[1],F.p[2],F.scale,...fore,open,Math.sin(bank),Math.cos(bank),tremor,F.tone],12*cursor++);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,this.instances); gl.bufferSubData(gl.ARRAY_BUFFER,0,this.poses,0,cursor*12);
  },
  draw(vp,eye,mirrored) {
    if(!this.count)return;
    const P=this.shader;gl.useProgram(P.p);setU(P,'uVP',vp);setU(P,'uEye',eye);setU(P,'uMirrorPass',+mirrored);
    setU(P,'uSun',Sky.sunDir);setU(P,'uDirect',Sky.sunCol);setU(P,'uAmbient',Sky.ambTop);
    setU(P,'uMoon',Sky.moonDir);setU(P,'uMoonlight',Sky.moonCol);setU(P,'uFog',Sky.fogCol);setU(P,'uDensity',Weather.cur.fog);
    gl.bindVertexArray(this.mesh.vao);gl.drawArraysInstanced(gl.TRIANGLES,0,this.mesh.count,this.count);
  },
  drawRings(light) {
    const n=this.rings.length;if(!n)return;
    for(let i=0;i<n;i++){const r=this.rings[i];this.contacts.set([r.x,r.z,r.age,r.entry,r.dx,r.dz,r.seed,r.end],i*8);}
    const P=this.ringShader;gl.useProgram(P.p);setU(P,'uVP',Cam.vp);setU(P,'uLight',light);
    Waves.bind(P);
    gl.bindVertexArray(this.ringMesh.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.ringInstances);gl.bufferSubData(gl.ARRAY_BUFFER,0,this.contacts,0,n*8);
    gl.drawElementsInstanced(gl.TRIANGLES,this.ringMesh.count,gl.UNSIGNED_SHORT,0,n);
  },
  shift(dx,dz) {
    for(const F of this.list){F.p[0]-=dx;F.p[2]-=dz;}
    for(const r of this.rings){r.x-=dx;r.z-=dz;}
  }
};

export { Fish, Soup };
