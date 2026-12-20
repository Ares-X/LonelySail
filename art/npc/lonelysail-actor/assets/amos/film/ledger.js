import {path,oval,rect,stroke,ramp,seed,halo} from './paint.js';
import {lightAt} from './light.js';

const cap=x=>Math.min(1,Math.max(0,x));
const mix=(a,b,q)=>a+(b-a)*cap(q);
const dark='#170f16',ink='#261819',gold='#f5bc6d';
function oak(p) {
  const r=seed(210);
  rect(p,0,0,960,540,ramp(p,0,0,960,210,['#243044','#2a1f23','#603426','#392125','#99532d']));
  for(let y=-58;y<590;y+=103){
    for(let i=0;i<630;i++) {
      const x=r()*1010-50, v=y+r()*102;
      rect(p,x,v,2+r()**3*98,1+r()**4*3,['#0c0b17aa','#110b105e','#ee974333','#0406146c','#e5bc9a22'][i%5]);
    }
    stroke(p,[[0,y],[370,y+2],[738,y],[960,y-1]],'#090711',6);
    rect(p,0,y+4,960,1,'#df9b665e');
    for(const x of [35,893]){
      oval(p,x,y+18,7,6,dark);
      oval(p,x+2,y+17,5,4,'#62504a');
      rect(p,x,y+13,4,1,'#e3b078');
    }
  }
  for(let i=0;i<27;i++) {
    const x=r()*960,y=r()*540;
    path(p,`M${x} ${y} q-28 -6 -94 5 q47 -6 85 1 t98 -5`,null,'#170d168f',1+r()*2);
  }
}

// Broken rhythms only. No characters, words or invented log entries.
function markPaths(x,y,w,id) {
  const rand=seed(302+id),groups=[];
  let pen=x;
  while(pen<x+w-12) {
    const v=y+rand()*3,start=[pen,v],curves=[];
    for(let k=0,n=2+rand()*7;k<n&&pen<x+w;k++){
      curves.push([pen+rand()*8,v-rand()*12,pen+=2+rand()*4,v+rand()*3]);
    }
    groups.push({start,curves,width:.6+rand()*1.4});
    pen+=4+rand()*11;
  }
  return groups;
}
function marks(p,x,y,w,id) {
  for(const {start,curves,width} of markPaths(x,y,w,id)){
    p.beginPath();p.moveTo(...start);
    for(const curve of curves)p.quadraticCurveTo(...curve);
    p.lineWidth=width;p.strokeStyle='#402a246e';p.stroke();
  }
}

const pt=(a,b,q)=>[mix(a[0],b[0],q),mix(a[1],b[1],q)];
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
// Fresh strokes share one physical path with the nib. Longer moves take longer.
const traceRows=[184,153,103].map((w,i)=>{
  const y=143+i*20,groups=markPaths(40,y,w,43+i);
  // Keep the original pre-contact landing pose; the first curve still owns the ink.
  if(i===0)groups[0].start[1]=y;
  let cursor=0,previous=groups[0].start;
  const spans=groups.map(({start,curves,width})=>{
    const gap=dist(previous,start),begin=cursor,from=previous;
    cursor+=gap;previous=start;
    const edges=curves.map(([cx,cy,x,y])=>{
      const a=previous,c=[cx,cy],b=[x,y],at=cursor;
      const cost=(dist(a,c)+dist(c,b)+dist(a,b))*.5;
      cursor+=cost;previous=b;return {a,b,c,at,cost};
    });
    return {begin,from,gap,edges,start,width};
  });
  return {w,y,spans,length:cursor,first:groups[0].start,last:previous};
});

// Draw each complete or partial quadratic once; a travel gap makes no new mark.
// De Casteljau places the nib at the exact visible end of the unfinished stroke.
function trace(p,row,fraction) {
  const reach=cap(fraction)*row.length;
  for(const {begin,from,gap,edges,start,width} of row.spans){
    if(reach<begin+gap){
      const q=cap((reach-begin)/gap),lift=4*cap(gap/9)*Math.sin(Math.PI*q);
      const [u,v]=pt(from,start,q);
      return {u,v:v-lift,lift,contact:false};
    }
    p?.beginPath();p?.moveTo(...start);
    for(const e of edges){
      const q=cap((reach-e.at)/e.cost);
      const d=pt(e.a,e.c,q),tip=pt(d,pt(e.c,e.b,q),q);
      if(q>0)p?.quadraticCurveTo(...d,...tip);
      if(q<1){
        if(p&&reach>edges[0].at){p.lineWidth=width;p.strokeStyle=ink;p.stroke();}
        return {u:tip[0],v:tip[1],lift:0,contact:true};
      }
    }
    if(p){p.lineWidth=width;p.strokeStyle=ink;p.stroke();}
  }
  return {u:row.last[0],v:row.last[1],lift:0,contact:false};
}

