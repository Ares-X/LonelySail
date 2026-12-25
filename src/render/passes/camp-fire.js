import sceneLabels from '../../core/scene-identifiers.js';
import { COLOR_FORMAT } from '../context.js';
import { TAU, clamp, dot3, scale3 } from '../../core/math.js';
import { State, beginPass, bindTexture, drawFS, endPass, makeTarget, makeTexture, setU } from '../gpu.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { cloudNoise } from '../static-targets.js';
import { RT, renderProfiles } from '../targets.js';
import { Storm } from '../../world/storm.js';
import { Cam } from '../../voyage/camera.js';
import { CampShore } from '../../voyage/aboard.js';

// How high above the hearth the smoke is followed, and how far it and the flames spread to each side.
const TOP=2.45, SPREAD=.82;
const wood=new Float32Array(5*4);
// Both ends of every piece on the fire in plan, turned from the site's axes to the world's. A place not taken lies out of reach.
function woodInWorld({fire,wood:pieces,axes:[ux,uz,vx,vz]}) {
  for(let i=0;i<5;i++) {
    const piece=i<Math.max(1,fire.billets) && pieces[i];
    wood.set(piece ? [piece.u*ux+piece.v*vx,piece.u*uz+piece.v*vz,piece.endU*ux+piece.endV*vx,piece.endU*uz+piece.endV*vz] : [9,9,9,9],i*4);
  }
  return wood;
}

