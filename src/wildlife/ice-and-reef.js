import { Globe, SeaRegions, devilReef } from '../world/geography.js';
import { gl } from '../render/context.js';
import { M4, TAU, add3, angWrap, clamp, cross3, lerp, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { makeVAO, sceneProgram, setU } from '../render/webgl.js';
import { CLOUD_LIGHT, NW, PREC } from '../shaders/sky.js';
import { OCEAN_UNI } from '../shaders/ocean.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { Weather } from '../world/weather.js';
import { nearbyScenery, requestScenery } from '../world/coastlines.js';
import { Boat } from '../vessels/sailing.js';
import { Fish } from './flying-fish.js';
import { seaFilm } from '../render/static-targets.js';
import { Cam } from '../voyage/camera.js';
import { common } from '../render/voyage-uniforms.js';
import { S } from '../voyage/simulation.js';
import { inView } from '../render/passes/surface-objects.js';

/* ---------------- drifting brash ice ---------------- */
const DriftIce = {
  spacing:8, cx:NaN, cz:NaN, count:0, drawCount:0, pushed:new Map(), parcel:[0,0],
  init(){
    const sides=9, vertices=[0,0,0], indices=[];
    for(let ring=1;ring<=4;ring++)for(let i=0;i<sides;i++){
      const a=TAU*i/sides;
      vertices.push(Math.cos(a),ring,Math.sin(a));
      const lo=1+(ring-1)*sides+i, next=1+(ring-1)*sides+(i+1)%sides;
      if(ring===1)indices.push(0,next,lo);
      if(ring<4)indices.push(lo,next,next+sides,lo,next+sides,lo+sides);
    }
    this.mesh=makeVAO([{loc:0,size:3,data:new Float32Array(vertices)}],new Uint16Array(indices));
    this.mesh.count=indices.length;
    this.buffer=Fish.instanceBuffer(this.mesh.vao,this.visible,1,2);
    this.shader=sceneProgram(PREC+OCEAN_UNI+`
      layout(location=0) in vec3 aRim;layout(location=1) in vec4 aSlab;layout(location=2) in vec4 aBreak;
      uniform mat4 uVP;uniform vec3 uEye;uniform vec4 uPack;
      out vec3 vWorld,vIce;out float vLevel;flat out float vSeed;
      void main(){
        vec2 anchor=uPack.xy+aSlab.xy;
        float range=65.+165.*smoothstep(.18,1.7,aSlab.z), distanceToEye=distance(anchor,uEye.xz);
        float fade=(1.-smoothstep(.68*range,range,distanceToEye))*uPack.z;
        if(fade<.004){gl_Position=vec4(2.,2.,2.,1.);return;}
        float r=aSlab.z*fade, seed=aBreak.z, ring=aRim.y;
        vec2 radial=aRim.xz;
        float cut=.83+.13*sin(dot(radial,vec2(3.1,4.7))+seed*51.)
                     +.13*sin(dot(radial,vec2(5.2,-2.4))+seed*19.);
        // A fissured crown slopes down to the bevel. The blue keel continues
        // below the waterline on a different, wider, irregular perimeter.
        float span=ring<.5?0.:ring<1.5?.66:ring<2.5?.91:ring<3.5?1.:.86;
        float thickness=aBreak.y*fade;
        float height=ring<.5?.72:ring<1.5?.46:ring<2.5?.21:ring<3.5?-.11:-1.30;
        float ridge=max(0.,1.-abs(radial.x*.73+radial.y*.46+.19)*2.8);
        height+=ring<2.5 ? .35*(cut-.72)+ridge*aBreak.w*.45 : .18*(cut-.84);
        vec2 local=span*cut*radial*vec2(r,aSlab.w*fade);
        if(ring<.5)local=vec2(.15,-.09)*r;
        float yaw=aBreak.x+.055*sin(uPack.w*.22+39.*seed), c=cos(yaw),s=sin(yaw);
        vec2 offset=mat2(c,-s,s,c)*local;
        // Three support points tilt the whole block as one rigid piece.
        float reach=max(.34,r*.68);
        vec3 water=nearWavePoint(anchor,0.);
        float tilt=1.-smoothstep(62.,92.,distanceToEye);
        vec3 n=vec3(0.,1.,0.);
        if(tilt>0.){
          vec3 across=nearWavePoint(anchor+vec2(reach,0.),0.)-water;
          vec3 along=nearWavePoint(anchor+vec2(0.,reach),0.)-water;
          n=normalize(mix(n,normalize(cross(along,across)),tilt));
        }
        vLevel=height*thickness;
        vWorld=water+vec3(offset.x,vLevel-dot(n.xz,offset)/max(.50,n.y),offset.y);
        vIce=vec3(local.x,vLevel,local.y);vSeed=seed;
        gl_Position=uVP*vec4(vWorld,1.);
      }`,PREC+`
      in vec3 vWorld,vIce;in float vLevel;flat in float vSeed;
      uniform vec3 uEye,uAmbient,uDirect,uSun,uMoonlight,uMoon,uFog;uniform float uPass,uFogDensity;
      uniform sampler2D uGrain;out vec4 o;
      void main(){
        vec3 face=normalize(cross(dFdx(vWorld),dFdy(vWorld)));
        vec3 view=normalize(uEye-vWorld);face=faceforward(face,-view,face);
        vec2 uv=(vIce.xz+.44*vIce.y)*.27+vSeed*17.;
        float grain=texture(uGrain,uv*1.8).a, fleck=texture(uGrain,uv*3.7).g;
        float drift=texture(uGrain,uv*.75+vec2(vSeed*4.1,grain*.15)).r;
        // Soften flat per-triangle creases on snowy crowns while keeping crisp fractured rims.
        vec3 baseN=normalize(mix(face,vec3(0.,1.,0.),smoothstep(.06,.22,vLevel)*smoothstep(.52,.92,face.y)*.58));
        float bump=.042*drift+.028*grain+.016*fleck;
        vec3 dx=dFdx(vWorld), dy=dFdy(vWorld), tx=cross(dy,baseN), ty=cross(baseN,dx);
        float det=dot(dx,tx);
        vec3 grad=sign(det)*(dFdx(bump)*tx+dFdy(bump)*ty)/max(.0005,abs(det));
        vec3 N=normalize(baseN-grad/(1.+1.8*length(grad)));
        float wetRim=1.-smoothstep(-.01,.12,vLevel);
        float frost=smoothstep(.05,.25,vLevel)*smoothstep(.34,.84,N.y)*(.32+.62*grain)*(1.-.92*wetRim);
        vec3 glass=mix(vec3(.018,.098,.138),vec3(.095,.255,.295),.42*vSeed+.58*grain);
        glass*=mix(1.,.64,wetRim);
        vec3 snow=mix(vec3(.24,.39,.48),vec3(.68,.76,.80),smoothstep(.16,.84,.48*drift+.32*grain+.20*fleck));
        vec3 surface=mix(glass,snow,frost);
        float ndl=max(0.,dot(N,uSun)), ndm=max(0.,dot(N,uMoon));
        vec3 light=uAmbient*(.42+.52*max(N.y,0.))+uDirect*(.08+.84*ndl)+uMoonlight*(.09+.70*ndm);
        float back=pow(clamp(dot(-view,uSun),0.,1.),3.);
        float rimThin=1.-smoothstep(.03,.42,abs(vLevel-.06));
        vec3 sss=vec3(.028,.24,.30)*(uDirect*(.24+.58*back)+uAmbient*.30)*(1.-frost*.84)*(.42+.58*rimThin);
        float ndv=clamp(dot(N,view),0.,1.);
        float fr=(.028+.60*pow(1.-ndv,3.6))*mix(.98,.12,frost);
        vec3 reflDir=reflect(-view,N);
        vec3 skyEnv=mix(uAmbient*vec3(.48,.76,.92),uFog*1.15,smoothstep(-.12,.55,reflDir.y));
        vec3 Hs=normalize(uSun+view), Hm=normalize(uMoon+view);
        float spec=pow(max(dot(N,Hs),0.),mix(84.,22.,frost))*mix(.65,.07,frost)*ndl;
        float mSpec=pow(max(dot(N,Hm),0.),mix(62.,18.,frost))*mix(.42,.05,frost)*ndm;
        vec3 col=surface*light+sss+skyEnv*fr+uDirect*spec+uMoonlight*mSpec;
        float alpha=1.;
        if(uPass>.5 && uPass<1.5){
          // Only samples behind actual ocean depth reach this pass. The
          // submerged edge loses its colour through the longer grazing path.
          if(vLevel>.04)discard;
          alpha=.76*exp(-max(0.,-vLevel)*1.35)*(.44+.56*max(view.y,0.));
          col=mix(col,(uAmbient*.82+uDirect*.30)*vec3(.036,.27,.31),.74);
        }else if(uPass>1.5 && vLevel<0.)discard;
        o=vec4(mix(col,uFog,1.-exp(-distance(uEye,vWorld)*uFogDensity)),alpha);
      }`,'drifting sea ice');
  },
  populate(gx,gz){
    this.cx=gx;this.cz=gz;this.count=0;this.near=[];
    // Cache two-cell steps around the ship. Even the low distant camera looks
    // back across these cells; large floes resolve over two hundred metres away.
    for(const [key,p] of this.pushed)if(Math.abs(p.gx-gx)>36||Math.abs(p.gz-gz)>36)this.pushed.delete(key);
    for(let z=gz-36;z<=gz+36;z++)for(let x=gx-36;x<=gx+36;x++){
      const r=mulberry32(Math.imul(x,199933)^Math.imul(z,68557)^9382);
      const lane=.43+.19*Math.sin(.53*z+.25*x+.94*Math.sin(.29*x));
      if(r()>lane)continue;
      const ax=(x+.12+.76*r())*this.spacing,az=(z+.12+.76*r())*this.spacing;
      const pieces=1+Math.floor(2.9*r()), span=.50+1.67*r()**1.38, yaw=r()*TAU;
      for(let i=0;i<pieces;i++){
        const radius=i?span*(.24+.40*r()):span,angle=yaw+i*2.4;
        const spread=i?span*(.94+.87*r()):0, px=ax+spread*Math.sin(angle),pz=az+spread*Math.cos(angle);
        const o=8*this.count++, key=x+','+z+','+i, pushed=this.pushed.get(key);
        this.poses.set([pushed?.x??px,pushed?.z??pz,radius,radius*(.36+.51*r()),
          angle+1.3*r(),.095+radius*(.11+.16*r()),r(),r()**2],o);
        if(Math.abs(x-gx)<6 && Math.abs(z-gz)<6)this.near.push({o,key,gx:x,gz:z});
      }
    }
  },
  update(){
    if(SeaRegions.weights[7]<.005)return;
    if(!this.poses){
      this.poses=new Float32Array(73*73*3*8);this.visible=new Float32Array(this.poses.length);
    }
    const area=SeaRegions.places[7];
    this.ox=Globe.dx(area.x-Waves.originX)+.0891*S.simT;this.oz=area.z-Waves.originZ-.06457*S.simT;
    const gx=2*Math.floor((Boat.x-this.ox)/(2*this.spacing)),gz=2*Math.floor((Boat.z-this.oz)/(2*this.spacing));
    if(gx!==this.cx||gz!==this.cz)this.populate(gx,gz);
    const c=Math.cos(Boat.heading),s=Math.sin(Boat.heading),ship=Boat.ship,half=ship.length*.52;
    for(const p of this.near){
      const o=p.o,r=this.poses[o+2],qx=this.poses[o]+this.ox,qz=this.poses[o+1]+this.oz;
      const dx=qx-Boat.x,dz=qz-Boat.z;
      if(Math.abs(dx)>half+r+6 || Math.abs(dz)>half+r+6)continue;
      // Use the actual horizontal Gerstner displacement before testing the
      // hull. Inverting the water at the free point keeps the shard on its wave.
      let x=qx,z=qz;
      for(let i=0;i<NW;i++){
        const d=Waves.dir[i],a=Waves.Q[i]*Waves.A[i]*Waves.nearBand[i];
        const offset=a*Math.cos(Waves.k[i]*(d[0]*qx+d[1]*qz)+Waves.ph[i]);
        x+=d[0]*offset;z+=d[1]*offset;
      }
      const fore=(x-Boat.x)*s+(z-Boat.z)*c,side=(x-Boat.x)*c-(z-Boat.z)*s;
      const wash=1-smooth(half+r,half+r+3.2,Math.abs(fore));
      const gap=(ship.beam*.55+ship.hullOffset+r*1.12+.16)*wash-Math.abs(side);
      if(gap<=0)continue;
      const push=(side<0?-1:1)*gap;
      Waves.height(x+c*push,z-s*push,this.parcel);
      this.poses[o]=this.parcel[0]-this.ox;this.poses[o+1]=this.parcel[1]-this.oz;
      this.pushed.set(p.key,{gx:p.gx,gz:p.gz,x:this.poses[o],z:this.poses[o+1]});
    }
  },
  prepare(){
    this.drawCount=0;
    if(SeaRegions.weights[7]<.005||!this.poses)return;
    if(!this.shader)this.init();
    const vp=Cam.vp, margin=7+2*Waves.Hs, px=Cam.pos[0]-this.ox,pz=Cam.pos[2]-this.oz;
    for(let j=0;j<8*this.count;j+=8){
      const x=this.poses[j],z=this.poses[j+1],dx=x-px,dz=z-pz,r=this.poses[j+2];
      const range=65+165*smooth(.18,1.7,r);
      if(dx*dx+dz*dz>range*range)continue;
      const lx=x+this.ox,lz=z+this.oz,w=vp[3]*lx+vp[11]*lz+vp[15];
      if(w < -margin || Math.abs(vp[0]*lx+vp[8]*lz+vp[12])>w+3*margin)continue;
      this.visible.set(this.poses.subarray(j,j+8),8*this.drawCount++);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,this.visible,0,8*this.drawCount);
  },
  draw(vp,eye,mirror){
    if(!this.drawCount)return;
    const P=this.shader;gl.useProgram(P.p);Waves.bind(P);setU(P,'uVP',vp);setU(P,'uEye',eye);
    setU(P,'uPack',[this.ox,this.oz,SeaRegions.weights[7]*(1-.38*Weather.cur.storm),S.simT]);
    setU(P,'uAmbient',Sky.ambTop);setU(P,'uDirect',Sky.sunCol);setU(P,'uSun',Sky.sunDir);
    setU(P,'uMoonlight',Sky.moonCol);setU(P,'uMoon',Sky.moonDir);setU(P,'uFog',Sky.fogCol);setU(P,'uFogDensity',Weather.cur.fog);
    gl.activeTexture(gl.TEXTURE9);gl.bindTexture(gl.TEXTURE_2D,seaFilm);gl.uniform1i(P.u.uGrain,9);gl.activeTexture(gl.TEXTURE0);
    gl.bindVertexArray(this.mesh.vao);
    if(!mirror){
      gl.depthMask(false);gl.depthFunc(gl.GREATER);gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
      setU(P,'uPass',1);gl.drawElementsInstanced(gl.TRIANGLES,this.mesh.count,gl.UNSIGNED_SHORT,0,this.drawCount);
      gl.disable(gl.BLEND);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);
    }
    setU(P,'uPass',mirror?2:0);gl.drawElementsInstanced(gl.TRIANGLES,this.mesh.count,gl.UNSIGNED_SHORT,0,this.drawCount);
  }
};