function freshWriting(p,write) {
  const line=Math.min(2,Math.floor(write*3));
  let pose;
  for(let i=0;i<=line;i++){
    const row=traceRows[i],phase=cap(write*3-i);
    // Each old stroke is inside the paper, including the last 1.8px of the third row.
    pose=trace(p,row,phase/.813);
    if(i===line&&i<2&&phase>.813){
      const q=cap((phase-.813)/(1-.813)),lift=9*Math.sin(Math.PI*q);
      const [u,v]=pt(row.last,traceRows[i+1].first,q);
      pose={u,v:v-lift,lift,contact:false};
    }
  }
  return pose;
}

const leaf='M1 0Q47 -16 121 -9L276 -12L287 -7L288 381L282 386L115 388Q36 384 1 399Z';
function stack(p,left) {
  const r=seed(733+left);
  path(p,'M-1 -4Q50 -24 115 -20L293 -24Q304 -22 303 -13L306 408L302 419L116 422Q26 421 0 428Z','#391d1c','#130d14',4);
  for(let i=15;i>=0;i--){
    p.save();p.translate(i*.56,i*1.58);
    path(p,leaf,i%4?'#704530':'#b17a46',i%3?'#b98553':'#3b251d',1.4);
    p.restore();
  }
  const paper=ramp(p,0,0,289,-9,left
    ? ['#48271c','#956642','#c39663','#b38352','#7b522e']
    : ['#583321','#bf8447','#dfb570','#efd291','#ebbf72','#a56331']);
  path(p,leaf,paper,'#f4c886',1.5);
  p.save(); p.clip(new Path2D(leaf));
  for(let i=0;i<1550;i++) {
    const x=r()*288,y=r()*409-11;
    if(i%41===0)oval(p,x,y,2+r()*11,r()*6,'#62342019');
    rect(p,x,y,1+r()*4,1+r()**5*3,i%3?'#35162029':'#ffe4ab7f');
  }
  for(let i=0;i<17;i++) {
    const y=42+i*20;
    stroke(p,[[7,y+7],[46,y+2],[274,y]],'#6841345c');
    if(left||i<4)marks(p,26,y-1,152+r()*91,i);
  }
  for(const x of [25,29,248])rect(p,x,18,1,360,'#8d392774');
  path(p,'M240 -9L286 22L282 -12Z','#f4d9a0','#b37640');
  path(p,'M2 364Q83 355 138 359L251 371L40 372Z','#97644013');
  p.restore();
}

function cover(p) {
  const r=seed(81);
  path(p,'M0 -3Q49 -19 113 -17L290 -24L303 -15L303 401L117 401L0 409Z',
    ramp(p,0,0,289,36,['#1d0e17','#6a3420','#35191b','#53241c','#321a18','#663624']),dark,4);
  for(let i=0;i<950;i++) rect(p,r()*298,r()*405-9,r()*5+1,r()*3,i%2?'#17091162':'#edac5728');
  for(const x of [26,265]) {
    rect(p,x,-13,15,414,'#271114');
    rect(p,x+13,-13,2,414,'#ac6631');
    for(const y of [6,366]){
      rect(p,x-5,y,26,29,'#ba702d'); rect(p,x-2,y+3,20,23,'#2e1417'); rect(p,x+6,y,3,14,gold);
    }
  }
  for(let i=0;i<2;i++) {
    p.strokeStyle='#bf854e';p.strokeRect(57+i*4,14+i*4,194-i*8,357-i*8);
  }
}

function bottle(p){
  p.save();p.translate(794,89);
  oval(p,-38,23,99,43,'#140c17a6',-.21);
  path(p,'M-51 -18L-34 -34L25 -38L48 -21L54 17L45 44L19 56L-31 53L-54 32Z',
    ramp(p,-53,0,54,5,['#34334b','#0d1020','#24191a','#0c0c18','#795132']),dark,4);
  oval(p,0,0,40,37,'#10111b');oval(p,0,0,33,29,'#86623d');
  oval(p,0,-3,32,28,'#151219');oval(p,0,-4,27,25,'#433734');oval(p,0,-1,25,22,'#070914');
  path(p,'M-50 -16L-46 19L-35 41M-20 -20Q-6 -31 16 -24M-18 10Q-14 15 -7 15',null,'#a0afc2',2);
  path(p,'M19 -26Q37 -11 26 8M44 -12L48 13L44 25M-16 47L26 45',null,gold,3);
  const r=seed(318);
  for(let i=0;i<148;i++){
    const a=r()*Math.PI*2,d=30+r()*15;
    rect(p,Math.cos(a)*d,Math.sin(a)*d,1+r()*2,1+r()*2,i%4?'#090819b5':'#e9c5907b');
  }
  for(let i=0;i<7;i++)oval(p,-66+Math.sin(i*4)*21,71+i*6,i%3+1,i%3+1,ink);
  p.restore();
}

