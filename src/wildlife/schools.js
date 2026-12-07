import { Boat } from '../vessels/boat-state.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { gl } from '../render/context.js';
import { TAU, angWrap, clamp, lerp, mulberry32, smooth } from '../core/math.js';
import { makeFBO, makeTex, makeVAO, program, sceneProgram, setU } from '../render/webgl.js';
import { PREC } from '../shaders/sky.js';
import { OCEAN_UNI } from '../shaders/ocean.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { splash } from '../vessels/sailing.js';
import { Fish } from './flying-fish.js';
import { Birds } from './seabirds.js';
import { Cam } from '../voyage/camera.js';
import { feedingCell, feedingTurn, fishingGroundAt, schoolProfile } from '../fishing/grounds-and-gear.js';
import { FishingEcology } from '../fishing/school-ecology.js';
import { Fishing } from '../fishing/angling.js';
import { FishingVisual } from '../fishing/tackle-renderer.js';
import { S } from '../voyage/state.js';
import { voyageRandom } from '../core/voyage-seed.js';

/* ---------------- lantern jelly bloom ---------------- */
// Each patch samples a submerged animal through its own piece of moving water.
// The same seeded colony is present if the ship turns back or returns by another route.
const LanternJellies = {
  cells:[], cx:NaN, cz:NaN, spacing:15,
  init(){
    const points=[], indices=[];
    for(let z=0;z<5;z++)for(let x=0;x<5;x++){
      points.push(x*.5-1,z*.5-1);
      if(x<4&&z<4){const k=z*5+x;indices.push(k,k+5,k+1,k+1,k+5,k+6);}
    }
    this.mesh=makeVAO([{loc:0,size:2,data:new Float32Array(points)}],new Uint16Array(indices));
    this.mesh.count=indices.length;
    // A seven-by-seven neighborhood with at most four animals per cell.
    this.poses=new Float32Array(49*4*8);this.buffer=Fish.instanceBuffer(this.mesh.vao,this.poses,1,2);
    this.uploadedPoses=[];
    this.shader=sceneProgram(PREC+OCEAN_UNI+`
      layout(location=0) in vec2 aGrid;layout(location=1) in vec4 aHead;layout(location=2) in vec4 aLife;
      uniform mat4 uVP;uniform vec2 uOffset; uniform float uTime;
      out vec3 vWater,vWaterN;flat out vec3 vCenter;flat out vec4 vLife;flat out float vRadius;
      void main(){
        float t=uTime, seed=aLife.x, r=aHead.z;
        vec2 anchor=uOffset+aHead.xy;
        vec2 drift=vec2(1.7*sin(seed+.084*t)+.38*sin(seed*2.+t*.22),1.25*cos(seed+.079*t));
        vec3 water=nearWavePoint(anchor+drift,0.);
        float cycle=t*aLife.y+seed, impulse=pow(.5+.5*cos(cycle),3.);
        // The squeeze pushes the animal up; the relaxed bell sinks back into the swell.
        float lift=.105*sin(cycle+.10)+.037*sin(2.*cycle-.24);
        vCenter=water-vec3(0.,aHead.w+r*(.75+.15*impulse-lift),0.);
        vLife=vec4(cycle,seed,impulse,aLife.w);vRadius=r;
        vec2 q=anchor+drift+aGrid*(3.7*r+1.25);
        vWater=nearWavePoint(q,0.);
        vec3 dx=nearWavePoint(q+vec2(.18,0.),0.)-vWater;
        vec3 dz=nearWavePoint(q+vec2(0.,.18),0.)-vWater;
        vWaterN=normalize(cross(dz,dx));
        gl_Position=uVP*vec4(vWater+vec3(0.,.045,0.),1.);
      }`,PREC+`
      in vec3 vWater,vWaterN;flat in vec3 vCenter;flat in vec4 vLife;flat in float vRadius;
      uniform vec3 uEye,uAmbient,uSunlight; uniform vec2 uVis;out vec4 o;
      float armDistance2(vec3 ro,vec3 rd,vec3 a,vec3 b){
        vec3 axis=b-a,w=a-ro;
        vec3 across=axis-rd*dot(rd,axis), off=w-rd*dot(rd,w);
        float t=clamp(-dot(off,across)/max(.0001,dot(across,across)),0.,1.);
        vec3 delta=off+across*t;
        return dot(delta,delta);
      }
      void main(){
        vec3 eye=uEye-vWater;float range=length(eye);eye/=range;
        float trans=(1.-smoothstep(19.,42.,range))*vLife.w*uVis.y*(.40+.60*max(eye.y,0.));
        if(trans<.002)discard;
        vec3 waterN=normalize(vWaterN);
        vec3 rd=refract(-eye,normalize(mix(vec3(0,1,0),waterN,.73)),.750);
        vec3 ro=(vWater-vCenter)/vRadius;
        float phase=vLife.x, seed=vLife.y, pulse=vLife.z, width=1.-.25*pulse, height=.47+.27*pulse;
        // Tilt the drifting bell and arms into the same current. The field is in animal space.
        float lean=.46+.35*sin(1.8*seed+.16*vLife.x),yaw=seed*2.4;
        mat2 turn=mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw));
        ro.xz=turn*ro.xz;rd.xz=turn*rd.xz;ro.x+=lean*ro.y;rd.x+=lean*rd.y;rd=normalize(rd);
        vec3 scaled=vec3(1./width,1./height,1./width), a=rd*scaled, b=ro*scaled;
        float A=dot(a,a), B=dot(a,b), disc=B*B-A*(dot(b,b)-1.);
        float pixel=min(.14,.40*max(length(dFdx(ro)),length(dFdy(ro))));
        float veil=0., lip=0., canals=0., stomach=0.;
        if(disc>0.){
          float root=sqrt(disc);
          for(int i=0;i<2;i++){
            float t=(-B+(i==0?-root:root))/A;
            vec3 p=ro+t*rd;
            float angle=atan(p.z,p.x),radial=clamp(length(p.xz)/width,0.,1.);
            float lobes=cos(8.*angle+seed+.27*sin(3.*angle));
            float margin=-.023+.057*lobes+.026*sin(2.*angle-phase);
            float lower=smoothstep(margin-.018,margin+.022,p.y);
            if(t<0. || lower<=0.)continue;
            // Backlit mesoglea thickens where the ray grazes the curved bell.
            vec3 normal=normalize(p*scaled*scaled);
            float facing=abs(dot(normal,rd)), wall=.12/max(.24,facing);
            float optical=(1.-exp(-wall))*(.82+.18*lobes*radial);
            float radialFlow=phase-.9*radial-.26*lobes;
            float canalAngle=8.*angle+seed+.24*sin(2.*angle+seed)+.24*sin(4.*radial-angle);
            float stem=.5+.5*cos(canalAngle), fork=.5+.5*cos(2.*canalAngle-.45*lobes);
            float channel=mix(pow(stem,18.),pow(fork,12.),smoothstep(.48,.91,radial));
            float flare=exp(-6.*(p.y-margin))*(.48+.52*lobes*lobes);
            float visible=lower*(i==0?1.:.56);
            veil+=visible*optical;
            lip+=visible*flare*(.45+.55*facing);
            canals+=visible*channel*smoothstep(.16,.43,radial)*(.47+.26*sin(radialFlow))*(.68+.32*flare);
          }
          // The four horseshoe-shaped gonads sit inside the bell. They glow
          // through the outer wall even where the surrounding water is dark.
          vec2 core=(ro+rd*((height*.43-ro.y)/rd.y)).xz/width;
          float quarter=1.5707963, angle=mod(atan(core.y,core.x)+seed+.5*quarter,quarter)-.5*quarter;
          vec2 q=length(core)*vec2(cos(angle),sin(angle))-vec2(.26,0.);
          float ring=length(q/vec2(.140,.115));
          stomach=exp(-6.5*(ring-1.)*(ring-1.))*smoothstep(-.14,-.030,q.x);
          stomach+=.19*exp(-7.*dot(core,core));
        }
        vec2 foot=(ro+rd*((-.80-ro.y)/rd.y)).xz;
        float arms=0.,filaments=0.;
        if(dot(foot,foot)<5.2){
          for(int i=0;i<8;i++){
            bool oral=i>=4;float index=float(i%4);
            float angle=seed+1.5707963*index+(oral?.44:0.);
            vec2 axis=vec2(cos(angle),sin(angle)),across=vec2(-axis.y,axis.x);
            float len=(oral?1.40:1.88)*(.87+.23*sin(seed+2.43*index));
            float radius=oral?.21:.90;
            vec3 prev=vec3(axis.x*radius*width,-.035,axis.y*radius*width);
            vec3 tail=prev+vec3(.66,-len,0.);
            // Most sight rays miss the whole arm. Its largest lateral excursion
            // from this chord is less than one bell radius, including the tip.
            if(armDistance2(ro,rd,prev,tail)>.90)continue;
            for(int j=1;j<=6;j++){
              float d=float(j)/6.,lag=phase-(oral?3.8:4.6)*d;
              float opening=1.-.25*pow(.5+.5*cos(lag),3.);
              float sweep=.66*d*d+.21*d*sin(4.*d+seed);
              vec2 endXZ=axis*(radius*opening+d*(oral?.15:.23)*sin(lag+angle));
              endXZ+=vec2(sweep,.18*d*d*cos(lag*.60+seed));
              endXZ+=across*d*(oral?.22:.34)*sin(lag+index+.95*d);
              vec3 end=vec3(endXZ.x,-d*len*(1.+.065*cos(lag)),endXZ.y);
              // Oral arms fold as broad, soft ribbons; the fine marginal
              // tentacles follow the same pulse a little later and trail off.
              float widthAt=oral?(.10+.061*sin(lag+8.*d+angle))*(1.-.60*d):.027*(1.-.52*d);
              float radius2=widthAt*widthAt+pixel*pixel;
              float signal=exp(-armDistance2(ro,rd,prev,end)/radius2)*widthAt*inversesqrt(radius2)*(1.-.55*d);
              if(oral)arms=max(arms,signal*(.59+.29*cos(lag+7.*d)));
              else filaments=max(filaments,signal);
              prev=end;
            }
          }
        }
        float tissue=veil+.22*lip+.19*canals+.45*stomach+.57*arms+.22*filaments;
        if(tissue*trans<.002)discard;
        float glow=(.66+.34*pulse)*(.80*veil+.18*lip+.33*canals+.41*stomach+.46*arms+.26*filaments);
        vec3 pigment=mix(vec3(.064,.57,.52),vec3(.27,.39,.65),.5+.5*sin(seed*5.));
        vec3 interior=mix(pigment,vec3(.45,.67,.60),.50);
        vec3 reflected=(uAmbient*.64+.22*uSunlight)*vec3(.48,.69,.66)*tissue;
        float alpha=min(.58,tissue*.63)*trans;
        vec3 light=reflected+uVis.x*(pigment*(1.43*glow+.08*tissue)+interior*.20*stomach);
        o=vec4(light*trans,alpha);
      }`,'lantern jellyfish');
  },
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
    if(!this.shader)this.init();
    const ix=Math.floor(x/this.spacing),iz=Math.floor(z/this.spacing);
    if(ix!==this.cx||iz!==this.cz)this.populate(ix,iz,area);
    // A pose is fixed for its cell. The shader animates the drift and pulse,
    // so only a change in draw membership requires updating the GPU buffer.
    let n=0, firstDirty=-1, lastDirty=-1;
    for(const pose of this.cells){
      if(Math.hypot(pose[0]-x,pose[1]-z)>=50)continue;
      if(this.uploadedPoses[n]!==pose){
        this.uploadedPoses[n]=pose;
        this.poses.set(pose,8*n);
        if(firstDirty<0)firstDirty=n;
        lastDirty=n;
      }
      n++;
    }
    this.uploadedPoses.length=n;
    if(!n)return;
    const P=this.shader;gl.useProgram(P.p);Waves.bind(P);setU(P,'uVP',Cam.vp);setU(P,'uEye',Cam.pos);
    setU(P,'uTime',S.simT);setU(P,'uOffset',[ox,oz]);setU(P,'uAmbient',Sky.ambTop);setU(P,'uSunlight',Sky.sunCol);
    setU(P,'uVis',[1-smooth(-.13,.08,Sky.sunDir[1]),1-.76*Math.max(W.storm,.70*W.rain,.70*W.fogA)]);
    gl.bindVertexArray(this.mesh.vao);
    if(firstDirty>=0){
      const start=8*firstDirty, length=8*(lastDirty-firstDirty+1);
      gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER,start*Float32Array.BYTES_PER_ELEMENT,this.poses,start,length);
    }
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
    gl.drawElementsInstanced(gl.TRIANGLES,this.mesh.count,gl.UNSIGNED_SHORT,0,n);
    gl.depthMask(true);gl.disable(gl.BLEND);
  }
};

