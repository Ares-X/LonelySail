import { drawSeas } from './chart-seas.js';
import { DEPARTURE, Globe } from '../world/geography.js';
import { clamp, mulberry32, TAU } from '../core/math.js';

// Both scales use one survey. Decimetre coordinates are local to each island;
// at the date line we can print the same plate on either edge without a seam.
const plates=CHART_ATLAS;
const brown='#472913', paper='#efd9ab';
function line(c,path) { c.stroke(new Path2D(path)); }
function wash(c,path,colour) {
  const shape=new Path2D(path);
  c.fillStyle=colour;c.fill(shape);c.stroke(shape);
}

// Small copperplate vignettes. Hatching follows the shadow side of each ridge.
function ridge(c,x,y,size,random,ice){
  c.save();c.translate(x,y);c.scale(size,size);
  c.lineJoin='round';c.strokeStyle='#4f321ce3';c.lineWidth=.034;
  const summit=random()*.36-.18, slope=.68+random()*.38;
  c.scale(1,slope);
  wash(c,'M-1 0L-.74 -.17L-.55 -.51L-.46 -.49L'+summit+' -1L.24 -.71L.31 -.52L.43 -.56L.72 -.22L1 0Q.2 -.13 0 0T-1 0',ice?'#f6e9cc':'#ead1a2');
  c.lineWidth=.022;
  line(c,'M-.87 0l.51 -.38 .13 -.24 M-.55 -.51l-.11 .3 M-.32 -.16l.17 -.38 .07 .1 .18 -.19 M.43 -.55l.13 .38 .2 .12');
  c.beginPath();
  for(let j=0;j<14;j++){
    const t=j/14, a=summit+(.44-summit)*t, b=-.97+.62*t;
    c.moveTo(a,b);c.lineTo(a-.12+.13*t,b+.26+random()*.09);
    c.lineTo(a-.17+.29*t,-.09-random()*.13);
  }
  c.stroke();c.restore();
}

