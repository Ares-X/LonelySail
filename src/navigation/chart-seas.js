import { coverage } from './chart-paper.js';
import { Globe, SeaRegions } from '../world/geography.js';
import { mulberry32, smooth, TAU } from '../core/math.js';

// Decorative engravings have no hit area. Positions are fractions of each
// sea's radius, east and south, in open water away from the approach marks.
const scenes={
  'cloud-mirror':[.058,.29,mirror],
  'rose-swell':[.12,-.27,sunset],
  'star-tide':[.22,-.31,rays],
  'flying-fish':[.43,.12,shoal],
  'lantern-gyre':[.32,-.29,lanterns],
  'squall-passage':[-.32,.16,storm],
  'verdant-atoll':[.32,.35,mangrove],
  'polar-drift':[.41,.13,glacier],
  'south-coral':[.24,.39,coral],
  'copper-current':[-.1,.35,bait],
  'roaring-westerlies':[-.31,-.1,westerlies],
  'south-polar-drift':[.32,-.16,floe],
};
const ink='#482d19',light='#f8e8c3',shade='#bc945e';
const prints=new Map();
function stroke(c,d,weight=.86,fill){
  const path=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(path);}
  c.lineWidth=weight;c.stroke(path);
}
function at(c,x,y,k,r,paint){
  c.save();c.translate(x,y);c.rotate(r);c.scale(k,k);paint(c);c.restore();
}
function ripples(c,rng,x,y,span,rows){
  c.lineWidth=.52;c.beginPath();
  for(let row=0;row<rows;row++){
    const width=span*(.76+.22*Math.sin(row*.8)+rng()*.2);
    const top=y+row*(2+rng()*.4);
    for(let u=-width/2;u<width/2;){
      const len=3+rng()*19;
      c.moveTo(x+u,top);
      c.quadraticCurveTo(x+u+len*.45,top-rng()*2,x+u+len,top+rng());
      u+=len+rng()*8;
    }
  }
  c.stroke();
}
function birds(c){
  stroke(c,'M-60 -19q7 -3 10 3q1 -6 8 -7M-43 -11q3 -2 6 2q2 -4 7 -4M-31 -24q6 -1 8 4q3 -5 9 -4',1.05);
}
function sail(c){
  stroke(c,'M-34 -1Q-3 6 33 -4L22 7Q1 12 -26 6Z',1.3,'#87603b');
  stroke(c,'M-32 1Q-2 10 28 0M-29 4Q0 13 26 3M-2 2V-49L-15 -45L-2 -43M-31 0L-2 -45L33 -4L41 -9M10 -35V2',.98);
  stroke(c,'M-5 -40Q-24 -29 -27 -6Q-13 -3 -5 -7Q-11 -18 -5 -40ZM1 -40Q6 -17 1 -5L25 -8Z',1.15,light);
  stroke(c,'M-6 -37Q-18 -27 -22 -7M-7 -32Q-16 -19 -16 -7M-8 -20L-11 -6M4 -32L9 -7M7 -28L15 -7M12 -22L20 -8',.65);
  stroke(c,'M-27 -6L-29 -4L-24 -1M-19 0V-6M-10 1V-5M5 2L6 -5M17 1L18 -6M23 -2L24 -8M-31 0L-31 -6L-34 -6L-34 1M-5 -42L-35 -3M-6 -40L-20 1M-5 -38L-14 1M-4 -39L-11 1M-3 -39L-7 2M-5 -40L33 -3M-1 -43L19 -5',.49);
  for(let i=0;i<11;i++)stroke(c,'M'+(i*4-24)+' -6l3 -4',.53);
  for(let i=0;i<12;i++)stroke(c,'M'+(i*4-24)+' '+(4+Math.sin(i*.29)*2.5)+'l2 -.1',1.09);
}
function cloud(c){
  stroke(c,'M-58 1Q-56 -6 -48 -5Q-47 -15 -33 -12C-34 -25 -20 -33 -11 -27C-4 -44 25 -38 25 -19Q40 -24 43 -10Q56 -10 59 -1Z',.82,light);
  stroke(c,'M-42 -6q6 -5 10 -2q6 -9 14 -6q4 -7 10 -7M-16 -25q13 0 14 11q13 -7 22 4q7 -2 9 3M4 -31q14 -1 16 10',.63);
  for(let i=0;i<35;i++){
    const x=-49+i*2.9;
    stroke(c,'M'+x+' -2l5 '+(-2-3*(1+Math.cos(i*.71))),.55);
  }
}
function mirror(c,rng){
  at(c,-4,0,.99,0,cloud);
  c.save();c.scale(1,-.64);
  c.beginPath();for(let i=3;i<37;i+=3)c.rect(-60,i,120,1.8);
  c.clip();c.scale(1,-1);cloud(c);c.restore();
  ripples(c,rng,-2,3,119,10);
  at(c,42,5,.5,0,sail);at(c,-20,-13,.68,0,birds);
}
function sunset(c,rng){
  c.beginPath();c.arc(19,11,23,Math.PI,TAU);c.fillStyle=shade;c.fill();c.stroke();
  for(let i=0;i<35;i++){
    const t=Math.PI*i/34,len=26+18*rng();
    c.beginPath();c.moveTo(19+25*Math.cos(t),11-25*Math.sin(t));c.lineTo(19+len*Math.cos(t),11-len*Math.sin(t));c.stroke();
  }
  ripples(c,rng,0,10,125,7);ripples(c,rng,19,11,26,9);at(c,-20,10,.89,-.09,sail);
}
function ray(c){
  stroke(c,'M-13 -4Q-4 -9 3 -4Q20 -6 34 -19Q30 -5 19 4Q9 9 7 12Q1 17 -2 13Q-10 6 -29 15Q-28 4 -12 -1L-23 -6Q-36 -12 -42 -22Q-24 -8 -13 -4Z',1,shade);
  stroke(c,'M-23 10Q-16 6 -5 7T8 9M0 -2Q8 5 16 3L26 -8M-10 -2Q-3 0 -1 5',.76);
  for(let i=0;i<11;i++)stroke(c,'M'+(-20+i*4)+' '+(6-i*.59)+'l4 -5',.67);
}
function rays(c,rng){
  at(c,-14,-3,1.25,-.18,ray);at(c,36,9,.7,.15,ray);
  for(let i=0;i<18;i++)at(c,rng()*118-59,rng()*51-25,.35+rng()*.7,0,p=>stroke(p,'M-4 0H4M0 -6V6M-2 -2L2 2M-2 2L2 -2',.84));
}
function fish(c){
  stroke(c,'M-23 -6L-14 -2Q11 -10 23 0Q16 8 -14 2L-23 7L-20 0Z',1,light);
  stroke(c,'M-17 0H13Q8 -2 13 -4M-9 -3L-4 -7L4 -5M-3 2L-10 6L-1 4',.76);
  for(let j=0;j<10;j++)stroke(c,'M'+(-12+j*2.3)+' 0l3 -3',.71);
  c.fillStyle=ink;c.beginPath();c.arc(16,-1,1.48,0,TAU);c.fill();
}
function shoal(c,rng){
  for(const [x,y,k] of [[-29,6,.87],[8,-7,1.32],[42,9,.61]]){
    at(c,x,y,k,-.32,p=>{
      fish(p);
      stroke(p,'M9 0Q-5 -15 -23 -18Q-10 -4 9 0ZM8 1Q-1 12 -15 14Q-7 5 8 1Z',.91,light);
      stroke(p,'M5 -1L-18 -15M4 -1L-14 -10M4 2L-11 12M1 3L-10 8',.62);
    });
  }
  ripples(c,rng,-4,18,115,4);
}
function bait(c,rng){
  for(let i=0;i<18;i++){
    const t=i*.35;
    at(c,Math.sin(t)*51,Math.cos(t)*20,(.42+rng()*.35),-t,fish);
  }
  at(c,0,0,.88,-.27,fish);
}
function lanterns(c,rng){
  for(const [x,y,k] of [[-39,-4,.67],[38,-6,.81],[-4,-12,1.17]]){
    at(c,x,y,k,.18,p=>{
      stroke(p,'M-18 0C-17 -23 17 -25 18 0Q0 9 -18 0Z',1,light);
      stroke(p,'M-18 0Q-3 -6 18 0M-14 -1Q-12 -12 -2 -16M-7 -2Q-6 -14 0 -16M10 -2Q8 -15 2 -16M4 -2L1 -15',.74);
      for(let i=0;i<10;i++)stroke(p,'M'+(i*3-14)+' 2q-6 7 0 12t'+(rng()*10-5)+' '+(rng()*14+4),.77);
    });
  }
}
function surf(c){
  stroke(c,'M-58 13C-18 16 -18 -31 12 -31Q33 -32 34 -15Q29 -21 25 -16Q25 -21 18 -17C5 -8 22 18 56 12Q39 23 3 20Q-26 15 -58 13Z',1.06,light);
  stroke(c,'M-47 12Q-31 10 -20 -2Q-19 -7 -15 -6Q-11 -16 -8 -12Q-4 -24 2 -19Q8 -27 11 -23Q17 -28 23 -21M-10 13Q-3 9 7 8Q18 8 27 14',.84);
  for(let i=0;i<16;i++){
    const x=-42+i*4;
    stroke(c,'M'+x+' '+(13+i*.25)+'Q'+(x+12)+' 10 9 -16',.59);
  }
}
function storm(c,rng){
  at(c,19,-18,.53,-.04,cloud);
  at(c,-18,-14,.69,-.16,birds);
  for(let i=0;i<26;i++)stroke(c,'M'+(rng()*65-10)+' -18l-12 '+(rng()*11+3),.59);
  stroke(c,'M39 -20L24 -8H30L17 5L24 -5H18Z',.83,shade);
  at(c,-9,9,1.03,-.39,sail);at(c,-37,8,.58,0,surf);at(c,26,11,.65,0,surf);
  ripples(c,rng,0,20,119,4);
}
function westerlies(c,rng){
  at(c,25,-7,.63,0,surf);at(c,-7,3,1.03,.05,surf);
  at(c,-12,-5,.76,0,birds);ripples(c,rng,-3,22,120,3);
}
function mangrove(c,rng){
  for(const [x,y,k] of [[-38,16,.7],[37,12,.75],[2,17,1]]){
    at(c,x,y,k,0,p=>{
      for(let i=0;i<9;i++)stroke(p,'M0 -26Q'+(rng()*12-6)+' -12 '+(i*5-20)+' 0M0 -17L'+(i*5-20)+' -33',1.31);
      for(let i=0;i<23;i++){
        const a=i*2.4,r=5*Math.sqrt(i);
        at(p,r*Math.cos(a),-34+r*.51*Math.sin(a),.71+rng()*.5,0,q=>stroke(q,'M-8 0q-3 -5 3 -6q6 -6 10 -1q7 0 4 6q-5 4 -17 1M-6 0l4 -5m0 5l3 -4m0 5l5 -6',.74,shade));
      }
    });
  }
  ripples(c,rng,0,18,116,4);
}
function coral(c,rng){
  function branch(depth){
    stroke(c,'M0 0Q2 -5 0 -11',depth*1.17);
    if(depth>1)for(const sign of [-1,1])at(c,0,-10,.87,sign*(.25+rng()*.63),()=>branch(depth-1));
  }
  for(const x of [-41,-10,31])at(c,x,21,x===-10?1.26:.94,.1,()=>branch(5));
  ripples(c,rng,-3,21,120,3);at(c,33,-18,.76,.21,fish);at(c,-43,-19,.45,-.19,fish);
}
function glacier(c,rng){
  stroke(c,'M-62 12L-44 -11L-35 -8L-20 -33L-4 -17L11 -24L24 -9L34 -14L56 12Z',1.14,light);
  stroke(c,'M-53 7L-38 -3L-40 8M-33 -1L-20 -33L-17 -13L-23 -4L-23 6M-4 -17L-14 4L0 -6L7 10M13 -21L9 -7L18 3M35 -13L31 2L35 8',.85);
  for(let i=0;i<12;i++)stroke(c,'M'+(-17+i*1.1)+' '+(-27+i*1.4)+'l4 13M'+(12+i)+' '+(-18+i)+'l5 16',.66);
  ripples(c,rng,0,14,114,5);ripples(c,rng,-18,12,32,8);
}
function floe(c,rng){
  for(const [x,y,k] of [[21,-4,1.05],[-32,12,.84],[34,22,.43]]){
    at(c,x,y,k,0,p=>{
      stroke(p,'M-35 -14L-21 -22L30 -22L34 -18L29 0L-9 3L-36 -1Z',1,light);
      stroke(p,'M-34 -14L-12 -12L34 -18M-12 -12L-9 2M4 -13L7 -6L5 0M-27 -13L-28 -6',.86);
      for(let j=0;j<12;j++)stroke(p,'M'+(-33+j*1.75)+' -11l1 9',.78);
    });
    ripples(c,rng,x,y+3,62*k,3);
  }
}
export function drawSeas(c,{w,h,cx,cz,scale,l,r,t,b},survey){
  for(const sea of SeaRegions.places){
    const radius=sea.R*scale;
    if(radius<=95 || (survey && !survey.places[sea.id]))continue;
    const [dx,dy,paint]=scenes[sea.id],width=Math.min(radius*.58,Math.min(w,h)*.43,286);
    const x=w/2-Globe.dx(sea.x-cx-dx*sea.R)*scale,y=h/2-(sea.z-cz)*scale+dy*radius;
    if(x+width/2<l || x-width/2>r || y+width/4<t || y-width/4>b)continue;
    c.save();
    if(survey){
      const {rects}=coverage({left:x-width/2,right:x+width/2,top:y-width/4,bottom:y+width/4},survey);
      c.beginPath();
      for(const rect of rects)c.rect(...rect);
      c.clip();
    }
    if(!prints.has(sea.id)){
      const sheet=document.createElement('canvas');sheet.width=576;sheet.height=288;
      const pen=sheet.getContext('2d');pen.translate(288,158);pen.scale(4,4);
      pen.strokeStyle=ink;pen.lineJoin=pen.lineCap='round';
      paint(pen,mulberry32(1926));
      prints.set(sea.id,sheet);
    }
    c.globalAlpha=.88*smooth(95,215,radius);
    c.drawImage(prints.get(sea.id),x-width/2,y-width/4,width,width/2);
    c.restore();
  }
}
