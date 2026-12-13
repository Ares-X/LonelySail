import {path,poly,rect,stroke,seed,ramp} from './paint.js';
const shadow='#3a1d20',deep='#592c26',warm='#a65b40',sun='#ec9965',rim='#ffd49c';

// Directional flecks of firelight on raised knuckles.
function weather(p,shape,centres) {
  const r=seed(318);
  p.save();p.clip(new Path2D(shape));
  for(let i=0;i<111;i++){
    const x=Math.floor(62*r()-33),y=Math.floor(91*r()-25);
    rect(p,x,y,1+Math.floor(r()*2),1,i%3?'#3214236b':'#f6b37f83');
  }
  for(const [x,y] of centres) {
    for(let i=0;i<16;i++) {
      const u=Math.floor(r()*9-4),v=Math.floor(r()*7-3);
      rect(p,x+u,y+v,1+(i%4===1),1,(v>1?'#58272368':'#ffb3839b'));
    }
    rect(p,x-1,y-2,2,1,'#ffdaaac9');
  }
  p.restore();
}

function linen(p) {
  const r=seed(422);
  path(p,'M-23 -21Q-17 -41 5 -37Q30 -34 23 -6L17 -3Q-1 -23 -27 -3Z',
    ramp(p,-23,-17,23,-8,['#292333','#927467','#69524c','#42353a','#9f7961']));
  for(let i=0;i<3;i++) {
    const y=i*6;
    path(p,'M-24 '+(-17+y)+' q13 -20 37 -10 l10 12',null,'#1c1621a8',1.7);
    path(p,'M-22 '+(-18+y)+' q9 -12 22 -13',null,'#c9a487ab',1.2);
  }
  for(let i=0;i<54;i++) {
    const x=Math.floor(43*r()-21),y=Math.floor(-35+x*x*.029+r()*14);
    rect(p,x,y,1,1+Math.floor(r()*3),i%3?'#241a246a':'#d6b89598');
  }
  path(p,'M-23 -5 Q-14 -25 7 -20 Q25 -15 24 1L-14 3Z','#1b121b');
}

export function grip(p,x,y,flip,cuffed=true) {
  p.save();p.translate(x,y);p.scale(flip,1);p.rotate(.15);
  if(cuffed)linen(p);
  const fist='M-33 13L-32 6L-29 1L-30 -3L-24 -9L-15 -15L-10 -19L-1 -21L9 -20L17 -14L23 -12L27 -3L26 5L23 12L18 14L15 19L10 20L8 22L1 23L-3 21L-7 24L-13 23L-15 14L-14 7L-18 5L-21 7L-25 15L-29 17L-32 16Z';
  path(p,fist,ramp(p,-22,-18,7,23,['#675054','#9b5842','#c7764c','#8b4835','#552923']),shadow,1.3);
  // Cane passes through the web of the thumb.
  path(p,'M-30 -1L-25 -3L-20 -8L-12 -9L-15 -4L-13 5L-19 4L-21 7L-27 13L-25 6L-27 3Z','#794032');
  poly(p,[[-31,4],[-26,5],[-26,10],[-30,14],[-32,13]],'#ae694d');
  poly(p,[[-28,-6],[-22,-8],[-14,-15],[-6,-16],[-12,-11],[-17,-10],[-21,-6],[-25,-4]],'#b98978');
  stroke(p,[[-29,0],[-27,-3],[-24,-3]],'#be9080',1.3);
  stroke(p,[[-24,2],[-20,1],[-18,3]],deep,1.2);
  path(p,'M-13 -6L-9 -10L-3 -6L-4 2L-6 9L-6 17L-9 21L-13 20L-14 15L-12 9Z',ramp(p,-13,1,-3,1,['#985136','#d88656','#8d4935']));
  path(p,'M-5 -7L-1 -8L3 -5L3 4L0 14L-3 19L-5 11L-4 4Z','#582a24b8');
  path(p,'M1 -5L5 -6L10 -1L9 5L5 14L3 18L-1 17L1 11L1 5Z','#c07047');
  path(p,'M12 -4L18 -1L18 6L14 15L9 18L11 12L14 5Z','#b7623e');
  poly(p,[[17,-9],[23,-7],[26,-1],[25,6],[20,12],[22,4]],'#dc8855');
  for(const points of [
    [[-7,-6],[-3,-4],[-4,3],[-5,9],[-4,17],[-6,22]],
    [[6,-4],[11,0],[10,6],[7,10],[6,18],[3,22]],
    [[15,-5],[20,0],[19,6],[16,10],[14,16],[11,19]],
    [[-13,9],[-10,8],[-6,9]],[[0,6],[3,7],[7,7]],[[11,5],[15,6]],[[20,3],[24,4]]
  ])stroke(p,points,'#5b2924c5',1.3);
  poly(p,[[-13,14],[-11,12],[-8,13],[-8,18],[-12,19]],'#ad715c');
  stroke(p,[[-12,15],[-11,13],[-8,14]],'#edac7d');
  stroke(p,[[1,15],[5,14],[4,17],[0,18]],'#a5664a');
  stroke(p,[[18,-12],[22,-11],[27,-3],[25,4]],'#f09756',1.5);
  poly(p,[[0,-18],[7,-17],[13,-11],[10,-11],[4,-14]],'#9e6655');
  stroke(p,[[-10,-16],[-4,-17],[0,-18]],'#9b94a1',1.2);
  weather(p,fist,[[-10,-6],[2,-5],[14,-4],[22,-3]]);
  p.restore();
}

