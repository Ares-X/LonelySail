// The attachment read by the fire is the voyage's resolved opaque depth.
// The small premultiplied volume and colour-only composite have separate FBOs.
const campVolumeFS=PREC+MIST_DEPTH+`
in vec2 vUv;
uniform vec4 uRect,uGlow;
uniform vec3 uFire,uTint,uOrigin,uForward,uSmokeColor;
uniform vec2 uWind;
uniform float uTime;
uniform int uSteps;
uniform mat4 uInvRotationVP;
uniform highp sampler3D uNoise;
out vec4 o;
const vec3 boundsMin=vec3(-1.4,-.12,-1.4),boundsMax=vec3(1.4,2.45,1.4);

// Advection is evaluated in hearth-local metres. All modulation follows simulation time.
vec4 density(vec3 p){
  float y=max(0.,p.y);
  vec2 centre=uWind*y*y/(1.+y)+uGlow.zw*y;
  vec3 q=vec3(p.x-centre.x,p.y,p.z-centre.y);
  vec4 noise=textureLod(uNoise,q*.24+vec3(.21,-uTime*.195,.67),0.);
  vec2 curl=(noise.rg-.5)*(.12+.22*min(y,1.));
  float radius=length(q.xz+curl);
  float height=max(.001,uFire.x), h=y/height;
  float tongue=sin(q.x*19.+q.z*15.+4.5*noise.g+uTime*3.1);
  float width=.245*max(0.,1.-h*.70)+.05*noise.b;
  float body=(1.-smoothstep(width*.38,width+.065,radius))*
    (1.-smoothstep(.47+.24*noise.r,1.02+.16*tongue,h))*smoothstep(-.10,.03,p.y);
  float flame=body*(4.+3.*noise.r)*min(1.,uFire.y);
  float coal=uGlow.y*(1.-smoothstep(.19,.43,length(p.xz)))*
    exp(-abs(p.y+.045)*27.)*smoothstep(.22,.73,noise.r+.23*tongue)*4.;
  float plume=(1.-smoothstep(.10+.09*y,.29+.18*y,radius))*
    smoothstep(.15,.62,y)*(1.-smoothstep(1.3,2.45,y));
  float smoke=uFire.z*.31*plume*smoothstep(.23,.76,noise.g+.18*tongue);
  float alpha=flame+coal+smoke;
  vec3 fireColor=mix(vec3(4.1,.32,.026),vec3(6.7,6.8,3.)*uTint,body*(1.-smoothstep(.10,.85,h)))*(.86+.17*uGlow.x);
  return vec4(flame*fireColor+coal*vec3(2.8,.28,.025)+smoke*uSmokeColor,alpha);
}
void accumulate(inout vec4 total,vec3 p,float stride){
  vec4 d=density(p);
  float a=1.-exp(-d.a*stride);
  total+=vec4(d.rgb/max(d.a,.001),1.)*(1.-total.a)*a;
}
void main(){
  vec2 uv=uRect.xy+vUv*uRect.zw;
  vec3 ray=normalize((uInvRotationVP*vec4(uv*2.-1.,1.,1.)).xyz);
  vec3 inv=sign(ray+vec3(1.e-14))/max(abs(ray),vec3(.00001));
  vec3 lo=(boundsMin-uOrigin)*inv,hi=(boundsMax-uOrigin)*inv;
  vec3 en=min(lo,hi),ex=max(lo,hi);
  float a=max(0.,max(en.x,max(en.y,en.z)));
  float b=min(min(ex.x,min(ex.y,ex.z)),forwardDepth(uv)/max(.01,dot(ray,uForward)));
  o=vec4(0.);
  if(b<=a)return;
  if(uSteps==0){
    // Two intersecting upright cards. Depth clips each sheet independently.
    vec2 t=vec2(-uOrigin.x*inv.x,-uOrigin.z*inv.z);
    float front=min(t.x,t.y),back=max(t.x,t.y);
    if(front>a && front<b)accumulate(o,uOrigin+ray*front,.29);
    if(back>a && back<b)accumulate(o,uOrigin+ray*back,.29);
    return;
  }
  float stride=(b-a)/float(uSteps);
  for(int i=0;i<32;i++){
    if(i>=uSteps || o.a>.992)break;
    accumulate(o,uOrigin+ray*(a+(float(i)+.5)*stride),stride);
  }
}`;

const campUpsampleFS=PREC+MIST_DEPTH+`
in vec2 vUv; uniform sampler2D uFireImage; uniform vec4 uRect; uniform vec2 uSize;
out vec4 o;
void main(){
  vec2 pixel=vUv*uSize-.5, base=floor(pixel), f=fract(pixel);
  float z=forwardDepth(uRect.xy+vUv*uRect.zw),total=0.;o=vec4(0.);
  for(int i=0;i<4;i++){
    vec2 corner=vec2(i&1,i>>1),q=clamp(base+corner,vec2(0.),uSize-1.);
    float nearZ=forwardDepth(uRect.xy+(q+.5)/uSize*uRect.zw);
    vec2 weights=mix(1.-f,f,corner);
    float w=weights.x*weights.y/(1.+abs(nearZ-z)*80.);
    o+=texelFetch(uFireImage,ivec2(q),0)*w;total+=w;
  }
  o/=max(total,.00001);
}`;

