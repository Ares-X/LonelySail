import {Cam} from '../../voyage/camera.js';
import {State, beginPass, bindTexture, draw, stripQuad, drawFS, endPass, generateMips, resolveMirror, setU} from '../gpu.js';
import {RT, deckTarget} from '../targets.js';
import {PR} from '../programs.js';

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

export function drawShoreRain(shore) {
  const P=PR.shoreRain;
  setU(P,'uVP',Cam.vp);
  setU(P,'uViewport',[RT.w,RT.h]);
  setU(P,'uCam',Cam.pos);
  setU(P,'uEye',shore.eye);
  setU(P,'uLights',shore.lights);
  setU(P,'uWeather',[shore.time,shore.wet,shore.night,shore.storage]);
  draw(P,stripQuad,State.blended,0,4,20800+(shore.crew?352:0));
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
  beginPass(RT.mistComposite,{label:'harbour lamp mist'});
  drawFS(P,State.blended);
  endPass();
}
