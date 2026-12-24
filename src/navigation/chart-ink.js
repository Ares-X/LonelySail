import { drawSeas, etching, vignette } from './chart-seas.js';
import { drawCurrents } from './chart-currents.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { clamp, mulberry32, smooth, TAU } from '../core/math.js';

// Both scales use one survey. Decimetre coordinates are local to each island;
// at the date line we can print the same plate on either edge without a seam.
const plates=CHART_ATLAS;
function line(c,path) { c.stroke(new Path2D(path)); }
function wash(c,path,colour) {
  const shape=new Path2D(path);
  c.fillStyle=colour;c.fill(shape);c.stroke(shape);
}

function fir(c,x,y,s){
  c.save();c.translate(x,y);c.scale(s,s);c.lineWidth=.08;c.strokeStyle='#53381ed9';
  line(c,'M0 -1.95L.04 0M-.48 -.03L.28 .03M-.36 .1L.55 .06');
  c.lineWidth=.059;c.beginPath();
  for(let j=1;j<=17;j++){
    const y=-1.94+j*.095,span=j*(.023+.008*Math.sin(j*5));
    c.moveTo(-span,y+span*.8);c.lineTo(0,y);c.lineTo(span*.95,y+span*.94);
    c.lineTo(span*.43,y+span*.62);
  }
  c.stroke();c.restore();
}

// Make the repeated pen marks once, at print resolution. Their scale follows
// the chart between octaves; no screen-sized noise or terrain sampling.
function pattern(c,width,height,paint) {
  const sheet=document.createElement('canvas');
  sheet.width=width*2;sheet.height=height*2;
  const pen=sheet.getContext('2d');pen.scale(2,2);
  paint(pen,mulberry32(4719));
  return c.createPattern(sheet,'repeat');
}
const waveWidth=612, waveHeight=428;
function breakers(c,random){
  c.lineCap='round';
  // Wrap the ends of long swells across the join of the printed tile.
  const tile=new Path2D();
  for(let i=0;i<328;i++){
    const x=random()*waveWidth,y=random()*waveHeight;
    const length=7+random()**2*66, waves=1+Math.floor(random()**2*5);
    const step=5+random()*4, phase=random()*TAU;
    const crest=u=>y+Math.sin(u/step+phase)*1.45+Math.cos(u/4)*.6;
    for(let k=0;k<waves;k++){
      const start=random()*length*.28, end=length-random()*length*.22;
      tile.moveTo(x+start,crest(start)+k*3);
      for(let u=start+3;u<end;u+=3)tile.lineTo(x+u,crest(u)+k*3+random()*.9);
    }
    if(i%6===0){
      for(let u=0;u<length;u+=1.5+random()){
        const v=crest(u)+waves*2.5;
        tile.moveTo(x+u,v);tile.lineTo(x+u-3-random()*2,v+2+random()*6);
      }
    }
  }
  c.strokeStyle='#57311888';c.lineWidth=.72;
  for(const dx of [0,-waveWidth])for(const dy of [0,-waveHeight]){
    c.save();c.translate(dx,dy);c.stroke(tile);c.restore();
  }
}
function relief(ice){
  return (c,random)=>{
    c.fillStyle=ice?'#fff7e2':'#f6e5c5';c.fillRect(0,0,360,284);
    c.strokeStyle='#7252358a';c.lineWidth=.52;c.beginPath();
    for(let n=0;n<155;n++){
      const x=random()*360,y=random()*284;
      for(let j=0;j<9;j++){
        const u=x+2*j,v=y+Math.sin(j*.4)*2;
        c.moveTo(u,v);c.lineTo(u-3,v+random()*7);
      }
    }
    c.stroke();
  };
}
function topography(c,art,plates,scale,w,h){
  for(const {plate,px,py} of plates){
    const radius=plate.r*scale;
    if(radius<14 || !plate.marks.length)continue;
    const random=mulberry32(Math.round(plate.x+plate.z));
    // At arm's length a whole range reads as a single engraving. Anchor it
    // on a surveyed summit, and separate the peaks as the chart opens out.
    const detail=smooth(70,205,radius);
    if(plate.summit && detail<1){
      const [dx,dy]=plate.summit;
      const size=radius*(plate.ice?1.1:1.98);
      vignette(c,art,plate.ice?16:8,px+dx*scale,py+dy*scale-size*.11,size,size*(plate.ice?.5:.71),.86*(1-detail));
    }
    if(!detail && plate.ice)continue;
    for(const [dx,dy,mountain] of plate.marks){
      const x=px+dx*scale,y=py+dy*scale;
      const size=Math.min(106,radius*(.2+random()*.14));
      const seed=random();
      if(x < -130 || y < -60 || x>w+130 || y>h+130)continue;
      const opacity=(mountain?detail:smooth(26,88,radius))*smooth(0,.42,seed-.49+smooth(165,460,radius)*.65);
      if(!opacity)continue;
      if(mountain){
        const height=size*(1+seed*.51);
        vignette(c,art,plate.ice?16:8,x,y-height*.26,size*2.13,height*1.26,opacity*(plate.ice?.56:.83));
      }else{
        const rng=mulberry32(seed*1e6);
        c.globalAlpha=opacity;
        for(let j=0;j<9;j++)fir(c,x+size*(rng()*1.5-.75),y+size*(j-4)*.07,size*(.13+rng()*.15));
        c.globalAlpha=1;
      }
    }
  }
}
function print(c,pattern,path,x,y,k){
  pattern.setTransform(new DOMMatrix([k/2,0,0,k/2,x,y]));
  c.fillStyle=pattern;c.fill(path);
}