const crease='#633024',rim='#ffbe82';
function nail(p,x,y,angle) {
  p.save();p.translate(x,y);p.rotate(angle);
  path(p,'M-8 4Q-12 -4 -6 -7L4 -8Q11 -5 10 4Q8 9 -2 8Z',
    ramp(p,-3,-8,0,8,['#c47d56','#e5a375','#9a543e']),crease);
  path(p,'M-6 -4L-3 -6L3 -6M7 -1L8 2',null,'#ffdaa4',1.5);
  p.restore();
}
function sleeve(p) {
  // The forearm extends beyond the shot. Ribbed linen turns under the oilskin.
  path(p,'M-54 9Q-78 37 -72 67L-99 419L118 503L81 98L67 22Z',
    ramp(p,-71,78,90,65,['#14111b','#342126','#895127','#a25c26','#45261e','#251819']),dark,3);
  for(let j=0;j<4;j++) {
    const y=[66,107,139,190][j];
    path(p,`M-71 ${y} q35 -21 109 -5 l-46 1 l77 14 q-109 -11 -140 6`,'#1a0d15b5');
    path(p,`M-62 ${y-6} q28 -17 77 -4`,null,'#ce8842',2);
  }
  const r=seed(471);
  for(let i=0;i<1460;i++) {
    const u=r()*134-62,v=25+r()*276;
    rect(p,u,v,1+r()*2,1+r()**4*6,i%3?'#0e0a0f70':'#ed9a4e6b');
  }
  path(p,'M-55 44L-57 12Q-13 -18 52 6L62 46Q-6 20 -55 44Z',
    ramp(p,-57,0,62,0,['#2c2430','#8e7262','#a38870','#584741','#ccb18b']),dark,3);
  for(let i=-51;i<52;i+=5){
    const y=i*i*.003;
    stroke(p,[[i,y+6],[i+4,y+31]],'#2d1f26bf',2);
    rect(p,i+2,y+5,2,18,'#ebbd873d');
  }
}
function freckles(p,d) {
  const r=seed(951);
  p.save();p.clip(new Path2D(d));
  for(let i=0;i<430;i++) {
    const x=r()*205-39,y=r()*159-58;
    rect(p,x,y,1+r()*2,1+r()*2,i%3?'#39161e56':'#ffcf9391');
  }
  p.restore();
}
function turn(p,x,y,q) {
  p.save();p.translate(x,y);p.rotate(.4+.42*q);
  oval(p,-32,86,96,58,'#250f1c72',-1);
  const skin=ramp(p,-58,36,50,25,['#452227','#8a493a','#b86743','#df905c','#a04d34']);
  const hand='M-74 141L-77 86Q-79 66 -66 47L-65 27Q-62 19 -53 22L-41 11Q-38 3 -27 7Q-19 -6 -11 -3L-7 -14Q5 -23 11 -11Q16 -4 9 12L2 37Q3 56 6 73L22 125Z';
  path(p,hand,skin,crease,2);
  path(p,'M-54 80L-49 35Q-48 24 -40 16M-33 57L-29 24L-22 4M-17 30L-12 -1M-59 51L-56 26',null,crease,2);
  for(const [i,j] of [[-60,25],[-44,16],[-27,10],[-9,2]]) {
    path(p,`M${i} ${j} q7 -5 11 2 m-11 19 l8 2`,null,rim,2);
  }
  path(p,'M-29 92Q-35 63 -17 39L6 12Q27 -1 30 18L19 51L20 74L6 106',
    ramp(p,-26,37,27,60,['#753227','#b25b38','#e89960','#934730']),crease,2);
  nail(p,16,17,-1);
  path(p,'M-5 41L9 48L16 47M-4 46L8 51M-29 98L-19 78',null,crease,1.6);
  freckles(p,hand);
  p.translate(-27,90);sleeve(p);
  p.restore();
}