// The Devil Reef swimmers follow the outer soundings. Their eyes, gill covers
// and occasional shoulder break the water in different phases of the stroke.
const ReefSwimmers = {
  heads:[], bodies:[], night:0,
  // radius, initial bearing, metres/second, breath phase, scale
  tracks:[[66.8,.264,-1.49,.27,1.55],[48,-.23,-1.06,2.1,1.02],[41,.04,-.87,4.8,.88],
          [38,-.46,-.98,1.28,.98],[49,.40,-1.14,3.86,1.08],[42,.68,-.81,5.36,.93],[57,-.55,-.96,.80,.99]],
  *modelRows(){
    const b=new MeshBuilder(), hide=[.104,.125,.107], folds=[.078,.076,.062];
    // Horizontal sections from the submerged lower back to the wedge of the snout.
    // The two masses that pierce the water are the cranial shield and the scapula.
    const stations=[[-2.01,-.22,.012,.018],[-1.82,-.12,.27,.15],[-1.63,-.035,.40,.25],
      [-1.44,.002,.49,.36],[-1.22,.043,.475,.39],[-1.02,.015,.405,.34],[-.82,-.050,.37,.235],
      [-.64,-.085,.345,.165],[-.47,-.014,.32,.219],[-.33,.039,.36,.270],[-.15,.055,.419,.345],
      [.022,.091,.453,.363],[.197,.112,.478,.390],[.327,.149,.486,.416],[.46,.157,.457,.406],
      [.56,.128,.409,.358],[.66,.051,.365,.271],[.74,-.075,.285,.145],[.798,-.131,.125,.070],[.805,-.136,.004,.009]];
    const bumps=[],rng=mulberry32(731);
    for(let i=0;i<85;i++){
      const z=lerp(-.43,.69,rng()),side=rng()<.5?-1:1;
      const a=side*(.16+rng()*.83),r=.025+.025*rng();
      bumps.push([z,a,r,.009+.024*rng()]);
    }
    const browAt=z=>.715+.73*smooth(.025,.64,z)-.08*Math.sin(z*9.);
    const gillAt=(g,t)=>-.345+.147*g-.115*Math.sin(Math.PI*t)+.058*(t-.5);
    function surface(z,a){
      let k=0;
      while(k<stations.length-2 && z>stations[k+1][0])k++;
      const p=stations[k],q=stations[k+1],prev=stations[Math.max(0,k-1)],next=stations[Math.min(k+2,stations.length-1)];
      const span=q[0]-p[0],t=clamp((z-p[0])/span,0,1);
      const [cy,w,h]=[1,2,3].map(j=>lerp(p[j],q[j],t*t*(3-2*t))+span*t*(1-t)*
        ((1-t)*(q[j]-prev[j])/(q[0]-prev[0])-t*(next[j]-p[j])/(next[0]-p[0])));
      const sn=Math.sin(a),cs=Math.cos(a),angle=Math.abs(a),crest=angle-browAt(z);
      const shield=smooth(-.17,.05,z)*(1-smooth(.56,.75,z));
      // An overhanging supraorbital shelf with an undercut, rather than a pair of domes.
      const shelf=shield*Math.exp(-((crest+.035)**2)/.036);
      const socket=shield*Math.exp(-((crest-.255)**2)/.026);
      const scute=Math.exp(-((angle-(.43+.19*Math.sin(5.8*z+.4)))**2)/.006)*shield;
      const naris=Math.exp(-((z-.63)**2)/.0018-((angle-1.05)**2)/.027);
      const gillT=clamp((angle-.64)/1.48,0,1),end=Math.sin(Math.PI*gillT);
      let slot=0;
      if(z>-.56 && z<.25)for(let g=0;g<4;g++)slot=Math.max(slot,Math.exp(-((z-gillAt(g,gillT))**2)/.0016)*end);
      let boss=0;
      if(cs>.22 && z>-.48)for(const [bz,ba,r,height] of bumps){
        if(Math.abs(z-bz)>r || Math.abs(a-ba)>r*2.8)continue;
        const d=((z-bz)/r)**2+((a-ba)*.39/r)**2;
        if(d<1)boss+=height*(1-d)*(1-d);
      }
      const shoulder=Math.exp(-((z+1.19)**2)/.10)*Math.max(0,cs)*Math.abs(sn);
      const radial=.056*shelf-.043*socket+.017*scute+boss-.084*slot-.032*naris;
      return [sn*(w+radial),cy+h*cs+cs*radial+.026*shelf-.018*socket+.088*shoulder,z];
    }
    const body=[],colors=[];
    for(let j=0;j<=92;j++){
      const z=lerp(stations[0][0],stations.at(-1)[0],j/92),row=[],tints=[];
      for(let i=0;i<=68;i++){
        const a=(i/68-.5)*TAU,p=surface(z,a);
        row.push(p);
        const dried=.89+.13*Math.cos(a)-.28*Math.exp(-((Math.abs(a)-browAt(z)-.26)**2)/.023)*smooth(.0,.26,z);
        tints.push(scale3(hide,dried*(.93+.10*Math.sin(8.9*z+3.2*Math.cos(a)))));
      }
      body.push(row);colors.push(tints);
      yield;
    }
    yield* b.gridRows(body,colors,0);
    function tube(points,col,mat,segs=12){
      const rows=[],colors=[];
      for(let i=0;i<points.length;i++){
        const p=points[i],lo=points[Math.max(0,i-1)],hi=points[Math.min(i+1,points.length-1)];
        const f=norm3([hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]]);
        const t=norm3(cross3(f,Math.abs(f[1])<.9?[0,1,0]:[1,0,0])),u=cross3(t,f);
        const row=[],tints=[];
        for(let j=0;j<=segs;j++){
          const a=j*TAU/segs,cs=Math.cos(a),sn=Math.sin(a);
          row.push([0,1,2].map(k=>p[k]+p[3]*cs*t[k]+(p[4]??p[3])*sn*u[k]));
          tints.push(i===points.length-1 && mat===5 ? [.058,.047,.032] : col);
        }
        rows.push(row);colors.push(tints);
      }
      b.grid(rows,colors,mat);
    }
    for(const side of [-1,1]){
      // The eyeball lies inside a hollow cut directly into the shield. Lower
      // skin folds grow into the cheek, with a thin wet lid above the small iris.
      const eye=[],tints=[];
      const eyeZ=.344;
      for(let j=0;j<=13;j++){
        const r=j/13,row=[],color=[];
        for(let i=0;i<=40;i++){
          const a=TAU*i/40,dz=.120*r*Math.cos(a),da=.153*r*Math.sin(a);
          const z=eyeZ+dz,rim=.018*Math.exp(-((r-.90)**2)/.007);
          const p=[side*(.454-.10*dz-.092*da+.027*(1-r*r)+rim),.231-.432*da-.15*dz,z];
          row.push(p);
          color.push(scale3(hide,.8+.18*Math.cos(a)));
        }
        eye.push(row);tints.push(color);
      }
      b.grid(eye,tints,1,side>0);
      const eyebrow=[];
      for(let j=0;j<=31;j++){
        const t=j/31,end=Math.sin(t*Math.PI),z=-.155+.842*t;
        const robust=Math.pow(end,.65),lobe=.014*Math.sin(31.6*t)*Math.sin(11.*t);
        eyebrow.push([side*(.258+.100*t+.205*robust),.425-.242*t+.13*end+lobe,z,
          .006+.081*robust,.006+.084*robust+lobe]);
      }
      tube(eyebrow,scale3(hide,1.13),0,14);
      // Paired irregular rows of tubercles follow the bony shelf. The base
      // sits inside it so grazing light only catches the little raised crowns.
      for(let j=3;j<29;j++){
        const p=eyebrow[j],t=j/31,outer=.32+.55*rng(),lift=Math.sqrt(1-outer*outer);
        const x=p[0]+side*p[3]*outer,y=p[1]+p[4]*lift-.007,z=p[2];
        const r=.015+.025*rng()*Math.sin(Math.PI*t);
        tube([[x,y-.015,z-.78*r,.001],[x,y-.005,z-.45*r,.80*r,.60*r],
          [x,y,z+.08*r,r,.66*r],[x,y-.004,z+.65*r,.55*r,.46*r],[x,y-.013,z+r,.001]],
          scale3(hide,1.06+.21*rng()),0,8);
      }
      for(let lid=0;lid<2;lid++){
        const ridge=[];
        for(let i=0;i<=22;i++){
          const t=i/22,z=eyeZ-.137+.274*t,end=Math.sin(Math.PI*t);
          ridge.push([side*(.415+.051*end+.008*lid),.220-.069*end-.036*lid-.16*(z-eyeZ),z,.004+.010*end]);
        }
        tube(ridge,scale3(hide,.81-.10*lid),0,8);
      }
      // The red-black branchial tissue sits down inside each cleft. A thick
      // ragged lip shadows the lamellae individually as the neck opens.
      for(let g=0;g<4;g++){
        yield;
        const plate=[],tints=[],throat=[],inside=[];
        for(let j=0;j<=7;j++){
          const q=j/7,row=[],color=[],inner=[],dark=[];
          for(let i=0;i<=43;i++){
            const t=i/43,arch=Math.sin(Math.PI*t),ang=.64+1.48*t,mid=gillAt(g,t);
            const z=mid-.103+.104*q,p=surface(z,side*ang);
            const rim=.11*arch*Math.sin(q*1.85);
            p[0]+=side*rim;p[1]+=.025*rim;p[2]+=.010*arch*Math.sin(t*45+1.4*g);
            row.push(p);
            color.push(scale3(hide,.56+.38*q-.23*Math.exp(-((q-.72)**2)/.018)));
            const under=surface(mid+.006+.092*q,side*ang);
            const rib=.5+.5*Math.cos(74*t+2.9*q+g);
            under[0]+=side*.015*(.28+.72*rib)*arch;
            inner.push(under);dark.push(scale3([.073,.046,.043],.24+.62*rib));
          }
          plate.push(row);tints.push(color);throat.push(inner);inside.push(dark);
        }
        b.grid(throat,inside,3,side<0);b.grid(plate,tints,3,side<0);
      }
      // Submerged elbow, broad wrist and four weight-bearing proximal knuckles.
      // The web sags behind the fingers; the long distal phalanges enter the water separately.
      const sh=[side*.42,-.14,-.83],el=[side*.91,-.23,-1.25],wr=[side*1.15,.045,-.91];
      tube([[...sh,.17],[side*.67,-.14,-1.07,.18],[...el,.14]],hide,2);
      tube([[...el,.14],[side*1.00,-.08,-1.10,.155],[...wr,.115]],hide,4);
      const knuckleHide=scale3(folds,1.35);
      tube([[...wr,.116,.078],[side*1.24,.112,-.92,.225,.103],
        [side*1.37,.138,-.94,.315,.095],[side*1.48,.119,-.96,.265,.060]],knuckleHide,5,18);
      const roots=[],joints=[];
      const digits=[[-.28,-.55,.44,.80],[-.094,-.20,.65,1.], [.11,.115,.61,.92],[.29,.38,.43,.77]];
      for(const [spread,ends,reach,thick] of digits){
        const root=[side*1.35,.127,-.94+spread],knuckle=[side*(1.42+.10*reach),.237*thick,-.98+spread*1.07];
        const saddle=[side*(1.42+.27*reach),.158*thick,-1.00+lerp(spread,ends,.35)];
        const mid=[side*(1.42+.47*reach),.181*thick,-1.02+lerp(spread,ends,.62)];
        const elbow=[side*(1.42+.70*reach),.074*thick,-1.05+lerp(spread,ends,.81)];
        const tip=[side*(1.42+.93*reach),-.058,-1.08+ends];
        tube([[...root,.090*thick,.066*thick],[...knuckle,.100*thick,.086*thick],
          [...saddle,.066*thick,.062*thick],[...mid,.078*thick,.072*thick],
          [...elbow,.049*thick,.050*thick],[...tip,.034*thick,.025*thick],
          [tip[0]+.038*side,tip[1]-.032,tip[2]-.02,.008]],knuckleHide,5,16);
        if(roots.length){
          const last=roots.length-1;
          const notch=[side*(Math.abs(mid[0])-.092),.004,(joints[last][2]+mid[2])*.5];
          b.tri(wr,roots[last],root,hide,5);b.quad(roots[last],joints[last],notch,root,scale3(hide,.72),5);
          b.tri(root,notch,mid,scale3(hide,.71),5);
        }
        roots.push(root);joints.push(mid);
      }
    }
    if(!this.skin)this.initMaterials();
    return b.build();
  },
  initMaterials(){
    this.skin=sceneProgram(PREC+`
      layout(location=0) in vec3 p; layout(location=1) in vec3 n;
      layout(location=2) in vec3 col; layout(location=3) in float material;
      uniform mat4 uVP,uModel; uniform vec2 uStroke,uSpineWater;uniform vec3 uLiftArm;uniform vec4 uHandWater;
      out vec3 vP,vN,vC,vLocal;flat out float vMat;
      void main(){
        vec3 skin=p,normal=n;
        float waterFit=uSpineWater.x*smoothstep(.0,1.38,-p.z)+uSpineWater.y*smoothstep(.0,.60,p.z);
        if(material==2. || material>=4.){
          float side=sign(p.x),paddle=sin(uStroke.x*.68+1.65*side);
          float presented=step(.5,side*uLiftArm.z);
          float hand=presented*uLiftArm.y,elbow=presented*uLiftArm.x;
          float reach=smoothstep(.48,1.72,abs(p.x));
          float sweep=reach*(.42+.09*paddle)*(1.-hand);
          skin.x-=side*sweep;
          skin.y+=reach*(-.48+.09*paddle)*(1.-hand)-.045*(1.-elbow);
          skin.z+=reach*(.48*paddle*(1.-hand)+.09*cos(uStroke.x*.49)*hand);
          skin.x-=side*.26*reach;skin.z+=.24*reach;
          vec2 heights=side>0.?uHandWater.xy:uHandWater.zw;
          waterFit=mix(waterFit,mix(heights.x,heights.y,smoothstep(1.12,1.97,abs(p.x))),smoothstep(.45,1.14,abs(p.x)));
          if(material==5.){
            float tip=smoothstep(1.46,1.98,abs(p.x));
            skin.y+=tip*.034*cos(uStroke.x*.56+3.1*p.z);
            float distal=max(0.,abs(p.x)-1.17);
            skin.z-=.54*distal;skin.x-=side*.28*distal;
          }
        }else{
          if(material==3.)skin.x+=sign(p.x)*.021*(.5+.5*sin(uStroke.x*.49))*sin(6.3*p.y);
          float head=smoothstep(-.57,.05,p.z);
          float turn=head*uStroke.y,cs=cos(turn),sn=sin(turn);
          mat2 twist=mat2(cs,-sn,sn,cs);
          skin.xz=twist*(skin.xz+vec2(0.,.26))-vec2(0.,.26);
          normal.xz=twist*normal.xz;
          skin.y+=head*(.052+.034*abs(uStroke.y));
        }
        vLocal=p;vP=(uModel*vec4(skin,1.)).xyz;vP.y+=waterFit;
        vN=mat3(uModel)*normal;vC=col;vMat=material;
        gl_Position=uVP*vec4(vP,1.);
      }`,PREC+CLOUD_LIGHT+`
      in vec3 vP,vN,vC,vLocal; flat in float vMat;
      uniform vec3 uEye,uAmb,uMoon,uMoonCol,uSun,uSunCol,uFog,uHorizon;
      uniform vec2 uSea,uMythBearing;uniform vec4 uMythBank;uniform float uFogDensity;out vec4 o;
      vec2 hideSeed(vec2 cell){
        vec3 n=fract(cell.xyx*vec3(.1031,.1030,.0973));
        n+=dot(n,n.yzx+33.33);return fract((n.xx+n.yz)*n.zy);
      }
      // Irregular cutaneous bosses, each with a shallow annular crease. Cell
      // centres are fixed in the hide and never slide as the head rolls.
      vec2 skinGrain(vec2 uv){
        vec2 cell=floor(uv),f=fract(uv);float lump=0.,pore=0.;
        for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
          vec2 nb=vec2(i,j),seed=hideSeed(cell+nb);
          vec2 d=f-nb-(.16+.68*seed);
          float r=length(d*vec2(1.,1.2)),width=.24+.22*seed.y;
          float cap=max(0.,1.-r*r/(width*width));
          lump+=cap*cap*(.30+.70*seed.x);
          pore=max(pore,(1.-smoothstep(.0,.20,abs(r/width-.99)))*(.36+.64*seed.x));
        }
        return vec2(lump,pore);
      }
      void main(){
        if(uSea.y>.5 && vP.y<uSea.x) discard;
        vec3 n=normalize(vN),v=normalize(uEye-vP);if(dot(v,n)<0.)n=-n;
        vec3 p=vLocal;
        vec2 uv=vMat==2. || vMat>=4. ? vec2(p.x+.36*p.y,p.z-.45*p.y) :
          vec2(p.z,atan(abs(p.x),p.y-.075)*.43+.20*p.x);
        uv+=.024*vec2(sin(9.3*uv.y+3.1*uv.x),sin(8.3*uv.x-5.2*uv.y));
        vec2 hide=skinGrain(uv*15.9),fine=skinGrain(uv*46.+vec2(12.3,4.7));
        float pixel=max(length(dFdx(uv)),length(dFdy(uv)));
        float resolve=1.-smoothstep(.007,.028,pixel),eye=vMat==1.?1.:0.;
        float h=((.0123*hide.x-.0020*hide.y)+(.0022*fine.x-.0009*fine.y)*resolve)*(1.-eye);
        vec3 ax=cross(dFdy(vP),n),az=cross(n,dFdx(vP));
        float det=dot(dFdx(vP),ax);
        n=normalize(max(abs(det),.000001)*n-sign(det)*(dFdx(h)*ax+dFdy(h)*az));
        vec3 R=reflect(-v,n);float facing=max(0.,dot(n,v)),rim=pow(1.-facing,3.);
        vec3 sky=mix(uHorizon,uAmb,.44+.46*n.y);
        vec3 radiance=skyRadianceAt(skyProbeUV(normalize(vec3(R.x,max(.025,R.y),R.z))),mix(2.65,.95,eye));
        float top=smoothstep(-.36,.89,n.y+.18*n.z);
        float mottle=.51+.29*sin(13.*uv.x+3.5*sin(17.*uv.y))+.20*sin(10.5*uv.y+2.4*cos(8.*uv.x));
        vec3 albedo=vC*mix(.59,1.15,mottle)*(1.-.25*hide.y+.17*hide.x);
        vec2 lens=vec2(p.z-.344,p.y-.231+.15*(p.z-.344));
        float cornea=0.;
        if(eye>.5){
          float iris=length(lens/vec2(.066,.050)),pupil=length((lens-vec2(.002,.002))/vec2(.030,.030));
          float fibre=.71+.29*sin(atan(lens.y,lens.x)*27.+4.8*iris);
          vec3 pigment=mix(vec3(.009,.010,.009),vec3(.235,.155,.071)*fibre,
                           smoothstep(.89,1.09,pupil)*(1.-smoothstep(.78,1.,iris)));
          cornea=1.-smoothstep(.76,.95,length(lens/vec2(.12,.066)));
          albedo=mix(albedo,pigment,cornea);
        }
        vec3 c=albedo*((.014+sky*1.61)*(.24+.76*top)+1.72*uMoonCol*max(0.,dot(n,uMoon))+.94*uSunCol*max(0.,dot(n,uSun)));
        float wet=.034+.24*rim+.055*hide.x+.026*eye;
        c+=radiance*wet*smoothstep(-.38,.28,R.y);
        vec3 opening=normalize(vec3(uMythBearing.x,.14,uMythBearing.y));
        vec3 windowLight=min(skyRadianceAt(skyProbeUV(normalize(vec3(uMythBearing.x,.042,uMythBearing.y))),2.),vec3(.92))*uMythBank.x;
        vec3 halfKey=normalize(opening+v);
        float film=pow(max(0.,dot(n,halfKey)),mix(13.,56.,eye));
        c+=windowLight*(albedo*(.13+.82*max(0.,dot(n,opening)))+film*(.095+.23*rim+.24*eye));
        // Narrow patches of open sky reflected in wet scutes and along the
        // knuckles. Their position follows both the viewer and surface normal.
        vec3 skylight=max(radiance,.57*sky);
        float sheen=pow(max(0.,dot(n,normalize(v+vec3(.08,.91,.39)))),12.);
        float glints=sheen*(.20+.42*hide.x+.15*fine.x)*(.40+.60*resolve);
        c+=skylight*glints*(1.-eye);
        if(cornea>.0){
          float pin=length((lens-vec2(.014,.019))/vec2(.012,.008));
          c+=skylight*(1.-smoothstep(.34,1.,pin))*cornea*.92;
        }
        float gloss=mix(37.,85.,eye);
        c+=(.13+.32*rim)*(uMoonCol*pow(max(0.,dot(n,normalize(v+uMoon))),gloss)+uSunCol*pow(max(0.,dot(n,normalize(v+uSun))),gloss));
        c=mix(uFog,c,exp(-uFogDensity*length(vP-uEye)));
        o=vec4(c,1.);
      }`,'reef swimmers');
    const grid=[],indices=[];
    for(let j=0;j<=25;j++)for(let i=0;i<=16;i++){
      grid.push(i/8-1,j/12.5-1);
      if(i<16 && j<25){const k=j*17+i;indices.push(k,k+1,k+17,k+17,k+1,k+18);}
    }
    this.waterMesh=makeVAO([{loc:0,size:2,data:new Float32Array(grid)}],new Uint16Array(indices));
    this.waterMesh.count=indices.length;
    this.wake=sceneProgram(PREC+OCEAN_UNI+`
      layout(location=0) in vec2 aGrid;
      uniform mat4 uVP; uniform vec4 uDirection; uniform vec2 uRest;uniform float uLength;
      out vec2 vWake;
      void main(){
        vec2 f=uDirection.zw,side=vec2(f.y,-f.x);
        vec2 plane=side*(aGrid.x*2.75)+f*(aGrid.y*4.7-3.45);
        vec3 water=nearWavePoint(uRest+plane*uLength,0.);
        vec2 offset=(water.xz-uDirection.xy)/uLength;
        vWake=vec2(dot(offset,side),dot(offset,f));
        gl_Position=uVP*vec4(water+vec3(0.,.027,0.),1.);
      }`,PREC+`
      in vec2 vWake;uniform vec3 uLight;uniform vec2 uStroke;uniform vec4 uPalm;out vec4 o;
      float salt(vec2 p){
        vec2 cell=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        vec4 a=fract(sin(dot(cell,vec2(23.31,75.11))+vec4(0,23.31,75.11,98.42))*13218.7);
        return mix(mix(a.x,a.y,f.x),mix(a.z,a.w,f.x),f.y);
      }
      float edgeAt(vec2 p,vec2 r){return (length(p/r)-1.)*min(r.x,r.y);}
      void main(){
        float aft=.56-vWake.y;
        float x=abs(vWake.x),side=sign(vWake.x);
        float width=.030+.040*max(0.,aft)+.65*fwidth(x);
        float arm=.10+.41*sqrt(max(0.,aft))+.115*aft;
        float bend=.054*sin(2.3*aft+uStroke.x+.75*side);
        float crestOffset=(x-arm-bend)/width, troughOffset=crestOffset+1.65;
        float crest=exp(-crestOffset*crestOffset), trough=exp(-troughOffset*troughOffset);
        float broken=.49+.51*smoothstep(-.49,.62,sin(3.2*aft-uStroke.x+.8*side)+.55*sin(8.7*aft+1.5*side));
        float linger=exp(-.34*aft)*smoothstep(0.,.29,aft)*broken*uStroke.y;
        vec2 eddy=(vWake-vec2(1.43*uPalm.x,-1.10))*vec2(1.09,.85);
        float r=length(eddy),seam=(r-.26-.30*uPalm.y)/max(.035,fwidth(r));
        float curl=exp(-seam*seam)*uPalm.y*(.20+.80*smoothstep(-.22,.27,-eddy.y))*uStroke.y;
        // White water gathers against the upstream cheek and splits into fines
        // on the open side of the hand. Islands, the animal and waves retain depth.
        vec2 head=vWake-vec2(.065*uPalm.x,.115);
        float skull=edgeAt(head,vec2(.46,.73));
        float shoulder=edgeAt(vWake-vec2(0.,-1.23),vec2(.43,.61));
        vec2 hand=vec2((vWake.x*uPalm.x-1.30),vWake.y+.99);
        hand.y+=.61*hand.x;
        float palm=edgeAt(hand,vec2(.52,.47))+.31*(1.-uPalm.z);
        float edge=min(skull,min(shoulder,palm));
        float drift=.045*uStroke.x;
        float large=salt(vWake*9.+vec2(.2*drift,drift)),grit=salt(vWake*31.-vec2(drift,.1*drift));
        float air=salt(vWake*73.+2.4*large);
        float displace=.070*(large-.5)+.042*(grit-.5);
        float filmOffset=(edge-.025-displace)/(.050+.065*large);
        float film=exp(-filmOffset*filmOffset);
        float lace=film*smoothstep(.49,.72,.56*grit+.24*air+.42*large);
        float line=exp(-38.*abs(edge-.074-displace))*(.23+.56*grit);
        float debris=exp(-5.8*max(0.,edge))*(1.-smoothstep(.42,.95,edge))
                    *smoothstep(.70,.87,.56*grit+.44*air)*smoothstep(.02,.14,edge);
        float contact=.32+.68*smoothstep(.23,.75,salt(vWake*3.9+vec2(.08*drift,1.7))+.11*side);
        float froth=min(.81,(.62*lace+.23*line)*contact+.46*debris)*uStroke.y*uPalm.w;
        float a=linger*(.53*crest+.42*trough)+.24*curl;
        vec3 c=uLight*(linger*(.43*crest+.013*trough)+.17*curl);
        o=vec4(c*(1.-froth)+uLight*(1.13+.76*air)*froth,min(.96,froth+a*(1.-froth)));
      }`,'reef swimmer wakes');
  },
  update(){
    this.heads.length=this.bodies.length=0;
    this.night=1-smooth(-.115,.035,Sky.sunDir[1]);
    const cx=Globe.dx(devilReef.x-Waves.originX),cz=devilReef.z-Waves.originZ;
    if(!this.night) return;
    const distance=Math.hypot(Cam.pos[0]-cx,Cam.pos[2]-cz);
    let geometry=nearbyScenery.get(devilReef.id);
    if(distance<700 && !geometry)
      geometry=requestScenery(devilReef.id,devilReef.x,devilReef.z,1100,this.modelRows());
    if(distance>320 || !geometry?.mesh) return;
    const t=S.simT;
    for(const [rad,offset,speed,phase,size] of this.tracks){
      const a=offset+t*speed/rad, stroke=t*(1.47+.052*phase)+phase;
      const x=cx+rad*Math.sin(a),z=cz+rad*Math.cos(a);
      const heading=a+Math.PI/2*(speed>0?1:-1);
      const breathPhase=(size>1.4 ? .32 : .52)*t+phase+.29*Math.sin(.24*t+phase);
      const breath=.5+.5*Math.sin(breathPhase);
      const boatSpace=M4.xform(Boat.inv,[x,Boat.y,z]);
      const hullGap=Math.hypot(boatSpace[0],Math.max(0,Math.abs(boatSpace[2])-.35*Boat.ship.length))-.5*Boat.ship.beam;
      const avoid=1-smooth(.55*size,1.38*size+.45,hullGap);
      const surface=this.night*(1-avoid),rest=[0,0],sea=Waves.height(x,z,rest);
      const y=sea+size*(-.34+.31*smooth(.23,.72,breath)-.57*(1-smooth(.01,.32,breath))-1.1*(1-surface));
      const yaw=heading+.040*Math.sin(stroke)+.12*Math.sin(.21*t+phase);
      const toBoat=Math.atan2(Boat.x-x,Boat.z-z);
      const turn=clamp(angWrap(toBoat-yaw),-.32,.32)*smooth(.34,.90,breath)*(1-smooth(16,49,Math.hypot(Boat.x-x,Boat.z-z)));
      const model=M4.trs([x,y,z],yaw,.035*Math.cos(stroke)-.018*breath,.056*Math.sin(stroke));
      for(let j=0;j<12;j++)model[j]*=size;
      if(surface<=.01)continue;
      const waveAt=(lx,lz)=>{
        const p=M4.xform(model,[lx,0,lz]);
        return Waves.height(p[0],p[2])-sea-(p[1]-model[13]);
      };
      const forwardWater=waveAt(.84*Math.sin(turn),.84*Math.cos(turn)-.26);
      const crown=M4.xform(model,[.60*Math.sin(turn),.622+.034*Math.abs(turn),.60*Math.cos(turn)-.26]);
      crown[1]+=forwardWater*smooth(0,.60,.34);
      const crownSea=Waves.height(crown[0],crown[2]);
      if(crown[1]>crownSea+.05)this.heads.push(crown);
      const wake=surface*(.29+.71*smooth(crownSea-.24,crownSea+.33,crown[1]));
      if(wake>.01){
        const arm=[smooth(.22,.81,Math.cos(breathPhase-1.40)),smooth(.12,.74,Math.cos(breathPhase-1.76)),phase<1||phase>4?1:-1];
        const reentry=Math.max(0,Math.sin(breathPhase-2.12))*4*arm[1]*(1-arm[1]);
        // A hand two metres from the cranium can be on the other face of a wave.
        // Keep the intentional dive while following that local water height.
        const handWater=[waveAt(1.02,-.80),waveAt(1.68,-.90),waveAt(-1.02,-.80),waveAt(-1.68,-.90)];
        const spineWater=[waveAt(0,-1.30),forwardWater];
        this.bodies.push({x,z,rest,sea,model,stroke,turn,arm,reentry,wake,handWater,spineWater,size,dx:Math.sin(yaw),dz:Math.cos(yaw)});
      }
    }
  },
  draw(vp,eye,mirrored){
    if(!this.bodies.length || !inView(vp,Globe.dx(devilReef.x-Waves.originX),devilReef.z-Waves.originZ,73,6))return;
    const mesh=nearbyScenery.get(devilReef.id)?.mesh;
    if(!mesh)return;
    const p=this.skin;
    gl.useProgram(p.p);common(p);setU(p,'uVP',vp);setU(p,'uEye',eye);setU(p,'uAmb',Sky.ambTop);
    gl.uniform1i(p.u.uSkyReflection,4);
    setU(p,'uHorizon',Sky.hor);setU(p,'uMoon',Sky.moonDir);setU(p,'uMoonCol',Sky.moonCol);
    setU(p,'uSun',Sky.sunDir);setU(p,'uSunCol',Sky.sunCol);setU(p,'uFog',Sky.fogCol);setU(p,'uFogDensity',Weather.cur.fog);
    gl.bindVertexArray(mesh.vao);
    for(const animal of this.bodies){
      setU(p,'uModel',animal.model);setU(p,'uSea',[animal.sea,+mirrored]);setU(p,'uStroke',[animal.stroke,animal.turn]);setU(p,'uLiftArm',animal.arm);
      setU(p,'uHandWater',animal.handWater);setU(p,'uSpineWater',animal.spineWater);
      gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    }
    if(mirrored)return;
    const w=this.wake;gl.useProgram(w.p);Waves.bind(w);setU(w,'uVP',vp);
    setU(w,'uLight',add3(scale3(Sky.ambTop,1.55),scale3(add3(Sky.hor,Sky.moonCol),.83)));
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.bindVertexArray(this.waterMesh.vao);
    for(const animal of this.bodies){
      setU(w,'uDirection',[animal.x,animal.z,animal.dx,animal.dz]);setU(w,'uRest',animal.rest);
      setU(w,'uStroke',[animal.stroke,animal.wake]);
      const exposed=smooth(-.11,.18,(animal.model[13]-animal.sea)/animal.size+.19);
      setU(w,'uLength',animal.size);setU(w,'uPalm',[animal.arm[2],animal.reentry,animal.arm[1],exposed]);
      gl.drawElements(gl.TRIANGLES,this.waterMesh.count,gl.UNSIGNED_SHORT,0);
    }
    gl.depthMask(true);gl.disable(gl.BLEND);
  },
};

export { DriftIce, ReefSwimmers };