let previous,inks;
export function drawAtlas(sheet,ctx,view,survey,art){
  const {cx,cz,scale,w,h,l,r,t,b}=view;
  const {width,height}=ctx.canvas;
  if(!previous || previous.art!==art || previous.count!==survey?.count || previous.places!==survey?.places || sheet.width!==width || sheet.height!==height ||
     previous.cx!==cx || previous.cz!==cz || previous.scale!==scale || previous.w!==w || previous.h!==h){
    if(sheet.width!==width)sheet.width=width;
    if(sheet.height!==height)sheet.height=height;
    const c=sheet.getContext('2d');
    inks ??= {surf:pattern(c,48,48,(pen,random)=>{
      pen.strokeStyle='#5b30188c';pen.lineWidth=.72;pen.beginPath();
      for(let j=0;j<24;j++){
        const x=j*2+random();pen.moveTo(x+10,0);pen.lineTo(x-10,48);
        pen.moveTo(x+58,0);pen.lineTo(x+38,48);
        pen.moveTo(x-38,0);pen.lineTo(x-58,48);
      }
      pen.stroke();
    }),sea:pattern(c,waveWidth,waveHeight,breakers),land:pattern(c,360,284,relief(false)),ice:pattern(c,360,284,relief(true))};
    c.save();c.scale(width/w,height/h);c.clearRect(0,0,w,h);
    marginalia(c,art,view);
    const bounds=new Path2D();bounds.rect(l,t,r-l,b-t);c.clip(bounds);
    const period=Globe.width*scale;
    const x=w/2-Globe.dx(DEPARTURE.x-cx)*scale,y=h/2-(DEPARTURE.z-cz)*scale;
    // Adjacent wave scales share an octave. Blend only these pen strokes,
    // never the shoreline, to avoid any jump in the paper under a pinch.
    const level=Math.log2(period/waveWidth), repeat=2**Math.floor(level);
    const blend=level-Math.floor(level);
    c.globalAlpha=1-blend;
    print(c,inks.sea,bounds,x,y,period/(waveWidth*repeat));
    c.globalAlpha=blend;
    print(c,inks.sea,bounds,x,y,period/(2*waveWidth*repeat));
    c.globalAlpha=1;
    c.strokeStyle='#8b522729';c.lineWidth=.7;c.beginPath();
    for(let i=0;i<16;i++){
      const angle=TAU*i/16;
      c.moveTo(x,y);c.lineTo(x+Math.cos(angle)*period*2,y+Math.sin(angle)*period*2);
    }
    c.stroke();
    drawSeas(c,art,view,survey);
    drawCurrents(c,view,survey);
    if(period<=2048){
      // One complete turn around the globe. Crop at the same meridian as
      // the live marks, and repeat only the strip crossing the date line.
      const land=overviewLand(art);
      const span=Globe.zSpan*scale,left=x-period/2,top=h/2+(cz-Globe.zCenter)*scale-span/2;
      c.drawImage(land,left,top,period,span);
      if(left>l)c.drawImage(land,left-period,top,period,span);
      if(left+period<r)c.drawImage(land,left+period,top,period,span);
    }else{
      drawLand(c,art,view,x,y,period,repeat);
    }
    c.restore();previous={...view,art,count:survey?.count,places:survey?.places};
  }
  ctx.drawImage(sheet,0,0,w,h);
}

// Coastlines, slopes and trees are independent of the player's discoveries.
// Reuse a single transparent plate at small scales, under the live survey
// mask. Regional and coastal charts retain the full measured paths.
let overview;
function overviewLand(art){
  if(overview?.art===art)return overview.land;
  const land=document.createElement('canvas');
  const w=1024,scale=w/Globe.width,h=Globe.zSpan*scale;
  land.width=1536;land.height=Math.round(h*1.5);
  const c=land.getContext('2d');
  c.scale(land.width/w,land.height/h);
  drawLand(c,art,{w,h,l:0,t:0,r:w,b:h,cx:DEPARTURE.x,cz:Globe.zCenter,scale},
    w/2,(Globe.zMax-DEPARTURE.z)*scale,w,1);
  overview={land,art};
  return land;
}