/* ---------------- fish schools (bait balls) ---------------- */
// Night swimmers belong to world-space shoals. Sample their continuous swim
// paths at earlier simulation times to recover each animal's own phosphor trail.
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
    this.tex=makeTex(this.size,this.size,false);
    gl.bindTexture(gl.TEXTURE_2D,this.tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    this.fbo=makeFBO(this.tex,'星潮航迹 RGBA8');
    this.program=program(PREC+`
      layout(location=0) in vec4 reach; layout(location=1) in vec4 mark;
      uniform float uScale; out vec2 uv; flat out vec4 tag;
      const vec2 corner[6]=vec2[6](vec2(0,-1),vec2(1,-1),vec2(1,1),vec2(0,-1),vec2(1,1),vec2(0,1));
      void main(){
        uv=corner[gl_VertexID]; tag=mark;
        vec2 axis=reach.zw-reach.xy;
        vec2 side=vec2(-axis.y,axis.x)/max(.0001,length(axis));
        gl_Position=vec4((mix(reach.xy,reach.zw,uv.x)+side*uv.y*mark.x)*uScale,0,1);
      }`,PREC+`
      in vec2 uv; flat in vec4 tag; out vec4 o;
      void main(){
        float x=uv.x, y=uv.y, a=abs(y);
        if(tag.z<.5){
          float age=tag.y+(1.-x)*.10;
          float wave=sin(21.*age+tag.w*19.);
          float thread=abs(y-.36*wave);
          float thin=exp(-18.*thread*thread);
          float core=exp(-5.*a*a);
          float grains=.5+.5*cos(63.*age+tag.w*23.+y*5.);
          float breath=smoothstep(.02,.74,grains+.25*wave);
          float fade=pow(max(0.,1.-age),1.62);
          float sparks=pow(max(0.,cos(128.*age+tag.w*11.-y*7.)),5.)*breath;
          o=vec4(fade*(core*.095+thin*.84*breath),0.,fade*thin*(.11*breath+.24*sparks),1.); return;
        }
        float edge, trim, flick=sin(tag.w)*.07;
        if(tag.z<1.5){
          // Fish have a tapered peduncle and two distinct lobes of the tail.
          float bellyX=(x-.65)/.35;
          float body=sqrt(max(0.,1.-bellyX*bellyX))*(.28+.21*x);
          float tail=smoothstep(.0,.10,x)*(1.-smoothstep(.10,.32,x));
          float flank=abs(y-flick*(1.-x));
          float caudal=tail*.73*(.5+.5*smoothstep(.03,.21,flank));
          edge=max(body-flank,caudal-flank);
          trim=1.-smoothstep(.0,.19,abs(edge));
        }else{
          // A ray sweeps broad pectoral fins. The thin whip reaches behind it.
          float swept=x-.095*a*a+.036*sin(tag.w+4.*a)*a;
          float wing=pow(max(0.,1.-abs((swept-.62)/.29)),.73);
          float whip=.042*(1.-smoothstep(.29,.47,x));
          float bellyX=(x-.72)/.28;
          float belly=.22*sqrt(max(0.,1.-bellyX*bellyX));
          edge=max(max(wing,belly),whip)-abs(y-flick*(1.-x));
          float horn=min(.031-abs(a-.115),min(x-.81,.98-x));
          edge=max(edge,horn);
          trim=(1.-smoothstep(.0,.13,abs(edge)))*smoothstep(.35,.62,x);
        }
        float fill=smoothstep(-.07,.055,edge), rim=trim*fill;
        float shoulder=smoothstep(.45,.91,x);
        // Disturbed water catches the leading fin edges and the raised spine.
        // Only a little light reaches the membranes between the radial struts.
        float sheen=.27+.73*smoothstep(-.53,.86,sin(11.*x-4.*y+tag.w*.24));
        float spine=exp(-abs(y)*26.)*smoothstep(.24,.58,x)*(1.-smoothstep(.88,.99,x));
        float ribs=pow(max(0.,cos(29.*x+8.*a+tag.w*.17)),9.)*smoothstep(.12,.48,a);
        float anatomy=fill*(spine*.077+ribs*.055);
        o=vec4(fill*(.025+.055*shoulder),fill*(.009+.027*shoulder)+anatomy+rim*.16*sheen,
               anatomy*.35+rim*(.16+.33*shoulder)*sheen,1.)*tag.y;
      }`,'night swimmers');
    this.vao=gl.createVertexArray(); gl.bindVertexArray(this.vao);
    this.buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER,this.positions.byteLength,gl.DYNAMIC_DRAW);
    for(let i=0;i<2;i++){
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i,4,gl.FLOAT,false,32,i*16);
      gl.vertexAttribDivisor(i,1);
    }
    gl.bindVertexArray(null);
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
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.fbo); gl.viewport(0,0,this.size,this.size);
    gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    gl.useProgram(this.program.p); setU(this.program,'uScale',2/this.span);
    gl.bindVertexArray(this.vao); gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,this.positions,0,this.count*8);
    gl.drawArraysInstanced(gl.TRIANGLES,0,6,this.count);
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,this.tex);gl.generateMipmap(gl.TEXTURE_2D);
  }
};

