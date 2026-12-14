import { byId, setReadout } from '../ui/dom.js';
import { clamp, smooth } from '../core/math.js';
import { canvas } from '../render/context.js';
import { pixelPalette } from '../render/passes/landing.js';
import { Sky } from '../world/sky.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';

// What the pier scene draws above the live, quantized frame (src/render/passes/landing.js) in whole art pixels: the
// amber outline and corner brackets of what can be used, a stand-in person drawn as a pixel sprite, pixel rain when the
// 3D rain is hidden, and the talk portrait. Its canvas has one pixel per art pixel and is magnified to cover the game
// canvas exactly, so a sprite pixel sits on a palette block.
const hex=value=>[1,3,5].map(i=>parseInt(value.slice(i,i+2),16));
const INK=pixelPalette.ink.map(hex), OCHRE=pixelPalette.ochre.map(hex), AMBER=hex(pixelPalette.amber);
const BAYER=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const css=([r,g,b])=>`rgb(${r},${g},${b})`;
const surface=(w,h)=>Object.assign(document.createElement('canvas'),{width:w,height:h});
// Below this many device pixels of canvas height an art pixel is one canvas pixel.
const ART_HEIGHT=360;

// A stand-in figure, drawn from the palette at the height the camera sees her: an old woman, grey hair, a dark shawl over
// a brown skirt, a glass float held at her waist. Four frames: head and shoulders rise a pixel when she breathes in, and
// her habit, rubbing the float with her right hand, moves the hand across it. dim steps every colour down the palette,
// so at night she stands in the same dark as the quantized frame around her.
function drawFigure(height,dim) {
  const I=i=>INK[Math.max(0,i-dim)], O=i=>OCHRE[Math.max(0,i-dim)];
  const h=Math.max(30,Math.round(height)), w=Math.round(h*.34), frames=[0,1,2,3].map(()=>surface(w+2,h+2));
  frames.forEach((frame,i)=>{
    const breath=i&1, rub=i>>1;
    const g=frame.getContext('2d'), mid=w/2;
    const px=(c,x,y,a=1,b=1)=>{g.fillStyle=css(c);g.fillRect(Math.round(x)+1,Math.round(y)+1,Math.max(1,Math.round(a)),Math.max(1,Math.round(b)));};
    const span=(c,y,half,shift=0)=>px(c,mid-half+shift,y,half*2,1);
    const head=Math.round(h*.135), waist=Math.round(h*.47), up=y=>y<waist ? y-breath : y;
    // Skirt, widening to the hem, with folds in the darker brown and an apron down the front.
    for (let y=waist;y<h-1;y++) {
      const t=(y-waist)/(h-1-waist), half=h*(.10+.055*t);
      span(I(0),y,half+1); span(O(1),y,half);
      for (let x=-half+2;x<half-1;x+=3) if (BAYER[(y&3)*4+((x+20)&3)]>5) px(O(0),mid+x,y);
      span(O(2),y,h*.035);
    }
    px(I(0),mid-h*.09,h-1,h*.06,1); px(I(0),mid+h*.03,h-1,h*.06,1);
    // Shawl from the shoulders to a point below the waist.
    for (let y=head+1;y<waist+h*.06;y++) {
      const t=(y-head-1)/(waist+h*.06-head-1), half=h*(.13-.015*t)*(t<.18 ? .7+t*1.65 : 1), point=h*.13*(1-t)**.6;
      span(I(0),up(y),half+1); span(I(2),up(y),half); px(I(3),mid-half,up(y),2,1);
      if (t>.62) { px(O(1),mid-half,up(y),half-point,1); px(O(1),mid+point,up(y),half-point,1); }
    }
    // Hands and the float at the waist.
    const fy=up(Math.round(h*.40)), fr=Math.max(2,Math.round(h*.045));
    px(O(3),mid-fr-3,fy,3,fr+1);
    px(I(1),mid-fr,fy-1,fr*2,fr*2); px(I(5),mid-fr+1,fy,fr*2-2,fr*2-2); px(I(6),mid-fr+1,fy,2,1); px(O(5),mid-fr+1,fy,1,1);
    px(O(3),rub ? mid-1 : mid+fr,fy+(rub ? -1 : 0),3,fr+1);
    // Head: grey hair drawn back to a bun, the face in ochre with its shadow side.
    const hw=head*.42, top=up(0);
    px(I(0),mid-hw,top-1,hw*2,head+2); px(I(0),mid-hw-1,top,hw*2+2,head);
    px(O(3),mid-hw,top+head*.30,hw*2,head*.68); px(O(2),mid+hw*.25,top+head*.30,hw*.75,head*.68);
    px(I(6),mid-hw,top,hw*2,head*.34); px(I(5),mid-hw,top+head*.3,hw*.35,head*.35); px(I(5),mid+hw*.65,top+head*.3,hw*.35,head*.3);
    px(I(5),mid-hw*.5,top-head*.18,hw,head*.22);
    px(I(0),mid-hw*.55,top+head*.55,1,1); px(I(0),mid+hw*.3,top+head*.55,1,1);
    px(O(2),mid-hw*.2,top+head,hw*.4,2);
  });
  return {frames,w:w+2,h:h+2};
}
// The talk portrait, a 96×128 stand-in bust in the same palette. Marked as a placeholder until #805 delivers her.
function drawPortrait() {
  const w=96, h=128, art=surface(w,h), g=art.getContext('2d');
  const px=(c,x,y,a=1,b=1)=>{g.fillStyle=css(c);g.fillRect(x,y,a,b);};
  for (let y=0;y<h;y++) for (let x=0;x<w;x++) px(BAYER[(y&3)*4+(x&3)]/16<(x+y)/260?INK[0]:INK[1],x,y);
  const disc=(c,cx,cy,rx,ry,keep=()=>true)=>{for(let y=-ry;y<=ry;y++)for(let x=-rx;x<=rx;x++)
    if(x*x/(rx*rx)+y*y/(ry*ry)<=1&&keep(cx+x,cy+y))px(c,cx+x,cy+y);};
  disc(INK[2],48,128,44,30); disc(INK[3],48,128,44,30,(x,y)=>x<40&&BAYER[(y&3)*4+(x&3)]>6);
  disc(OCHRE[2],48,58,19,24); disc(OCHRE[3],48,60,17,22); disc(OCHRE[4],48,60,17,22,(x)=>x<44);
  disc(OCHRE[2],48,60,17,22,(x,y)=>x>56||y<44);
  disc(INK[5],48,42,22,14,(x,y)=>y<50); disc(INK[6],48,40,20,10,(x,y)=>y<44&&BAYER[(y&3)*4+(x&3)]>9);
  px(OCHRE[1],38,56,8,2); px(OCHRE[1],52,56,8,2); px(INK[0],40,59,4,2); px(INK[0],54,59,4,2);
  px(OCHRE[2],48,61,2,8); px(OCHRE[1],42,74,12,1); px(OCHRE[1],40,66,1,6); px(OCHRE[1],57,66,1,6);
  disc(INK[2],48,104,30,10,(x,y)=>y<108); disc(OCHRE[3],36,110,7,5); disc(OCHRE[3],60,110,7,5);
  disc(INK[1],48,108,8,8); disc(INK[6],48,108,6,6,(x,y)=>BAYER[(y&3)*4+(x&3)]>3); px(OCHRE[5],46,105,2,2);
  return art;
}

