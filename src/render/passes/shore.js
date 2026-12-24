import {Color} from 'three';
import {stops, weather} from '../scene/port/grade.js';
import {Cam} from '../../voyage/camera.js';
import {mix3,scale3} from '../../core/math.js';
import {State, canvasTarget, beginPass, bindTexture, draw, stripQuad, drawFS, endPass, generateMips, resolveMirror, setU} from '../gpu.js';
import {RT, deckTarget} from '../targets.js';
import {shadowTex} from '../static-targets.js';
import {PR} from '../programs.js';

// No scene colour copy. Darken the same opaque surface the depth belongs
// to, before air, fire and rain composite over it.
export function drawShoreContact(){
  const p=PR.shoreContact;
  setU(p,'uProjZ',[Cam.proj[10],Cam.proj[14]]);
  setU(p,'uScale',[.5*Cam.proj[0],.5*Cam.proj[5]]);
  bindTexture(p,'uDepth',RT.sceneDepth);
  beginPass(RT.mistComposite,{label:'shore contact'});
  drawFS(p,State.blended);
  endPass();
}

// A second plane at plank height. The sea reflection projects from y=0
// and would put every lamp too far down the boardwalk.
export function reflectQuay(renderer,shore) {
  const sky=shore.fogColor.map(c=>c*shore.storage*.42);
  beginPass(deckTarget(),{clear:[...sky,1],depth:1,label:'wet pier'});
  renderer.drawDeck(Cam);
  endPass();
  if(resolveMirror)resolveMirror(RT.deckTex);
  generateMips(RT.deckTex,'wet pier mips');
  shore.reflection=RT.deckTex;
}

export function drawShoreWeather(shore,raining) {
  const P=PR.shoreRain;
  setU(P,'uVP',Cam.vp);
  setU(P,'uViewport',[RT.w,RT.h]);
  setU(P,'uCam',Cam.pos);
  setU(P,'uEye',shore.eye);
  setU(P,'uLights',shore.lights);
  setU(P,'uWeather',[shore.time,shore.wet,shore.lamp,shore.storage]);
  const smoke=14*shore.flues.length/3;
  setU(P,'uFlues',shore.flues);
  setU(P,'uSmokeCount',smoke);
  // Metres a puff drifts, rises and drifts over its life, and how thick it is.
  setU(P,'uSmoke',[-1.64,2.5,0,.19]);
  setU(P,'uSmokeColor',scale3(mix3([.47,.45,.41],[.123,.165,.22],shore.lamp),shore.storage));
  setU(P,'uGutters',shore.gutters);
  const drops=raining?20800+44*shore.gutters.length/6:0;
  if(smoke+drops)draw(P,stripQuad,State.blended,0,4,smoke+drops);
}

export function drawShoreMist(shore) {
  const P=PR.shoreMist;
  bindTexture(P,'uDepth',RT.sceneDepth);
  setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]);
  setU(P,'uInvRotationVP',Cam.invVProt);
  setU(P,'uForward',Cam.dir);
  setU(P,'uEye',shore.eye);
  setU(P,'uLights',shore.lights);
  setU(P,'uWeather',[shore.time,shore.wet,shore.night,shore.storage]);
  setU(P,'uLamp',shore.lamp);
  setU(P,'uUpland',shore.upland);
  bindTexture(P,'uKeyDepth',shore.key?.map??shadowTex);
  if(shore.key)setU(P,'uKeyVP',shore.key.matrices);
  setU(P,'uRainSky',rainSky);
  setU(P,'uRainFog',rainFog);
  beginPass(RT.mistComposite,{label:'harbour lamp mist'});
  drawFS(P,State.blended);
  endPass();
}

const rainSky=new Color(weather.rain.sky).toArray();
const rainFog=new Color(weather.rain.fog).toArray();
const ramp=keys=>keys.flatMap(key=>[...new Color('#'+key).convertLinearToSRGB().toArray(),0]);
const day=ramp(stops.day), rain=ramp(stops.rain), palette=new Float32Array(day.length);

// Reuse the voyage bloom targets. The spacing is in full-resolution pixels,
// independent of the active quality tier's downsample factor.
export function paintHarbour(shore) {
  const {night,storage}=shore;
  const exposure=(.78-.466*night*shore.wet)/storage;
  const [a,b]=RT.bl;
  const glow=PR.portGlow;
  function blur(source,target,x,y,bright) {
    bindTexture(glow,'uTex',source);
    setU(glow,'uAxis',[x,y]);
    setU(glow,'uBright',bright);
    setU(glow,'uExposure',bright?exposure:1);
    beginPass(target.f,{label:'harbour glow'});
    drawFS(glow);
    endPass();
  }
  blur(RT.sceneTex,a,4.8/RT.w,0,1);
  blur(a.t,b,0,4.8/RT.h,0);
  const P=PR.portPaint;
  for(let i=0;i<palette.length;i++)palette[i]=day[i]+night*(rain[i]-day[i]);
  setU(P,'uPalette',palette);
  setU(P,'uNight',night);
  setU(P,'uStorm',night*shore.wet);
  setU(P,'uExposure',exposure);
  setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]);
  setU(P,'uRes',[RT.w,RT.h]);
  bindTexture(P,'uScene',RT.sceneTex);
  bindTexture(P,'uBloom',b.t);
  bindTexture(P,'uDepth',RT.sceneDepth);
  beginPass(canvasTarget,{label:'harbour paint'});
  drawFS(P);
  endPass();
}