function fir(c,x,y,s){
  c.save();c.translate(x,y);c.scale(s,s);c.lineWidth=.08;c.strokeStyle='#48321c';
  wash(c,'M0 -1.8L-.36 -1.04L-.14 -1.1L-.54 -.52L-.24 -.61L-.64 -.18L0 -.27L.59 -.18L.26 -.69L.45 -.56L.14 -1.12L.27 -1.03Z','#b39563');
  line(c,'M0 -1.6V0M0 -.5L.41 -.29M0 -.95L.29 -.64M0 -.73L.37 -.48');c.restore();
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
function breakers(c,random){
  c.lineCap='round';
  for(let i=0;i<186;i++){
    const x=random()*352,y=random()*256;
    const length=5+random()*24;
    if(i%6===0){
      c.strokeStyle='#61391661';c.lineWidth=.59;c.beginPath();
      for(let j=0;j<13;j++){
        const u=x+1.83*j,v=y+3*Math.cos(j*.38);
        c.moveTo(u,v);c.lineTo(u-3.5,v+3+random()*6);
      }
      c.stroke();
    }
    c.strokeStyle=i%5?'#61391665':'#673611a0';c.lineWidth=.53+random()*.5;
    c.beginPath();
    for(let k=0;k<(i%4===0?3:1);k++){
      const left=x+random()*7,top=y+3*k;
      c.moveTo(left,top);
      c.bezierCurveTo(left+length*.32,top-3.6,left+length*.68,top+2.5,left+length,top-1.2);
    }
    c.stroke();
  }
}
function relief(ice){
  return (c,random)=>{
    c.fillStyle=ice?'#fff4d9':'#ebd0a0';c.fillRect(0,0,360,284);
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
function topography(c,plates,scale,w,h){
  for(const {plate,px,py} of plates){
    const radius=plate.r*scale;
    if(radius<14)continue;
    const random=mulberry32(Math.round(plate.x+plate.z));
    for(const [dx,dy,mountain] of plate.marks){
      const x=px+dx*scale,y=py+dy*scale;
      const size=Math.min(54,radius*(.12+random()*.09));
      const seed=random();
      if(x < -80 || y < -30 || x>w+80 || y>h+80 || (radius<100 && seed<.5))continue;
      const detail=mulberry32(seed*1e6);
      if(mountain){
        ridge(c,x,y,size,detail,plate.ice);
        if(size>18)ridge(c,x+size*.6,y+3,size*.65,detail,plate.ice);
      }else{
        for(let j=0;j<7;j++)fir(c,x+size*(detail()*1.7-.85),y+size*(j-3)*.1,size*(.2+detail()*.18));
      }
    }
  }
}
function print(c,pattern,path,x,y,k){
  pattern.setTransform(new DOMMatrix([k/2,0,0,k/2,x,y]));
  c.fillStyle=pattern;c.fill(path);
}

let previous,inks;
export function drawAtlas(sheet,ctx,view,survey){
  const {cx,cz,scale,w,h,l,r,t,b}=view;
  const {width,height}=ctx.canvas;
  if(!previous || previous.count!==survey?.count || previous.places!==survey?.places || sheet.width!==width || sheet.height!==height ||
     previous.cx!==cx || previous.cz!==cz || previous.scale!==scale || previous.w!==w || previous.h!==h){
    if(sheet.width!==width)sheet.width=width;
    if(sheet.height!==height)sheet.height=height;
    const c=sheet.getContext('2d');
    inks ??= {sea:pattern(c,352,256,breakers),land:pattern(c,360,284,relief(false)),ice:pattern(c,360,284,relief(true))};
    c.save();c.scale(width/w,height/h);c.clearRect(0,0,w,h);
    marginalia(c,view);
    const bounds=new Path2D();bounds.rect(l,t,r-l,b-t);c.clip(bounds);
    const period=Globe.width*scale;
    const x=w/2-Globe.dx(DEPARTURE.x-cx)*scale,y=h/2-(DEPARTURE.z-cz)*scale;
    // Adjacent wave scales share an octave. Blend only these pen strokes,
    // never the shoreline, to avoid any jump in the paper under a pinch.
    const level=Math.log2(period/352), repeat=2**Math.floor(level);
    const blend=level-Math.floor(level);
    c.globalAlpha=1-blend;
    print(c,inks.sea,bounds,x,y,period/(352*repeat));
    c.globalAlpha=blend;
    print(c,inks.sea,bounds,x,y,period/(704*repeat));
    c.globalAlpha=1;
    c.strokeStyle='#8b522729';c.lineWidth=.7;c.beginPath();
    for(let i=0;i<16;i++){
      const angle=TAU*i/16;
      c.moveTo(x,y);c.lineTo(x+Math.cos(angle)*period*2,y+Math.sin(angle)*period*2);
    }
    c.stroke();
    drawSeas(c,view,survey);
    const coast=new Path2D(),ice=new Path2D(),hills=new Path2D(),visible=[];
    for(const plate of plates){
      const radius=plate.r*scale, reach=radius*1.68+10;
      const py=h/2-(plate.z-cz)*scale;
      if(radius<.45 || py+reach<t || py-reach>b)continue;
      const px=w/2-Globe.dx(plate.x-cx)*scale;
      for(let offset=-1;offset<=1;offset++){
        const left=px+offset*period;
        if(left+reach<l || left-reach>r)continue;
        const path=radius<54 ? (plate.small ??=new Path2D(plate.overview)) : (plate.large ??=new Path2D(plate.coast));
        const matrix={a:scale/10,d:scale/10,e:left,f:py};
        (plate.ice?ice:coast).addPath(path,matrix);
        if(radius>18 && plate.hills)hills.addPath(plate.ridges ??=new Path2D(plate.hills),matrix);
        visible.push({plate,px:left,py});
      }
    }
    c.lineJoin='round';
    for(const outline of [ice,coast]){
      // Stroke first. The opaque non-zero fill buries overlapping headlands.
      for(const [width,ink] of [[15,'#88582916'],[9,'#80552924'],[5,'#75461944'],[2.8,'#452713f0']]){
        c.lineWidth=width;c.strokeStyle=ink;c.stroke(outline);
      }
      const pitch=period/(360*repeat);
      print(c,outline===ice?inks.ice:inks.land,outline,x,y,pitch);
    }
    c.lineWidth=.8;c.strokeStyle='#77502c70';c.fillStyle='#76411921';
    c.fill(hills);c.stroke(hills);
    coast.addPath(ice);c.clip(coast);
    topography(c,visible,scale,w,h);
    c.restore();previous={...view,count:survey?.count,places:survey?.places};
  }
  ctx.drawImage(sheet,0,0,w,h);
}

export function drawHarbour(c,scale,home){
  const size=home ? clamp(scale*350,62,161) : clamp(scale*214,38,112);
  c.save();c.scale(size/100,size/100);c.translate(0,17);
  c.strokeStyle=brown;c.lineJoin='round';c.lineWidth=.95;
  line(c,'M-49 1Q-37 -6 -29 -5L-10 -14L12 -15L42 -3L49 -2M-46 4L42 3M-34 7L-4 6M7 7L49 5');
  for(const [x,y,w,h] of [[-6,-26,13,21],[9,-16,14,11],[-21,-14,13,10],[-34,-8,14,9],[-13,-7,17,9],[6,-6,14,8],[22,-8,12,10]]){
    c.save();c.translate(x,y);c.scale(w/14,h/10);
    wash(c,'M0 0H14V10H0Z',paper);
    wash(c,'M-2 1L3 -6H12L16 1Z','#875331');
    line(c,'M1 0L4 -5L7 0V10M3 10V5H5V10M10 3v3m2 -3v3');c.restore();
  }
  c.lineWidth=.7;
  for(let i=0;i<27;i++)line(c,'M'+(-35+i*2.6)+' 4l-3 4');
  line(c,'M-48 9H35M-39 12H-19M-5 12H43M13 15H35M-43 1v9m14 -8v9m59 -9v10M-49 1l7 -4M35 2l5 -4');
  c.lineWidth=1.05;
  line(c,'M1 -38V-48l10 3 -10 2M-40 1v-17l-7 14h7M35 -2v-17l9 15h-8M-26 2h58');
  c.restore();return size;
}
export function drawTemple(c,radius){
  const size=clamp(radius*2.4,45,108);
  c.save();c.scale(size/100,size/100);c.strokeStyle=brown;c.lineWidth=1.3;
  for(const [x,h] of [[-30,15],[-15,38],[1,27],[23,19]]){
    c.save();c.translate(x,-h);c.rotate(x*.006);
    c.fillStyle=paper;c.fillRect(-4,0,8,h);c.strokeRect(-4,0,8,h);
    c.fillStyle='#9e774c';c.fillRect(-6,-3,12,4);c.strokeRect(-6,-3,12,4);
    for(let i=0;i<3;i++)c.fillRect(i*2,2,1,h-3);
    c.restore();
  }
  line(c,'M-47 0Q-22 -4 -6 0T45 0M-23 5l24 -1m6 1l24 -1');c.restore();return size*.45;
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
function marginalia(c,{w,h,l}){
  if(l<82 || h<340)return;
  const k=Math.min(1.9,(l-24)/135,h/480);
  c.save();c.globalAlpha=Math.min(.88,(l-82)/45);
  c.strokeStyle=brown;c.lineJoin='round';c.lineCap='round';
  c.save();c.translate(w-l/2,h*.56);c.scale(k,k);c.rotate(-.08);
  c.lineWidth=.8;
  line(c,'M-46 5L-36 -58L-5 -82L31 -61L54 -3M-35 -52L-9 6L30 -59L41 8M-11 -75L-55 3M-11 -79L26 4L64 -8');
  for(const [x,y,s] of [[-34,-56,.66],[26,-62,.78],[-7,-86,1]]){
    c.save();c.translate(x,y);c.scale(s,s);
    c.lineWidth=1.5;line(c,'M0 0L3 92');c.lineWidth=.85;
    wash(c,'M0 0Q-8 -4 -21 3Q-13 1 0 5Z','#744125');
    line(c,'M1 12L-14 90M2 12L20 91M-11 68H15');
    for(let j=0;j<3;j++){
      c.save();c.translate(j*1.4,12+j*19);c.scale(.62+j*.23,.72+j*.22);
      wash(c,'M-20 0Q2 3 17 -2Q28 10 19 23Q4 18 -18 25Q-11 15 -20 0Z',paper);
      c.lineWidth=.54;
      line(c,'M-24 -.3L21 -2.6M-12 2Q-5 13 -10 23M-3 2Q5 10 0 21M6 0Q14 8 9 20M14 -1Q22 11 16 21');
      for(let t=1;t<7;t++)line(c,'M'+(-15+t*5)+' 19l6 -5');
      c.restore();
    }
    c.restore();
  }
  wash(c,'M-52 -2L-37 -1L-33 5Q-3 13 53 -3L41 14L23 20L-25 18L-46 12Z','#946338');
  wash(c,'M-47 4Q-5 20 49 3L45 7Q-4 24 -46 7Z',paper);
  line(c,'M36 1L65 -11M36 -8Q48 -16 33 -40L59 -10Z M-42 -4V-10L-49 -5L-41 -7');
  c.fillStyle=brown;for(let j=0;j<13;j++)c.fillRect(-38+j*6,9+4*Math.sin(j*.25),2.6,2);
  c.lineWidth=.72;
  for(let j=0;j<4;j++){
    c.save();c.translate(-57+j*7,17+j*3);c.scale(1-j*.11,1);
    line(c,'M-8 3Q2 -4 10 0T28 1Q41 -3 54 1T76 -1Q87 -3 93 1T120 -2');c.restore();
  }
  line(c,'M-58 -67q6 -2 8 2q2 -5 10 -5 M22 -92q7 -2 10 3q2 -5 9 -6 M40 -83q5 -2 8 2q1 -3 5 -4');
  c.restore();
  c.translate(l*.51,h*.71);c.scale(k,k);
  c.lineWidth=1.05;
  wash(c,'M-53 0Q-55 -21 -40 -24C-20 -29 0 -22 16 -11Q30 -3 42 -19Q31 -22 32 -33Q45 -31 47 -24Q51 -31 60 -29Q58 -19 47 -19C33 6 13 1 -1 -2L-18 5Z','#b19569');
  line(c,'M-52 -9Q-44 -9 -35 -14Q-31 -10 -24 -11 M-52 -5Q-42 -4 -35 -12 M-23 -6Q-15 -14 -9 -8Q-17 -6 -20 3 M-30 -24Q-37 -43 -44 -39M-29 -24Q-25 -46 -15 -40M-30 -26Q-31 -45 -40 -45');
  c.lineWidth=.65;
  for(let i=0;i<21;i++){
    const x=-38+i*3;
    c.beginPath();c.moveTo(x,-23+(x+38)**2*.0046);c.lineTo(x-4,-16+(x+38)**2*.0038);c.stroke();
  }
  line(c,'M-63 0q10 -3 18 0t21 1q9 -4 16 0t22 1t18 -1t20 1M-48 5q12 -3 20 0t24 1m10 0l33 -2M-35 9h20m4 1h31');
  c.restore();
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