function drawLand(c,art,{w,h,l,r,t,b,cx,cz,scale},x,y,period,repeat){
  const coast=new Path2D(),ice=new Path2D(),hills=new Path2D(),visible=[];
  for(const plate of plates){
    const radius=plate.r*scale, reach=radius*1.68+10;
    const py=h/2-(plate.z-cz)*scale;
    if(radius<.45 || py+reach<t || py-reach>b)continue;
    const px=w/2-Globe.dx(plate.x-cx)*scale;
    for(let offset=-1;offset<=1;offset++){
      const left=px+offset*period;
      if(left+reach<l || left-reach>r)continue;
      const path=radius<96 ? (plate.small ??=new Path2D(plate.overview)) : (plate.large ??=new Path2D(plate.coast));
      const matrix={a:scale/10,d:scale/10,e:left,f:py};
      (plate.ice?ice:coast).addPath(path,matrix);
      if(radius>18 && plate.hills)hills.addPath(plate.ridges ??=new Path2D(plate.hills),matrix);
      visible.push({plate,px:left,py});
    }
  }
  c.lineJoin='round';
  inks.surf.setTransform(new DOMMatrix([.55,0,0,.55,x,y]));
  for(const outline of [ice,coast]){
    // Stroke first. The opaque non-zero fill buries overlapping headlands.
    // Short, uneven cuts read as combers on the seaward side of the line.
    c.strokeStyle=inks.surf;c.lineWidth=Math.min(18,period*.007);c.stroke(outline);
    for(const [width,ink] of [[14,'#8858290c'],[8,'#80552926'],[4,'#61391436'],[1.55,'#432819ba']]){
      c.lineWidth=width;c.strokeStyle=ink;c.stroke(outline);
    }
    const pitch=period/(waveWidth*repeat);
    print(c,outline===ice?inks.ice:inks.land,outline,x,y,pitch);
  }
  c.lineWidth=.68;c.strokeStyle='#77502c57';c.fillStyle='#7641191b';
  c.fill(hills);c.stroke(hills);
  coast.addPath(ice);c.clip(coast);
  topography(c,art,visible,scale,w,h);
}

export function drawVessel(c,compact){
  if(compact)c.scale(.84,.84);
  c.lineJoin='round';
  c.lineCap='round';
  c.strokeStyle='#743b24';c.lineWidth=.85;
  line(c,'M-8 6Q-8 11 -14 17M8 7Q9 12 15 17M-6 11L-10 18M6 12L10 19M-4 14L-6 18M4 14L6 19');
  const hull=new Path2D('M0 -19Q12 -5 6 13L0 11L-6 13Q-12 -5 0 -19Z');
  c.strokeStyle='#fff0ca';c.lineWidth=4;c.stroke(hull);
  c.fillStyle='#913421';c.fill(hull);c.strokeStyle='#582014';c.lineWidth=1.3;c.stroke(hull);
  c.setLineDash([3,3]);line(c,'M0 -20V-33');c.setLineDash([]);
  wash(c,'M0 -12Q-7 -6 -8 3L0 -1ZM1 -6Q10 0 9 10L1 5Z','#fff1ca');
  line(c,'M0 -20V9M-4 7L4 9M-6 5L-1 3M2 7L5 10');
  c.lineWidth=.58;
  line(c,'M-1 -10Q-3 -4 -6 1M2 -4Q5 4 8 9M-1 -7L-4 0M2 -2L5 6M-5 10L4 11');
}

// Marginal engravings stay outside the ruled chart so they cannot be mistaken
// for live traffic or a hazard. Hide them when the sheet fills the viewport.
function marginalia(c,sheet,{w,h,l}){
  if(l<75 || h<300)return;
  const size=Math.min(260,l*.93,h*.4),alpha=clamp((l-75)/50,0,1);
  etching(c,sheet,6,w-l/2,h*.52,size,size,alpha);
  etching(c,sheet,7,l/2,h*.7,size,size*.86,alpha*.94);
}

let fogInk;
export function drawFogBank(c,l,r,top,bottom,north,south,gx){
  fogInk??=pattern(c,268,98,(pen,rng)=>{
    pen.strokeStyle='#7546238a';pen.lineWidth=.69;
    for(let i=0;i<23;i++){
      const x=rng()*268,y=rng()*98,k=.45+rng()*.55;
      for(const offset of [-268,0,268]){
        pen.save();pen.translate(x+offset,y);pen.scale(k,.63);
        line(pen,'M-45 0h18q0 -5 9 -4q2 -14 17 -11q11 0 13 8q12 -3 15 6h19M-38 4h32m6 0h30M-17 -7q11 -9 19 -1M-3 -12q10 2 8 7');
        pen.restore();
      }
    }
  });
  c.save();
  const wash=c.createLinearGradient(0,north,0,south);
  wash.addColorStop(0,'#f1dcaf');wash.addColorStop(.52,'#dbc396');wash.addColorStop(1,'#f1dcaf');
  const bank=new Path2D();bank.rect(l,top,r-l,bottom-top);
  c.fillStyle=wash;c.fill(bank);
  c.globalAlpha=Math.min(.85,(south-north)/64);
  print(c,fogInk,bank,gx,north,1);
  c.restore();
}