function writeHand(p,x,y,angle,lift) {
  p.save();p.translate(x,y);p.rotate(angle);
  p.save();p.translate(72-lift,65+lift);p.rotate(.67);p.scale(1.35,.72);
  halo(p,0,0,92,'#1f1011be');halo(p,54,16,73,'#190c11d8');p.restore();
  stroke(p,[[-lift,lift],[104,19+lift]],'#30111977',3);
  const skin=ramp(p,61,85,129,-19,['#753025','#a45035','#d7814e','#f3ac6a','#b56b47']);
  const hand='M39 9Q35 29 51 43L67 57L76 71Q83 91 105 95Q130 107 136 126L220 66L175 32Q155 18 138 -7Q130 -28 111 -28L78 -29Q55 -22 39 9Z';
  path(p,hand,skin,crease,2);
  // Fingers curled behind the holder.
  for(let i=2;i>=0;i--){
    p.save();p.translate(41+i*19,24+i*21);p.rotate(-.52);
    path(p,'M0 21Q-16 6 -3 -10Q12 -29 35 -28L56 -21L68 -4L36 -9L17 7Q10 25 0 21Z',
      ramp(p,0,-25,3,17,['#cc794d','#9f4e36','#5d2826']),crease,2);
    path(p,'M19 -21L26 -11M23 -22L29 -15M0 -3L9 4',null,crease);
    p.restore();
  }
  // Blued steel nib, brass ferrule and polished black pearwood.
  p.save();p.rotate(-.47);
  path(p,'M0 0L14 -5L25 -5L26 5L13 5Z','#af8c58',dark);
  stroke(p,[[0,0],[15,0]],dark,1.5);oval(p,13,0,2,2,dark);
  rect(p,9,-3,14,1,'#ffdd93');
  path(p,'M23 -6Q56 -10 79 -7L218 -4Q232 0 218 4L79 8Q57 10 23 6Z',
    ramp(p,50,-7,50,8,['#392225','#9e5531','#311d1f','#15121b']),dark,2);
  for(const u of [23,26,30,87,91,174])rect(p,u,-6,2,12,gold);
  stroke(p,[[107,-5],[210,-3]],'#efaf6875',1.5);
  p.restore();
  path(p,'M38 -7Q17 -13 31 -30L52 -49Q60 -56 72 -54L106 -46Q118 -44 126 -32L146 -5L165 28L133 15Q104 7 94 -16L70 -26L49 -10Z',
    ramp(p,73,-53,63,-9,['#ffbb76','#ce7446','#ae5a3c','#833a2a']),crease,2);
  nail(p,39,-21,-.79);
  path(p,'M26 5Q25 -10 39 -11L58 -11L83 7Q93 16 110 18L143 47L113 78Q80 55 67 28L42 22Q29 19 26 5Z',
    ramp(p,85,2,58,41,['#ef9e63','#c66b45','#793527']),crease,2);
  nail(p,40,3,.1);
  path(p,'M52 -47L63 -39L66 -32M56 -49L66 -40M97 -43L93 -35L93 -28M64 -3L58 8L57 17M69 0L62 9M85 22L96 42M104 72L123 86',null,crease,1.6);
  path(p,'M52 -47L61 -51L73 -51M102 -44L115 -39L124 -29M64 -6L80 6L89 9M120 -20L141 7L165 20M122 23L165 47',null,rim,2.4);
  freckles(p,hand);
  p.translate(156,66);p.rotate(-.96);sleeve(p);
  p.restore();
}

export function ledger(p,s,t) {
  const {page,dipPen,write,hover}=s,{lean,power}=lightAt(t);
  p.save();
  oak(p);
  path(p,'M382 58L678 48L691 458L631 499L365 516L349 466Z','#160c17b2');
  bottle(p);
  p.save();p.translate(387,72);p.rotate(-.06);
  stack(p,false);
  const {u,v,lift}=freshWriting(p,write);
  const fold=Math.cos(Math.PI*page), arch=Math.sin(Math.PI*page);
  if(arch>.01){
    p.save();p.globalAlpha=arch*.7;
    path(p,'M-3 -1L-5 420L-260 480L-274 83Z',ramp(p,0,0,-274,30,['#120b13','#190f1700']));
    p.restore();
  }
  if(Math.abs(fold)>.002){
    p.save();p.transform(fold,-.22*arch,.025*arch,1,0,0);
    if(fold>0)cover(p);else stack(p,true);
    p.restore();
  }
  turn(p,277*fold+arch*8,327-61*arch,page);
  p.restore();
  const dip=cap(dipPen*2.6), arrive=cap((dipPen-.54)/.46);
  const rest=hover*(12+.8*Math.sin(t*3.9));
  // Preserve the old approach and resting pose; use the exact leaf transform
  // during the contact interval. Hover carries the raised nib back to its old rest.
  const tx=mix(u,143,hover),ty=mix(v,183-5*Math.sin(56)**2,hover);
  const precise=cap(write*144)*(1-hover);
  const c=mix(.9982,Math.cos(.06),precise),sn=mix(.06,Math.sin(.06),precise);
  const x=mix(mix(767,794,dip),387+tx*c+ty*sn,arrive)+rest*.18;
  const y=mix(mix(217,89,dip),72+ty*c-tx*sn,arrive)-Math.sin(Math.PI*arrive)*64-rest;
  writeHand(p,x,y,.03*Math.sin(write*69)+.28*dip*(1-arrive)-.13*hover,rest+lift);
  halo(p,937+lean,180,511,'#ff9e232f');
  p.globalAlpha=cap(power);
  halo(p,957,190,460,'#ffbd483d');
  p.restore();
}