const Schools = {
  list: [], timer: 18, u: new Float32Array(24), poses: new Float32Array((60*2+6*2)*4), surfacing: [],
  bindPoses(ocean) {
    this.buffer=gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER,this.buffer);
    gl.bufferData(gl.UNIFORM_BUFFER,this.poses.byteLength,gl.DYNAMIC_DRAW);
    gl.uniformBlockBinding(ocean.p,gl.getUniformBlockIndex(ocean.p,'SchoolPoses'),6);
    gl.bindBufferBase(gl.UNIFORM_BUFFER,6,this.buffer);
    gl.bindBuffer(gl.UNIFORM_BUFFER,null);
  },
  update(dt, W) {
    this.timer -= dt;
    const day = Sky.sunDir[1] > 0.02;
    if (this.timer <= 0) {
      this.timer = 24 + voyageRandom() * 42;
      if (this.list.length < 3 && W.storm < .67 && voyageRandom() < (day || W.bio>.4 ? .72 : .36)+.18*W.warm) {
        const f = Boat.fwd(), a = (voyageRandom() - 0.5) * 2.2, d = 32 + voyageRandom() * 96;
        const ca = Math.cos(a), sa = Math.sin(a);
        const dir = [f[0] * ca - f[1] * sa, f[1] * ca + f[0] * sa];
        const sc = { x: Boat.x + dir[0] * d, z: Boat.z + dir[1] * d, R: 9 + voyageRandom() * 14,
          cruise:.28+.35*voyageRandom(), weave:.18+.27*voyageRandom(), vx:0, vz:0, life:140+voyageRandom()*120, t:0, k:0 };
        if (Islands.heightAt(sc.x,sc.z)<-.38) {
          const gx=sc.x+Waves.originX,gz=sc.z+Waves.originZ;
          const ground=fishingGroundAt({x:gx,z:gz}).id;
          Object.assign(sc,schoolProfile(ground,feedingCell(Math.floor(gx),Math.floor(gz)),voyageRandom()<.43));
          sc.schoolId=FishingEcology.roamingId(gx,gz);
          sc.course=sc.heading;
          this.list.push(sc);
          if (day && voyageRandom()<.7) Birds.spawnHunters(sc);
        }
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]; s.t += dt;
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
      if (!s.species || s.k<=.06 || Fishing.shoals.some(survey=>survey.source===s)) continue;
      // Near the boat, actual fins and bodies generate the short contacts.
      // Mid-distance shoals leave a few wider swirls without simulating every fin.
      if (range<48 || Math.hypot(s.x-Cam.pos[0],s.z-Cam.pos[2])<48) this.waterContacts(s,dt,false);
      this.feedingSigns(s,W,range);
    }
  },
  feedingSigns(s,W,range) {
    if (!s.schoolId || s.k<.25) return;
    const period=8.6+.40*s.seed;
    const window=Math.floor((s.t-5+s.seed*.52)/period);
    if (window<0 || window===s.lastFeedingWindow) return;
    s.lastFeedingWindow=window;
    if (range<19 || range>145 || W.storm>.72 || s.boatAlarm>.42 || Sky.sunDir[1]<-.055) return;
    const directionX=Math.sin(s.heading),directionZ=Math.cos(s.heading);
    const radius=clamp(s.R*.40,2.6,4.5);
    const first=(Math.floor(s.seed*97)+window*3)%s.count;
    let emitted=0;
    for (let i=0;i<s.count && emitted<2;i++) {
      const fish=feedingTurn(s,(first+i)%s.count,S.t,radius);
      if (fish.depth>Math.max(.12,.56*fish.length) || Islands.heightAt(fish.x,fish.z)>-.40) continue;
      Fish.surfaceRing(fish.x,fish.z,directionX,directionZ,2,s.seed+i,2.2,s.schoolId);
      if (!emitted) s.feedingSign={window,time:s.t,dx:fish.x-s.x,dz:fish.z-s.z};
      emitted++;
    }
  },
  surfaceTracks:new WeakMap(),
  waterContacts(s,dt,angling) {
    if(dt<=0 || !s.species) return;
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
    for(let i=0;i<s.count;i++) {
      const turn=feedingTurn(s,i,S.t,radius),length=turn.length;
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
        Fish.surfaceRing(hitX,hitZ,dx,dz,entry,s.seed+i,clamp(.34+.66*length,.40,.91),s.schoolId);
        if(entry && speed>.12) {
          const effort=clamp(speed,.12,1.4);
          splash(hitX,hitZ,2+Math.ceil(effort*2),.28+.67*effort,
            .08+.16*length,.26+.12*effort,.026+.036*effort,s.source||s);
        }
      }
      if(prev) {prev.x=gx;prev.z=gz;prev.gap=gap;}
      else track.points[i]={x:gx,z:gz,gap};
    }
  },
  prepareUniforms() {
    this.u.fill(0);
    this.surfacing.length=0;
    this.survey=Fishing.shoals;
    if (!this.list.length && !this.survey.length) return;
    this.poses.fill(0);
    const write=(s,group,angling)=>{
      if (!s.species || (!angling && s.k<.01)) return;
      const originX=angling?Waves.originX:0, originZ=angling?Waves.originZ:0;
      const radius=angling?s.radius:clamp(s.R*.40,2.6,4.5);
      const flank=FishingVisual.color(s.species.color);
      const form=FishingVisual.forms[s.species.shape] || FishingVisual.forms.silver;
      this.poses.set([...flank,form[0]],(120+group)*4);
      this.poses.set([...FishingVisual.color(s.species.belly),form[1]],(126+group)*4);
      const visibility=angling ? s.source?.k ?? 1 : s.k;
      const near=angling?visibility:visibility*(1-smooth(16,32,Math.hypot(s.x-Boat.x,s.z-Boat.z)));
      let extent=0;
      for(let i=0;i<s.count;i++){
        const turn=feedingTurn(s,i,S.t,radius),x=turn.x-originX,z=turn.z-originZ;
        const length=turn.length, slot=group*10+i;
        this.poses.set([x,z,turn.yaw,length*Math.cos(turn.pitch)],slot*4);
        this.poses.set([turn.depth,turn.roll,turn.swim%TAU,turn.amplitude],(60+slot)*4);
        extent=Math.max(extent,Math.hypot(turn.x-s.x,turn.z-s.z)+1.5*length+3.3*Math.max(0,turn.depth));
        // A deep body is visible through refraction. Submit geometry when its fins
        // or pitched nose can actually cross the film near the viewer.
        const crown=(Math.max(form[1],form[2])+.5*Math.abs(Math.sin(turn.pitch)))*length;
        if(near>.01 && turn.depth<crown+.04){
          const water=Waves.height(x,z), y=water-turn.depth;
          this.surfacing.push({species:s.species,x,y,z,water,length,turn});
        }
      }
      this.u.set([s.x-originX,s.z-originZ,extent,visibility],group*4);
    };
    this.list.forEach((s,i)=>{if (!this.survey.some(p=>p.source===s)) write(s,i,false);});
    this.survey.forEach((s,i)=>{if (!s.source || this.list.includes(s.source)) write(s,3+i,true);});
    gl.bindBuffer(gl.UNIFORM_BUFFER,this.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,this.poses);
    gl.bindBuffer(gl.UNIFORM_BUFFER,null);
  },
  shift(dx, dz) { this.list.forEach(s => { s.x -= dx; s.z -= dz; }); }
};

export { LanternJellies, Schools, StarTide };
