import { Globe, devilReef, elderBanks, sleeperBank, tabletSite } from '../../world/geography.js';
import { gl } from '../context.js';
import { inView, clamp, dot3, smooth } from '../../core/math.js';
import { makeFBO, makeTex, setU } from '../webgl.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { Weather, elderWeather } from '../../world/weather.js';
import { SleeperPassage } from '../../world/coastlines.js';
import { ReefSwimmers } from '../../wildlife/ice-and-reef.js';
import { PR } from '../programs.js';
import { emptyVAO } from '../scene-resources.js';
import { RT } from '../targets.js';
import { Storm } from '../../world/trail-and-storm.js';
import { Cam } from '../../voyage/camera.js';
import { TempleView } from '../../voyage/temple-view.js';
import { S, underway } from '../../voyage/state.js';
import { drawFS } from './composite.js';

function elderRangeFade(site,dist) {
  // A nearby ship can meet the eye from outside the immersed body.
  const scale=site.scale;
  const near=site.sleeper?smooth(.48*scale,.98*scale,dist):smooth(.90*scale,2.08*scale,dist);
  return near*(1-smooth(2700,4500,dist));
}
// Skin landmarks in the same local frame as the raymarched brow, shoulder and back.
const sleeperFixations=[[-.49,.68,.27],[-.10,.64,.24],[-.35,.42,.29]];
const dagonFixations=[[-.48,.61,.19],[.14,.48,.28],[.67,.49,.17]];
const ElderGaze={
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)'), level:0, time:0,
  site:null, samples:[], visible:null, pressure:0, watch:0, steady:0, dir:[0,0,1],
  focus:[.5,.5], field:[.5,.5,.3,.25], lastField:[.5,.5,.3,.25],
  query:null, pending:null, testedAt:-Infinity, capturedAt:-Infinity, aspect:0,
  consider(site,presence,points,width,height){
    if(presence<.018 || presence<=this.pressure) return;
    const m=Cam.vp, eye=Cam.pos, samples=[];
    let weight=0, sx=0, sy=0, depth=0, best=0;
    for(const p of points){
      const dx=p[0]-eye[0], dz=p[2]-eye[2], y=p[1]-(dx*dx+dz*dz)*7.848e-8;
      const cw=m[3]*p[0]+m[7]*y+m[11]*p[2]+m[15];
      if(cw<=0) continue;
      const u=(m[0]*p[0]+m[4]*y+m[8]*p[2]+m[12])/cw;
      const v=(m[1]*p[0]+m[5]*y+m[9]*p[2]+m[13])/cw;
      const notice=1-smooth(.52,1.,Math.max(Math.abs(u),Math.abs(v)));
      if(notice<=.01) continue;
      const focusWeight=notice*(site===sleeperBank && p===points[0] ? 1+2.5*SleeperPassage.eyeContact : 1);
      samples.push(p); weight+=focusWeight; sx+=focusWeight*u; sy+=focusWeight*v; depth+=focusWeight*cw;
      best=Math.max(best,notice);
    }
    if(presence*best<=this.pressure) return;
    this.site=site; this.pressure=presence*best; this.samples=samples;
    const focal=.5*weight/(depth*Math.tan(Cam.fov*.5));
    this.field=[.5+.5*sx/weight,.5+.5*sy/weight,
      clamp(focal*width*RT.h/RT.w,.025,.53),clamp(focal*height,.025,.43)];
  },
  update(dt,w){
    this.time+=dt;
    const prior=this.site;
    this.site=null; this.pressure=0;
    const weather=elderWeather(w), eye=Cam.pos, aspect=RT.w/RT.h;
    if(underway && !TempleView.active && !document.hidden){
      for(const site of elderBanks){
        if(weather<.005) break;
        const body=site.sleeper?SleeperPassage:site;
        const x=Globe.dx(body.x-Waves.originX), z=body.z-Waves.originZ, k=site.scale;
        const dist=Math.hypot(x-eye[0],z-eye[2]);
        const presence=weather*elderRangeFade(site,dist)*(1-.75*smooth(760,2700,dist))
                       *(site.sleeper?1-.32*Sky.fogReach:.90);
        if(presence<.018 || presence<=this.pressure) continue;
        const probes=site.sleeper ? sleeperFixations : dagonFixations;
        const points=probes.map(([a,b,c])=>[x+k*(body.cos*a+body.sin*c),k*b,z+k*(body.cos*c-body.sin*a)]);
        if(site.sleeper){
          const e=body.eye;
          points[0]=[Globe.dx(e[0]-Waves.originX),e[1],e[2]-Waves.originZ];
        }
        this.consider(site,presence,points,k*(site.sleeper ? .83 : 1.18),k*.51);
      }
      const tx=Globe.dx(tabletSite.x-Waves.originX), tz=tabletSite.z-Waves.originZ;
      const range=Math.hypot(tx-eye[0],tz-eye[2]);
      if(range<180 && tabletSite.reliefSamples){
        const points=tabletSite.reliefSamples.map(([x,y,z])=>[tx+x,y,tz+z]);
        this.consider(tabletSite,.49*(1-smooth(65,180,range)),points,5.6,7.8);
      }
      if(ReefSwimmers.heads.length){
        const points=[];
        let nearest=95;
        for(const head of ReefSwimmers.heads){
          const dx=eye[0]-head[0], dy=eye[1]-head[1], dz=eye[2]-head[2];
          const dist=Math.hypot(dx,dy,dz);
          if(dist>=95) continue;
          nearest=Math.min(nearest,dist);
          // Probe just in front of the wet brow. The hull, reef and waves still mask it.
          const bias=.22/Math.max(.5,dist);
          points.push([head[0]+dx*bias,head[1]+dy*bias+.07,head[2]+dz*bias]);
        }
        const presence=(.31+.10*smooth(1,4,points.length))*ReefSwimmers.night*(1-smooth(29,95,nearest));
        this.consider(devilReef,presence,points,2.4,1.2);
      }
    }
    if(this.site && document.querySelector('dialog[open]')) this.site=null;
    if(this.site!==prior) this.visible=null;
    const seen=this.site && this.visible===this.site;
    const meeting=seen && this.site===sleeperBank ? SleeperPassage.eyeContact*this.pressure : 0;
    this.watch+=(meeting-this.watch)*-Math.expm1(-dt/(meeting>this.watch?1.8:2.6));
    const target=seen?this.pressure:0;
    this.level+=(target-this.level)*-Math.expm1(-dt/(target>this.level?3.2:2.25));
    if(!target && this.level<.003) this.level=0;
    const follow=-Math.expm1(-dt/(seen ? .30 : 1.25));
    for(let i=0;i<2;i++) this.focus[i]+=((seen?this.field[i]:.5)-this.focus[i])*follow;
    const still=dot3(this.dir,Cam.dir)>Math.cos(.23*dt);
    this.steady=seen && still && this.site===prior?this.steady+dt:0;
    this.dir=Cam.dir;
    if(!this.level || this.reducedMotion.matches || TempleView.active || Math.abs(aspect-this.aspect)>.05*this.aspect)
      this.capturedAt=-Infinity;
  },
  testDepth(){
    // The main opaque pass already contains islands, the sea, hull and sails.
    // Poll a previous query without waiting for the GPU or reading pixels back.
    if(this.pending && gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){
      if(this.pending===this.site) this.visible=gl.getQueryParameter(this.query,gl.QUERY_RESULT)?this.site:null;
      this.pending=null;
    }
    if(!this.site || this.pending || this.time-this.testedAt<.16) return;
    this.testedAt=this.time; this.pending=this.site;
    this.query ||= gl.createQuery();
    const p=PR.glow;
    gl.useProgram(p.p); gl.bindVertexArray(emptyVAO);
    setU(p,'uVP',Cam.vp); setU(p,'uEye',Cam.pos); setU(p,'uBeam',[0,0,0]);
    setU(p,'uSize',clamp(RT.h*.008,2,9));
    gl.colorMask(false,false,false,false);
    gl.beginQuery(gl.ANY_SAMPLES_PASSED,this.query);
    for(const point of this.samples){setU(p,'uP',point); gl.drawArrays(gl.POINTS,0,1);}
    gl.endQuery(gl.ANY_SAMPLES_PASSED); gl.colorMask(true,true,true,true);
  },
  remember(){
    if(this.reducedMotion.matches || this.steady<.5 || this.level<.28 || this.pressure<.34
        || this.time-this.capturedAt<.38) return;
    if(!this.texture){
      this.texture=makeTex(192,128,false); this.framebuffer=makeFBO(this.texture,'凝视残像 RGBA8');
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer); gl.viewport(0,0,192,128);
    gl.useProgram(PR.retina.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,RT.sceneTex);
    gl.uniform1i(PR.retina.u.uScene,0); drawFS();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,this.texture); gl.generateMipmap(gl.TEXTURE_2D);
    this.lastField=this.field.slice(); this.lastDir=Cam.dir; this.aspect=RT.w/RT.h;
    this.capturedAt=this.time;
  },
  bind(p){
    const moving=!this.reducedMotion.matches, age=this.time-this.capturedAt;
    const echo=moving && age<7?this.level*(1-smooth(2.2,7,age))
      *smooth(.004,.13,1-dot3(this.lastDir,Cam.dir)):0;
    const phase=this.time;
    const breath=moving ? .49+.30*Math.sin(phase*1.42+.67*Math.sin(phase*.48))+.16*Math.sin(phase*2.18+.8) : .45;
    setU(p,'uGaze',[this.level,breath,moving?1:0,echo]);
    setU(p,'uWatch',this.watch); setU(p,'uFixation',this.focus); setU(p,'uRetinalField',this.lastField);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D,this.texture || RT.sceneTex); gl.uniform1i(p.u.uRetina,3);
  }
};
// Places one offshore figure and loads its uniforms. Null while the weather
// hides it or it lies outside the view.
function bindVeil(site, vp, eye, weather) {
  const w=Weather.cur;
  const body=site.sleeper?SleeperPassage:site;
  const x=Globe.dx(body.x-Waves.originX), z=body.z-Waves.originZ, scale=site.scale;
  const dx=eye[0]-x,dz=eye[2]-z,dist=Math.hypot(dx,dz);
  // On entering the bank the outline dissolves before a hull could reach it.
  const fade=elderRangeFade(site,dist);
  if (fade*weather<.005 || !inView(vp,x,z,scale*2.2,scale*1.55)) return null;
  const co=body.cos, si=body.sin, y=-dist*dist*7.848e-8, p=site.sleeper?PR.sleeper:PR.deepOne;
  gl.useProgram(p.p); gl.bindVertexArray(emptyVAO);
  setU(p,'uVP',vp); setU(p,'uAnchor',[x,y,z]); setU(p,'uTurn',[co,si]); setU(p,'uScale',scale);
  setU(p,'uLocalEye',[(co*dx-si*dz)/scale,(eye[1]-y)/scale,(si*dx+co*dz)/scale]);
  setU(p,'uOverhead',Sky.zen); setU(p,'uMist',Sky.fogCol); setU(p,'uFogDen',w.fog); setU(p,'uRain',w.rain);
  setU(p,'uWeather',weather); setU(p,'uFlash',Storm.flash); setU(p,'uPassFade',fade); setU(p,'uFogReach',site.sleeper?Sky.fogReach:0);
  const age=S.simT+site.phase;
  setU(p,'uT',age);
  if(site.sleeper){
    const bankX=Globe.dx(body.x-site.x)/scale, bankZ=(body.z-site.z)/scale;
    setU(p,'uReefAir',[site.cos*bankX-site.sin*bankZ,site.sin*bankX+site.cos*bankZ,
                       body.cos*site.cos+body.sin*site.sin,body.sin*site.cos-body.cos*site.sin]);
    // All passes sample simulation time. Evaluate these rhythms once per draw,
    // outside the ray marcher; neither camera motion nor the fog drives a limb.
    const breath=age*.36-.8, turn=age*.25-2.9, stroke=age*.57-6.5;
    setU(p,'uMantlePulse',[.8*Math.sin(breath)-.2*Math.sin(2*breath+.4),
                           .8*Math.sin(breath-.73)-.2*Math.sin(2*breath-1.06)]);
    setU(p,'uHeadJoint',[Math.sin(body.lookPitch),1-Math.cos(body.lookPitch),
                         Math.sin(body.lookYaw),1-Math.cos(body.lookYaw)]);
    setU(p,'uWingFold',[.79*Math.sin(breath-.76)+.21*Math.sin(turn-1.05),
                        .76*Math.sin(breath-1.57)+.24*Math.sin(turn-1.6)]);
    setU(p,'uArmStroke',[Math.sin(stroke),Math.sin(stroke-1.12),
                         Math.sin(stroke*.78+2.18),Math.sin(stroke*.78+.93)]);
  }
  setU(p,'uDrift',[Math.sin(Waves.windAng-body.yaw),Math.cos(Waves.windAng-body.yaw)]);
  return p;
}
function drawVeilBounds(frontFaces) {
  gl.enable(gl.CULL_FACE); gl.cullFace(frontFaces?gl.BACK:gl.FRONT);
  gl.drawArrays(gl.TRIANGLES,0,36);
  gl.cullFace(gl.BACK); gl.disable(gl.CULL_FACE);
}
// Evaluating the sleeper's distance field is the dearest work a voyage draws.
// A frame that shows the sleeper first samples the field on a lattice over the
// body. Both views then cross open air on those samples.
let sleeperField=null;
function sampleSleeperField(vp, eye, mirrorVP, mirrorEye, weather) {
  const p=weather>=.005 && (bindVeil(sleeperBank,vp,eye,weather) || bindVeil(sleeperBank,mirrorVP,mirrorEye,weather));
  if (!p) return;
  if (!sleeperField) {
    const tex=makeTex(1152,512,false);
    sleeperField={tex,fbo:makeFBO(tex,'雾中巨影距离场')};
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,sleeperField.fbo); gl.viewport(0,0,1152,512);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  setU(p,'uBake',1); gl.drawArrays(gl.TRIANGLES,0,3); setU(p,'uBake',0);
}
function drawVeils(vp, eye, mirrored, weather) {
  if (weather < .005) return;
  for (const site of elderBanks) {
    const p=bindVeil(site,vp,eye,weather);
    if (!p) continue;
    if (site.sleeper) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,sleeperField.tex); gl.uniform1i(p.u.uField,0); }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(!site.sleeper);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    drawVeilBounds(mirrored);
    gl.disable(gl.BLEND); gl.depthMask(true);
    // The next frame samples the field into this texture with the same program.
    if (site.sleeper) gl.bindTexture(gl.TEXTURE_2D,null);
  }
}