// Bend the wrist as the index finger takes the weight. Far digits pass behind the rim.
export function palm(p,s,cuff) {
  if (s.open<.5) return;
  const dx=Math.abs(s.hx-s.bowlX),dy=s.bowlY-s.hy;
  p.save();p.translate(s.hx,s.hy);
  p.save();p.rotate(cuff);linen(p);p.restore();
  const ox=Math.max(-9,Math.min(14,64-dx)),oy=Math.max(-16,Math.min(12,dy-35));
  path(p,`M-18 -8Q-3 -22 15 -8L${ox+16} ${oy+11}L${ox-11} ${oy+17}Z`,
    ramp(p,-16,-6,15,4,['#814331','#cd8158','#c77348','#663325']));
  p.translate(ox*s.open,oy*s.open-8*(1-s.open));
  p.rotate(-.18*s.release-.67*(1-s.open));
  p.scale(.64+.36*s.open,.18+.82*s.open);
  const palmShape='M-13 -4L-21 3L-30 6L-37 13L-42 21L-47 25L-48 31L-44 34L-37 32L-31 26L-25 23L-16 17L-10 20L-9 30L-13 40L-24 53L-30 62L-27 68L-18 67L-9 60L-3 53L7 47L12 37L14 29L18 19L17 5L13 -5L10 -10L-2 -13Z';
  path(p,palmShape,ramp(p,-19,-9,11,43,['#794333','#ba7352','#d88759','#9c5034','#5c2b23']));
  path(p,'M-7 26L-9 39L-21 53L-24 63L-17 62L-5 51L4 47L12 33L10 39L7 47L-7 60L-17 67L-25 69L-32 67L-31 58L-21 44L-17 20Z',deep);
  path(p,'M-18 60L-8 53L1 44L10 31L9 39L4 47L-5 58L-15 63Z',warm);
  path(p,'M-19 16Q-10 5 1 10L8 16L5 25L0 33L-2 39L-9 46L-12 52L-20 59L-26 65L-32 63L-31 57L-26 54L-20 46L-14 38L-11 30L-7 24L-8 17Z',
    ramp(p,-11,22,4,31,['#a45639','#ed9960','#b45d37','#7d3426']));
  stroke(p,[[-18,59],[-8,48],[-5,42],[1,36],[6,25]],'#5c2924',1.2);
  stroke(p,[[-10,32],[-7,31],[-3,33]],'#763929',1.4);
  stroke(p,[[-12,35],[-8,34],[-4,35]],'#8d4029');
  stroke(p,[[-19,46],[-14,46],[-12,49]],shadow);
  stroke(p,[[-24,53],[-22,51],[-18,53]],sun,1.4);
  // Bent thumb just above the far rim.
  path(p,'M-9 6L-17 8L-26 12L-31 19L-35 25L-37 30L-41 32L-47 31L-45 26L-39 20L-36 13L-30 8L-22 6L-14 0Z',
    ramp(p,-31,10,-22,20,['#cd8460','#e99b6c','#9e5335','#6c3226']));
  poly(p,[[-46,27],[-42,24],[-39,25],[-40,29],[-44,32],[-47,31]],'#d89572');
  stroke(p,[[-45,26],[-42,24],[-40,25]],rim,1.2);
  stroke(p,[[-38,17],[-34,18],[-31,21]],deep);
  stroke(p,[[-25,14],[-20,16],[-17,19],[-13,18]],'#683126',1.5);
  poly(p,[[-14,1],[-9,0],[-6,4],[-8,8],[-16,12],[-19,9]],'#d88959');
  poly(p,[[3,-7],[9,-6],[14,3],[12,7],[7,-1]],'#e68f58');
  stroke(p,[[14,0],[17,10],[15,17]],sun,1.3);
  stroke(p,[[-29,7],[-23,6],[-13,0],[-10,-4]],'#c7ac99',1.6);
  stroke(p,[[-4,-4],[-8,2],[-6,6],[-9,12]],'#72484297',1.5);
  stroke(p,[[8,8],[11,12],[10,16]],'#883d2b');
  weather(p,palmShape,[[-29,10],[-17,6],[-7,6],[3,12],[1,22],[-8,29],[-16,43]]);
  p.restore();
}

// The same knuckles lead both the release of the wire and the grip on the poker.
export function carryHand(p,s) {
  const w=s.lift.weight,d=s.lift.fingers;
  p.save();p.translate(s.hx,s.hy);
  const rotation=s.iron?.angle??0;
  const curl=s.lift.contact;
  p.rotate(-.14-.39*Math.sin(Math.PI*w)+.37*d+curl*(.21+rotation));
  p.scale(1-.18*w,1-.18*w);
  grip(p,0,0,-1,false);
  if(d>0){
    const knuckles=[[-19,6,8,12],[-9,9,10,18],[1,9,11,21],[12,8,10,19]];
    for(const [j,[x,y,width,len]] of knuckles.entries()) {
      const q=d*(.8+.2*Math.sin(j*2.2));
      const end=10+(len+2)*q,tip=-(9+j)*q;
      p.save();p.translate(x,y);p.rotate(q*(.73-.225*j));
      const half=width*.52;
      p.globalAlpha=Math.min(1,d*5);
      const skin=ramp(p,-half,1,half,end,['#ae5b3d','#ce8055','#9c5035','#592724']);
      path(p,`M${-half} -3 L${-half-1} 6 L${tip-half} ${end-5} Q${tip-3} ${end+4} ${tip+4} ${end-1} L${half} 7 ${half} -2`,skin,'#552624',1.05);
      stroke(p,[[tip-2,end-1],[tip-3,end-5],[tip+1,end-6],[tip+2,end-4]],'#df9568',1.4);
      stroke(p,[[-3,6],[-1,5],[2,6]],'#67322f',.95);
      stroke(p,[[-4,2],[-3,-1],[1,-1]],'#eda776',1);
      p.restore();
    }
  }
  p.restore();
}