export const PierScene={
  canvas:null, view:null, block:1, vw:640, vh:360, pan:0, panTarget:0, spots:[], hover:null, figure:null,
  portrait:null, talkAt:-1, caption:null, rain:null, sprite:true, pixelRain:false,
  init(act) {
    this.canvas=byId('pier-scene'); this.act=act;
    this.canvas.addEventListener('pointermove',event=>this.point(event));
    this.canvas.addEventListener('pointerleave',()=>{this.hover=null;});
    this.canvas.addEventListener('click',event=>{this.point(event); if (this.hover) this.act(this.hover);});
    const r=(seed=>()=>(seed=(seed*16807)%2147483647)/2147483647)(4127);
    this.rain=Array.from({length:420},()=>({x:r(),y:r(),speed:.8+.5*r()}));
  },
  // A whole number of canvas pixels to the art pixel, about 360 art pixels tall; the quantize pass uses the same block.
  layout() {
    this.block=Math.max(1,Math.round(canvas.height/ART_HEIGHT));
    this.vw=Math.ceil(canvas.width/this.block); this.vh=Math.ceil(canvas.height/this.block);
    Object.assign(this.canvas,{width:this.vw,height:this.vh});
    const scale=this.block*canvas.clientWidth/canvas.width;
    this.canvas.style.width=this.vw*scale+'px'; this.canvas.style.height=this.vh*scale+'px';
    this.figure=null; this.hover=null; this.pan=this.panTarget=0;
    return this.block;
  },
  // This frame's places in art pixels. project(point) maps a world point to canvas pixels, or null behind the camera.
  place(project,points) {
    const art=p=>{ const q=project(p); return q && [q[0]/this.block,q[1]/this.block]; };
    const box=corners=>{
      const p=corners.map(art).filter(Boolean);
      if (!p.length) return null;
      const xs=p.map(q=>q[0]), ys=p.map(q=>q[1]);
      return [Math.min(...xs)-2,Math.min(...ys)-2,Math.max(...xs)+2,Math.max(...ys)+2];
    };
    const foot=art(points.person.foot), crown=art(points.person.crown);
    if (foot && crown) {
      const height=Math.round(foot[1]-crown[1]), dim=Math.round(2.4*Sky.night);
      if (this.figure?.height!==height || this.figure.dim!==dim) {
        this.figure={...drawFigure(height,dim),height,dim};
        this.figure.outline=this.figure.frames.map(frame=>this.outline(frame));
      }
      Object.assign(this.figure,{x:foot[0],y:foot[1]});
    }
    this.portrait??=drawPortrait();
    const f=this.figure;
    this.spots=[
      ...points.looks.map(look=>({...look,kind:'look',rect:box(look.corners)})),
      {id:'person',kind:'talk',name:'篷下的老妇人',rect:f && (this.sprite ? [f.x-f.w/2,f.y-f.h,f.x+f.w/2,f.y] : box(points.person.corners))},
      {id:'office',kind:'exit',name:'港务处',rect:box(points.office)},
      {id:'aboard',kind:'exit',name:'下到泊位',screen:true}
    ].filter(spot=>spot.rect || spot.screen);
    if (this.hover) this.hover=this.spots.find(spot=>spot.id===this.hover.id) ?? null;
  },
  outline(frame) {
    const {width:w,height:h}=frame, src=frame.getContext('2d').getImageData(0,0,w,h).data, out=surface(w,h), g=out.getContext('2d');
    g.fillStyle=css(AMBER);
    const solid=(x,y)=>x>=0&&y>=0&&x<w&&y<h&&src[(y*w+x)*4+3]>0;
    for (let y=0;y<h;y++) for (let x=0;x<w;x++)
      if (!solid(x,y) && (solid(x+1,y)||solid(x-1,y)||solid(x,y+1)||solid(x,y-1))) g.fillRect(x,y,1,1);
    return out;
  },
  point(event) {
    const r=this.canvas.getBoundingClientRect();
    const x=(event.clientX-r.left)/r.width*this.vw, y=(event.clientY-r.top)/r.height*this.vh;
    this.panTarget=clamp(x/this.vw*2-1,-1,1);
    this.hover=this.caption ? null : this.spots.find(spot=>{
      if (spot.screen) return x<this.vw*.16 && y>this.vh*.82;
      const [x0,y0,x1,y1]=spot.rect;
      return x>=x0 && x<=x1 && y>=y0 && y<=y1;
    }) || null;
    this.canvas.style.cursor=this.hover ? 'pointer' : 'default';
  },
  // A line of the scene in the caption bar. Talking slides the portrait in from the right.
  say(text,talking=false) {
    this.caption=text;
    if (talking && this.talkAt<0) this.talkAt=performance.now();
    if (!talking) this.talkAt=-1;
    setReadout(byId('pier-caption-text'),text);
    byId('pier-caption').hidden=false;
  },
  quiet() { this.caption=null; this.talkAt=-1; byId('pier-caption').hidden=true; },
  // Draw this frame's layer. shown 0–1 brings the layer in with the same Bayer order the dissolve uses.
  draw(now,shown=1) {
    const g=this.canvas.getContext('2d'), t=now*.001, W=Weather.cur;
    g.imageSmoothingEnabled=false;
    g.clearRect(0,0,this.vw,this.vh);
    this.pan+=(this.panTarget-this.pan)*.06;
    const f=this.figure;
    if (this.sprite && f) {
      // Breathing every few seconds; the habit runs for two seconds in every seven.
      const breath=Math.sin(t*1.25)>.2 ? 1 : 0, habit=t%7<2 ? Math.floor(t*3.3)&1 : 0, frame=habit*2+breath;
      const x=Math.round(f.x-f.w/2), y=Math.round(f.y-f.h);
      if (this.hover?.id==='person') g.drawImage(f.outline[frame],x,y);
      g.drawImage(f.frames[frame],x,y);
    }
    // Rain in whole art pixels of the lighter inks, slanted by the wind and as heavy as the sea's.
    const rain=this.pixelRain ? Math.round(this.rain.length*clamp(W.rain*1.25,0,1)) : 0;
    if (rain) {
      const slant=clamp(Math.sin(Waves.windAng),-.6,.6);
      g.fillStyle=css(INK[5]);
      for (let i=0;i<rain;i++) {
        const drop=this.rain[i], y=((drop.y+t*drop.speed*.9)%1)*(this.vh+12)-6, x=((drop.x*this.vw+y*slant)%this.vw+this.vw)%this.vw;
        g.fillRect(Math.round(x),Math.round(y),1,3);
        if (i%5===0) g.fillRect(Math.round(x+slant),Math.round(y+3),1,1);
      }
    }
    const spot=this.hover;
    if (spot && (spot.kind!=='talk' || !this.sprite)) this.brackets(g,spot.screen ? [2,this.vh*.82,this.vw*.16,this.vh-2] : spot.rect);
    setReadout(byId('pier-hover'),spot?.name ?? '');
    if (this.talkAt>=0) {
      const slide=smooth(0,.35,(now-this.talkAt)*.001), x=Math.round(this.vw-(this.portrait.width+12)*slide);
      g.drawImage(this.portrait,x,this.vh-this.portrait.height-34);
    }
    if (shown<1) {
      const image=g.getImageData(0,0,this.vw,this.vh), d=image.data, level=shown*16;
      for (let y=0;y<this.vh;y++) for (let x=0;x<this.vw;x++) if (BAYER[(y&3)*4+(x&3)]>=level) d[(y*this.vw+x)*4+3]=0;
      g.putImageData(image,0,0);
    }
  },
  brackets(g,[x0,y0,x1,y1]) {
    g.fillStyle=css(AMBER);
    const a=Math.round(x0), b=Math.round(y0), c=Math.round(x1), d=Math.round(y1), n=4;
    for (const [x,y,sx,sy] of [[a,b,1,1],[c,b,-1,1],[a,d,1,-1],[c,d,-1,-1]]) {
      g.fillRect(sx>0?x:x-n+1,y,n,1); g.fillRect(x,sy>0?y:y-n+1,1,n);
    }
  }
};
