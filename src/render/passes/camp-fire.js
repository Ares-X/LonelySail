import sceneLabels from '../../core/scene-identifiers.js';
import { COLOR_FORMAT } from '../context.js';
import { clamp, scale3 } from '../../core/math.js';
import { State, beginPass, bindTexture, drawFS, endPass, makeTarget, makeTexture, setU } from '../gpu.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { cloudNoise } from '../static-targets.js';
import { RT, renderProfiles } from '../targets.js';
import { Storm } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { CampLife } from '../../voyage/aboard.js';

const CampFirePass={
  target:null,
  stats:{draws:0,lastSteps:0,targets:0},
  release(){
    this.target?.tex.texture.destroy();
    this.target=null; this.stats.targets=0; this.stats.lastSteps=0;
  },
  // The small premultiplied volume is a square colour target; the composite writes into the scene colour.
  prepare(size){
    if(this.target?.size===size)return;
    this.release();
    const tex=makeTexture({label:sceneLabels["campfire-volume"],size:[size,size],format:COLOR_FORMAT,target:true,filter:{}});
    this.target={size,tex,fbo:makeTarget({color:[tex]})}; this.stats.targets=1;
  },
  pixels(center){
    const m=Cam.vp;
    let x0=1,y0=1,x1=-1,y1=-1,near=0,outside=15;
    for(let i=0;i<8;i++){
      const x=center[0]+(i&1?1.4:-1.4),y=center[1]+(i&2?2.45:-.12),z=center[2]+(i&4?1.4:-1.4);
      const w=m[3]*x+m[7]*y+m[11]*z+m[15];
      const cx=m[0]*x+m[4]*y+m[8]*z+m[12],cy=m[1]*x+m[5]*y+m[9]*z+m[13];
      outside&=(cx < -w ? 1:0)|(cx > w ? 2:0)|(cy < -w ? 4:0)|(cy > w ? 8:0);
      if(w<=.05){near++;continue;}
      const sx=cx/w,sy=cy/w;
      x0=Math.min(x0,sx);x1=Math.max(x1,sx);y0=Math.min(y0,sy);y1=Math.max(y1,sy);
    }
    if(near===8 || outside)return null;
    if(near){x0=y0=-1;x1=y1=1;}
    const left=clamp(Math.floor((x0*.5+.5)*RT.w),0,RT.w),bottom=clamp(Math.floor((y0*.5+.5)*RT.h),0,RT.h);
    const width=clamp(Math.ceil((x1*.5+.5)*RT.w),0,RT.w)-left,height=clamp(Math.ceil((y1*.5+.5)*RT.h),0,RT.h)-bottom;
    return width>0 && height>0 ? [left,bottom,width,height] : null;
  },
  // This frame's fire, or null when none shows. frame.js ends the scene pass before drawing it: the fire reads the
  // resolved scene depth.
  plan(){
    const s=CampLife.sample();
    if(!s || Math.max(s.light.intensity,s.light.coalHeat,s.light.smoke)<.002)return null;
    const rect=this.pixels(s.firePoint);
    return rect && {s,rect};
  },
  // After the scene pass has ended and resolved.
  draw({s,rect},timer){
    const steps=RT.profile===renderProfiles.high?32:RT.profile===renderProfiles.medium?16:0;
    const limit=steps===32?224:steps===16?144:80;
    const [x,y,w,h]=rect, scale=Math.min(.66,limit/Math.max(w,h));
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    const uv=[x/RT.w,y/RT.h,w/RT.w,h/RT.h],projZ=[Cam.proj[10],Cam.proj[14]];
    this.prepare(limit);
    timer?.begin('campFire');
    const p=PR.campFlame,l=s.light;
    bindTexture(p,'uDepth',RT.sceneDepth);bindTexture(p,'uNoise',cloudNoise);setU(p,'uSteps',steps);
    setU(p,'uRect',uv);setU(p,'uProjZ',projZ);setU(p,'uInvRotationVP',Cam.invVProt);setU(p,'uForward',Cam.dir);
    setU(p,'uOrigin',[Cam.pos[0]-s.firePoint[0],Cam.pos[1]-s.firePoint[1],Cam.pos[2]-s.firePoint[2]]);
    setU(p,'uWind',[clamp(s.weather.windX*.044,-.56,.56),clamp(s.weather.windZ*.044,-.56,.56)]);
    setU(p,'uTime',s.elapsed%4096);setU(p,'uFire',[l.height,l.intensity,l.smoke]);setU(p,'uTint',[l.red,l.green,l.blue]);
    setU(p,'uGlow',[l.heat,l.coalHeat,l.localX,l.localZ]);
    setU(p,'uSmokeColor',scale3(Sky.fogCol,.30+.15*Storm.flash));
    beginPass(this.target.fbo,{label:'camp fire volume',viewport:[0,0,width,height]}); drawFS(p); endPass();
    // This colour-only target can sample the resolved depth even on single-sample devices.
    const q=PR.campFire;
    bindTexture(q,'uFireImage',this.target.tex);bindTexture(q,'uDepth',RT.sceneDepth);
    setU(q,'uProjZ',projZ);setU(q,'uRect',uv);setU(q,'uSize',[width,height]);
    beginPass(RT.mistComposite,{label:'camp fire composite',viewport:[x,y,w,h]}); drawFS(q,State.blended); endPass();
    this.stats.draws+=2;this.stats.lastSteps=steps;
    timer?.end();
  }
};

export { CampFirePass };