// Sparks. Each of the places throws one after another; when and where follows from the fire's clock alone, so a paused or
// repeated moment shows the same ones. Few rise from a steady fire. A log dropped on it throws up a handful.
const SPARKS=24, streaks=new Float32Array(SPARKS*4), glows=new Float32Array(SPARKS*4);
const chance=(i,k,n)=>{const s=Math.sin(i*127.1+k*311.7+n*74.7)*43758.5453;return s-Math.floor(s);};
function sparkAt(i,turn,age,lean) {
  const angle=TAU*chance(i,turn,1), from=.22*Math.sqrt(chance(i,turn,2)), rise=1.7+1.9*chance(i,turn,3);
  const y=.06+rise*(1-Math.exp(-1.15*age))/1.15, out=from*(1+.9*age), curl=.10*y*Math.sin(5.1*age+TAU*chance(i,turn,4));
  const bend=y*y/(1+y);
  return [out*Math.cos(angle)+lean[0]*bend+lean[2]*y+curl*Math.sin(angle),y,out*Math.sin(angle)+lean[1]*bend+lean[3]*y-curl*Math.cos(angle)];
}
function drawSparks({elapsed,fire,firePoint,hearth},[left,bottom],lean) {
  const m=Cam.vp, project=([x,y,z])=>{
    x+=firePoint[0];y+=firePoint[1];z+=firePoint[2];
    const w=m[3]*x+m[7]*y+m[11]*z+m[15];
    return [((m[0]*x+m[4]*y+m[8]*z+m[12])/w*.5+.5)*RT.w-left,((m[1]*x+m[5]*y+m[9]*z+m[13])/w*.5+.5)*RT.h-bottom,w];
  };
  glows.fill(0);
  // Under a hood they go up the flue.
  if(hearth)return;
  for(let i=0;i<SPARKS;i++) {
    const period=1.15+.8*chance(i,0,9), clock=elapsed/period+chance(i,0,8), turn=Math.floor(clock), age=(clock-turn)*period;
    const life=.45+.65*chance(i,turn,5), landed=fire.feedAge===null ? -1 : fire.feedAge-age;
    const share=.16*fire.flame+(landed>=0 ? .95*Math.exp(-landed/.9) : 0);
    if(age>life || chance(i,turn,6)>share)continue;
    const head=project(sparkAt(i,turn,age,lean)), tail=project(sparkAt(i,turn,Math.max(0,age-1/40),lean));
    if(head[2]<.2 || tail[2]<.2)continue;
    streaks.set([head[0],head[1],tail[0],tail[1]],i*4);
    // They are a millimetre or two across, but never less than the eye would catch.
    glows.set([head[2],Math.max(.45,.0014*Cam.proj[5]*RT.h/head[2]),(2.2+2.2*chance(i,turn,7))*(1-(age/life)**2)],i*4);
  }
}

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
  pixels(center,{min,max}){
    const m=Cam.vp;
    let x0=1,y0=1,x1=-1,y1=-1,near=0,outside=15;
    for(let i=0;i<8;i++){
      const x=center[0]+(i&1?max:min)[0],y=center[1]+(i&2?max:min)[1],z=center[2]+(i&4?max:min)[2];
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
    const s=CampShore.fire;
    if(!s || Math.max(s.light.intensity,s.light.coalHeat,s.light.smoke)<.002)return null;
    const {windX,windZ}=s.weather, {localX,localZ}=s.light;
    const lean=[clamp(windX*.044,-.56,.56),clamp(windZ*.044,-.56,.56),localX,localZ];
    // The column bends with the wind, and the box round it reaches as far as its top does.
    const top=[0,1].map(i=>lean[i]*TOP*TOP/(1+TOP)+lean[i+2]*TOP);
    const box={min:[Math.min(0,top[0])-SPREAD,-.12,Math.min(0,top[1])-SPREAD],max:[Math.max(0,top[0])+SPREAD,TOP,Math.max(0,top[1])+SPREAD]};
    const rect=this.pixels(s.firePoint,box);
    return rect && {s,rect,lean,box};
  },
  // After the scene pass has ended and resolved.
  draw({s,rect,lean,box},timer){
    const [steps,limit]=RT.profile===renderProfiles.high ? [40,768] : RT.profile===renderProfiles.medium ? [24,384] : [12,192];
    const [x,y,w,h]=rect, scale=Math.min(1,limit/Math.max(w,h));
    const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale));
    const uv=[x/RT.w,y/RT.h,w/RT.w,h/RT.h],projZ=[Cam.proj[10],Cam.proj[14]];
    this.prepare(limit);
    timer?.begin('campFire');
    const p=PR.campFlame,l=s.light;
    bindTexture(p,'uDepth',RT.sceneDepth);bindTexture(p,'uNoise',cloudNoise);setU(p,'uSteps',steps);
    setU(p,'uRect',uv);setU(p,'uProjZ',projZ);setU(p,'uInvRotationVP',Cam.invVProt);setU(p,'uForward',Cam.dir);
    setU(p,'uOrigin',[Cam.pos[0]-s.firePoint[0],Cam.pos[1]-s.firePoint[1],Cam.pos[2]-s.firePoint[2]]);
    setU(p,'uLean',lean);setU(p,'uBoxMin',box.min);setU(p,'uBoxMax',box.max);setU(p,'uWood',woodInWorld(s));
    setU(p,'uTime',s.elapsed%4096);setU(p,'uFire',[l.height,l.intensity,l.smoke,l.heat]);setU(p,'uTint',[l.red,l.green,l.blue]);
    setU(p,'uSmokeColor',scale3(Sky.fogCol,.30+.15*Storm.flash));
    beginPass(this.target.fbo,{label:'camp fire volume',viewport:[0,0,width,height]}); drawFS(p); endPass();
    // This colour-only target can sample the resolved depth even on single-sample devices.
    const q=PR.campFire;
    bindTexture(q,'uFireImage',this.target.tex);bindTexture(q,'uDepth',RT.sceneDepth);
    setU(q,'uProjZ',projZ);setU(q,'uRect',uv);setU(q,'uSize',[width,height]);
    drawSparks(s,rect,lean);
    setU(q,'uExtent',[w,h,dot3(s.firePoint.map((v,i)=>v-Cam.pos[i]),Cam.dir)+1.2]);setU(q,'uSparks',streaks);setU(q,'uSparkGlow',glows);
    beginPass(RT.mistComposite,{label:'camp fire composite',viewport:[x,y,w,h]}); drawFS(q,State.blended); endPass();
    this.stats.draws+=2;this.stats.lastSteps=steps;
    timer?.end();
  }
};

export { CampFirePass };