const CampFirePass={
  target:null,volume:null,composite:null,
  stats:{draws:0,lastSteps:0,targets:0,programs:0},
  releaseTarget(){
    if(this.target){gl.deleteFramebuffer(this.target.fbo);gl.deleteTexture(this.target.tex);this.target=null;}
    this.stats.targets=0; this.stats.lastSteps=0;
  },
  release(){
    this.releaseTarget();
    if(this.volume || this.composite){
      // A deleted program remains live while it is current (e.g. leaving during a paused frame).
      const current=gl.getParameter(gl.CURRENT_PROGRAM);
      if(current===this.volume?.p || current===this.composite?.p)gl.useProgram(null);
    }
    if(this.volume)gl.deleteProgram(this.volume.p);
    if(this.composite)gl.deleteProgram(this.composite.p);
    this.volume=this.composite=null;this.stats.programs=0;
  },
  prepare(size){
    if(!this.volume){
      try {
        this.volume=sceneProgram(VS_FS,campVolumeFS,'camp flame and smoke');
        this.composite=program(VS_FS,campUpsampleFS,'camp fire composite');
        this.stats.programs=2;
      } catch(error){this.release();throw error;}
    }
    if(this.target?.size===size)return;
    this.releaseTarget();
    const tex=makeTex(size,size,true),fbo=makeFBO(tex,'营火');
    this.target={size,tex,fbo};this.stats.targets=1;
  },
  pixels(center){
    const m=Cam.vp;
    let x0=1,y0=1,x1=-1,y1=-1,near=0;
    for(let i=0;i<8;i++){
      const x=center[0]+(i&1?1.4:-1.4),y=center[1]+(i&2?2.45:-.12),z=center[2]+(i&4?1.4:-1.4);
      const w=m[3]*x+m[7]*y+m[11]*z+m[15];
      if(w<=.05){near++;continue;}
      const sx=(m[0]*x+m[4]*y+m[8]*z+m[12])/w,sy=(m[1]*x+m[5]*y+m[9]*z+m[13])/w;
      x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);
    }
    if(near===8)return null;
    if(near){x0=y0=-1;x1=y1=1;}
    const left=clamp(Math.floor((x0*.5+.5)*RT.w),0,RT.w),bottom=clamp(Math.floor((y0*.5+.5)*RT.h),0,RT.h);
    const width=clamp(Math.ceil((x1*.5+.5)*RT.w),0,RT.w)-left,height=clamp(Math.ceil((y1*.5+.5)*RT.h),0,RT.h)-bottom;
    return width>0 && height>0 ? [left,bottom,width,height] : null;
  },
  draw(resolved,timer){
    const s=CampLife.sample();
    if(!s || Math.max(s.light.intensity,s.light.coalHeat,s.light.smoke)<.002)return resolved;
    const rect=this.pixels(s.firePoint);
    if(!rect)return resolved;
    const steps=RT.profile===renderProfiles.high?32:RT.profile===renderProfiles.medium?16:0;
    const limit=steps===32?160:steps===16?112:80;
    const [x,y,w,h]=rect, scale=Math.min(.66,limit/Math.max(w,h));
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    const uv=[x/RT.w,y/RT.h,w/RT.w,h/RT.h],projZ=[Cam.proj[10],Cam.proj[14]];
    this.prepare(limit);
    timer?.begin('campFire');
    if(!resolved)resolveSea(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.target.fbo);gl.viewport(0,0,width,height);
    const p=this.volume,l=s.light;
    gl.useProgram(p.p);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,RT.sceneDepth);
    gl.uniform1i(p.u.uDepth,0);gl.uniform1i(p.u.uNoise,7);gl.uniform1i(p.u.uSteps,steps);
    setU(p,'uRect',uv);setU(p,'uProjZ',projZ);setU(p,'uInvRotationVP',Cam.invVProt);setU(p,'uForward',Cam.dir);
    setU(p,'uOrigin',[Cam.pos[0]-s.firePoint[0],Cam.pos[1]-s.firePoint[1],Cam.pos[2]-s.firePoint[2]]);
    setU(p,'uWind',[clamp(s.weather.windX*.044,-.56,.56),clamp(s.weather.windZ*.044,-.56,.56)]);
    setU(p,'uTime',s.elapsed%4096);setU(p,'uFire',[l.height,l.intensity,l.smoke]);setU(p,'uTint',[l.red,l.green,l.blue]);
    setU(p,'uGlow',[l.heat,l.coalHeat,l.localX,l.localZ]);
    setU(p,'uSmokeColor',scale3(Sky.fogCol,.30+.15*Storm.flash));drawFS();
    // This colour-only FBO can sample the resolved depth even on single-sample devices.
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistComposite);gl.viewport(x,y,w,h);
    const q=this.composite;gl.useProgram(q.p);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.target.tex);gl.uniform1i(q.u.uFireImage,1);
    gl.uniform1i(q.u.uDepth,0);setU(q,'uProjZ',projZ);setU(q,'uRect',uv);setU(q,'uSize',[width,height]);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);drawFS();gl.disable(gl.BLEND);
    gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);gl.viewport(0,0,RT.w,RT.h);gl.enable(gl.DEPTH_TEST);
    this.stats.draws+=2;this.stats.lastSteps=steps;
    timer?.end();return true;
  }
};
