import { canvas } from '../context.js';
import { State, beginPass, bindTexture, canvasTarget, drawFS, endPass, makeTarget, makeTexture, setU } from '../gpu.js';
import { PR } from '../programs.js';

// The shared pixel palette (LonelySail-Assets asset-production §8) in display sRGB: seven ink-teal steps for shadow, water
// and night sky, six ochre and cream steps for lamplight, wood, stone and paper. The accents (lamp amber for what can be
// used, rust for danger, sick green for the uncanny) are drawn by hand and never come out of a live frame.
export const pixelPalette={
  ink:['#0a1418','#11232a','#1a3239','#24454c','#33606a','#4f8388','#7fa9a4'],
  ochre:['#2b1f17','#4a3526','#74563a','#a58058','#cfb185','#ece0c2'],
  amber:'#f2a444', rust:'#9c3f2b', uncanny:'#6f8a4a'
};
// The same thirteen steps by day: the inks lighter and greyer at the top, so morning mist and overcast sky land on a step of
// their own rather than dithering between a teal and a cream; the ochres warmer.
const dayPalette={
  ink:['#152429','#22383f','#304d55','#43666c','#628787','#93aeaa','#c3d0cb'],
  ochre:['#3b2b1f','#5e4632','#876a48','#b39470','#d8c3a0','#f2ead6']
};
const rgb=palette=>[...palette.ink,...palette.ochre].map(hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));
const NIGHT=rgb(pixelPalette), DAY=rgb(dayPalette);

// Ashore, and while the harbour landing dissolves, the composite draws into a frame of the canvas's size and this pass
// carries it to the canvas in whole art pixels snapped to the palette. Aboard no frame is held and the composite draws
// straight to the canvas; the two pipelines stay compiled, so going back aboard draws at once.
export const LandingPass={
  block:1, quantize:0, soak:9, day:0, spread:.16, light:0, hideRain:false, frame:null,
  get active() { return this.block>1 || this.quantize>0; },
  // The composite's target this frame.
  target() {
    if (!this.active) return canvasTarget;
    const {width,height}=canvas;
    if (this.frame?.tex.width!==width || this.frame?.tex.height!==height) {
      this.release();
      const tex=makeTexture({label:'上岸像素',size:[width,height],format:'rgba8unorm',target:true,filter:{}});
      this.frame={tex,fbo:makeTarget({color:[tex]})};
    }
    return this.frame.fbo;
  },
  // A timed frame (timeNextFrame) reports this pass as 'landing quantize'.
  draw() {
    if (!this.active) return;
    const P=PR.landing, d=this.day;
    bindTexture(P,'uFrame',this.frame.tex);
    setU(P,'uLanding',[this.block,this.quantize,this.soak,this.spread]);
    setU(P,'uLight',[this.light,0,0,0]);
    setU(P,'uPalette',NIGHT.flatMap((c,i)=>[...c.map((v,k)=>v+(DAY[i][k]-v)*d),1]));
    beginPass(canvasTarget,{label:'landing quantize'}); drawFS(P,State.overlay); endPass();
  },
  release() {
    this.frame?.tex.texture.destroy();
    this.frame=null;
  }
};