function templeDaylight() {
  return smooth(-.12,.36,Sky.sunDir[1])*(1-.44*Weather.cur.dark);
}
function drawUndersea(x, z) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms || RT.sceneFBO); gl.viewport(0,0,RT.w,RT.h);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  let P = PR.undersea; gl.useProgram(P.p);
  setU(P,'uInvVP',Cam.invVProt); setU(P,'uEye',[Cam.pos[0]-x,Cam.pos[1],Cam.pos[2]-z]);
  setU(P,'uVP',Cam.vp); setU(P,'uCamPos',Cam.pos);
  setU(P,'uDay',templeDaylight()); setU(P,'uElderWeather',elderWeather(Weather.cur));
  setU(P,'uT',S.simT); drawFS();
  P = PR.plankton; gl.useProgram(P.p); setU(P,'uVP',Cam.vp); setU(P,'uSite',[x,z]);
  setU(P,'uT',S.t); setU(P,'uPixels',RT.h);
  setU(P,'uLight',.08+templeDaylight()*(1-.68*elderWeather(Weather.cur)));
  gl.bindVertexArray(emptyVAO); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
  gl.drawArrays(gl.POINTS,0,1650); gl.disable(gl.BLEND); gl.depthMask(true);
}

export { ElderGaze, drawUndersea, drawVeils, sampleSleeperField, templeDaylight };
