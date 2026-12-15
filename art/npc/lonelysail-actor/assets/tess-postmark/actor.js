import {sculpt} from '#tess-head';
import {oval,path,poly,rect,ramp,seed,stroke} from '../amos/film/paint.js';
import {grip} from '../amos/film/hands.js';
import {cast,guardSample,stampContact,duration,surfaceY,sleeveShape,offset,mid} from './pose.mjs';
import {mixTessFace} from './affect.mjs';
import {bagShape,handoffSample} from './handoff.mjs';
export {cast,guardSample,stampContact,duration};
export {bagContact,handoffDuration,handoffSample} from './handoff.mjs';
export {tessAffects,tessFaceWeights,mixTessFace} from './affect.mjs';
const width=440,height=332;

function room(p){
 rect(p,0,0,width,height,ramp(p,60,25,408,208,['#22323b','#2d3b40','#18232d']));
 const noise=seed(763);
 for(let i=0;i<410;i++){
  const x=noise()*440,y=noise()*270;
  rect(p,x,y,1+11*noise(),.8,i%5?'#151e254a':'#b6a5893b');
 }
 path(p,'M20 199V45Q47 23 115 16L119 198Z','#343a3c','#202a30',6);
 path(p,'M30 187V49Q58 34 110 24L111 188Z',ramp(p,45,47,113,181,['#53656a','#6d8583','#3b575b']),'#58493f',2.6);
 poly(p,[[34,65],[83,39],[109,38],[107,151],[35,167]],'#89978a1f');
 for(const x of [57,82])poly(p,[[x-2,37],[x+2,37],[x+3,191],[x-2,191]],'#493b35');
 for(const y of [95,141])stroke(p,[[29,y+3],[108,y-7]],'#413d38',3);
 stroke(p,[[31,187],[110,191],[117,196]],'#a48667',2);
 const rain=seed(291);
 for(let i=0;i<24;i++){const x=31+72*rain(),y=58+119*rain();stroke(p,[[x,y],[x-2,y+5+7*rain()]],'#b1bcb16b',.52);}
 for(const y of [36,79,135]){
  path(p,`M326 ${y}L414 ${y-5}L418 ${y+5}L321 ${y+10}Z`,'#302b2a','#161d25',1.1);
  stroke(p,[[329,y+2],[410,y-3]],'#766351',1);
 }
 for(let i=0;i<5;i++){
  const x=338+i*15,y=153-i%3*4;
  path(p,`M${x} ${y}l9 -1 3 36 -12 3Z`,i%2?'#7b6856':'#665e51','#322d2e',.9);
  stroke(p,[[x+1,y+5],[x+8,y+4]],'#a4947f',.63);
 }
 path(p,'M328 199l86 -12 6 12 -94 13Z','#403738','#182029',1);
 stroke(p,[[329,201],[414,190]],'#95806a',1.1);
 const v=p.createRadialGradient(197,126,43,203,140,289);
 v.addColorStop(0,'#14182100');v.addColorStop(1,'#101420a9');rect(p,0,0,width,height,v);
}

const jacket='M-51 -5Q-39 -17 -24 -17L-18 -23L26 -17Q47 -16 59 6L62 51 69 109Q39 117 18 117L-51 111 -69 89 -64 54Z';
function body(p,s){
 const [x,y]=s.shoulder;
 p.save();p.translate(x,y);
 path(p,jacket,ramp(p,-68,-5,62,120,['#738080','#474c52','#35404b','#202d39','#18222c']),'#212a30',2);
 for(const [shape,color] of [
  ['M-53 1Q-33 -12 -20 -11L-24 62 -53 101 -66 87 -62 54Z','#626862'],
  ['M-29 2 -14 -17 -4 -11 -10 22 -9 59 -33 93 -49 106 -43 61Z','#586461'],
  ['M21 -10 41 -11 55 9 51 63 67 106 20 115 13 72Z','#33414d'],
  ['M-53 58 -40 72 -48 80 -54 101 -65 87 -64 54Z','#3b484c'],
 ])path(p,shape,color);
 p.save();p.clip(new Path2D(jacket));const r=seed(2218);
 for(let i=0;i<770;i++){const x=-72+r()*141,y=-23+r()*142;rect(p,x,y,1+r()*2.4,.84,i%7?'#18232e37':'#e3c9a545');}
 p.restore();
 path(p,'M-22 -16L-10 -15L38 93L29 108L20 98Z',ramp(p,-24,-6,36,104,['#a18967','#75624e','#50443d','#49393b']),'#382a28',1.35);
 stroke(p,[[-18,-13],[-4,20],[11,52],[26,83],[35,99]],'#b58e66',.83);
 for(let i=0;i<12;i++){const t=i*7;stroke(p,[[-18+t*.437,-9+t],[-16+t*.437,-7+t]],'#c2a790',.6);}
 path(p,'M-50 55 -27 46 -23 72 -47 79Z','#555953','#303d46',1.35);
 stroke(p,[[-48,57],[-29,50],[-26,55]],'#9f9279',1.1);
 oval(p,-35,60,1.9,1.6,'#b5a187');
 stroke(p,[[-34,102],[-18,100],[-7,110],[5,108]],'#6c6b61',1.2);
 p.restore();
}
function neckAndScarf(p,s){
 const [x,y]=s.head,[sx,sy]=s.shoulder,base=sx-9,edge=sy-1;
 path(p,`M${x-11} ${y+21}Q${x+1} ${y+18} ${x+10} ${y+23}L${base+15} ${edge+8}L${base-15} ${edge+7}Z`,
   ramp(p,x-13,y+30,x+11,y+35,['#66545a','#a57565','#cb9276','#9d6458']));
 p.save();p.translate(sx-9,sy-9);
 path(p,'M-26 -2Q-12 5 -4 5L14 -6 24 -3 26 10 18 17 2 23 -9 16 -29 10Z',
  ramp(p,-27,2,22,18,['#8f7666','#b39673','#6e6a66','#7f675b','#534a50']),'#39363a',1.2);
 path(p,'M-10 14Q-18 29 -18 40L3 42 12 34 12 18Z','#726152','#5f5650',1);
 for(let i=0;i<8;i++)stroke(p,[[-5-i*2,13],[-10-i*1.35,17],[-10-i*1.4,27]],'#b79e83',.8);
 p.restore();
}
const point=a=>a.map(v=>v.toFixed(2)).join(' ');
const polyline=a=>a.map(point).join('L');
const across=({c,n},w)=>[offset(c,n,-w),offset(c,n,w)];
const matteCoat={
 right:['#39474d','#4c595b','#5b6562','#505b59','#3f4a4d'],
 left:['#354248','#465154','#535d5a','#485655','#37444b'],
 warp:.18, weft:.16, seam:.34, crease:.38, edge:.21,
 handShadow:[73,51,52],handRange:[153,116,82],
};
const tone=([r,g,b],a)=>`rgba(${r},${g},${b},${a})`;
function curvedCross(p,row,span,along,fill,size){
 const [l,r]=across(row,span);
 path(p,`M${point(l)}Q${point(offset(row.c,row.v,along))} ${point(r)}`,null,fill,size);
}

export function paintSleeve(p,shoulder,elbow,hand,right){
 const form=sleeveShape(shoulder,elbow,hand,right);
 const {rows,sections,cuff,fore}=form,cap=rows[0],e=sections(0,.75);
 const l=rows.map(x=>x.left),r=rows.map(x=>x.right).reverse();
 const shell=`M${polyline(l)}Q${point(offset(cuff.c,fore,1.4))} ${polyline(r)}Q${point(offset(cap.c,cap.v,-8.2))} ${point(l[0])}Z`;
 const top=offset(e.c,e.n,-e.w*.84),bottom=offset(e.c,e.n,e.w);
 const look=matteCoat,palette=right?look.right:look.left;
 path(p,shell,ramp(p,...top,...bottom,palette),'#333d41',1);
 p.save();p.clip(new Path2D(shell));
 // Broken warp and weft marks follow the actual arm frame. A few recent
 // compression folds sit by the bend; nothing traces a wet specular tube.
 const random=seed(right?7:13);
 for(let i=0;i<240;i++){
  const q=sections(i%2,random()),[x,y]=offset(q.c,q.n,(random()-.5)*q.w*1.8);
  const cross=i%4===0, v=cross?q.n:q.v, span=.65+random()*(cross?1.8:2.25);
  const a=[x,y],b=offset(a,v,span),wear=i%9===0;
  path(p,`M${point(a)}L${point(b)}`,null,tone(wear?[148,139,116]:[30,43,50],(cross?look.weft:look.warp)*(wear?1:.73)),.66);
 }
 for(const part of [0,1]){
  for(let i=0;i<7;i++){
   const j=i/7+.05*(i%2),a=sections(part,j),b=sections(part,j+.082),w=right?.71:.75;
   const u=offset(a.c,a.n,-a.w*w),v=offset(b.c,b.n,-b.w*w);
   path(p,`M${point(u)}L${point(v)}`,null,tone([160,162,143],look.seam*(i%3===0?.9:.51)),.75);
  }
 }
 const inner=Math.sign(rows[0].v[0]*cuff.v[1]-rows[0].v[1]*cuff.v[0]);
 for(const [row,reach,depth] of [[sections(0,.82),.74,4.1],[sections(1,.19),.59,-3.5]]){
  const l=offset(row.c,row.n,row.w*inner*.86),r=offset(row.c,row.n,-row.w*inner*reach);
  const bend=offset(offset(row.c,row.n,inner*1.6),row.v,depth);
  path(p,`M${point(l)}Q${point(bend)} ${point(r)}`,null,tone([34,45,49],look.crease),1.45);
  const gain=offset(bend,row.v,depth>0?-1.55:1.55);
  path(p,`M${point(offset(l,row.v,-1.2))}Q${point(gain)} ${point(offset(r,row.n,inner*2.4))}`,null,tone([154,158,137],look.crease*.49),.93);
 }
 // Sparse shallow edge light, deliberately darker than the old broad stripe.
 for(const [a,b] of [[.19,.32],[.38,.44],[.53,.62],[.76,.85]]){
  const u=sections(0,a),v=sections(0,b);
  path(p,`M${point(offset(u.c,u.n,-u.w*.94))}L${point(offset(v.c,v.n,-v.w*.94))}`,null,tone([161,162,141],look.edge),.91);
 }
 p.restore();
 const band=sections(1,.86);
 const cuffPath=`M${point(band.left)}Q${point(mid(band.left,cuff.left,.63))} ${point(cuff.left)}Q${point(offset(cuff.c,fore,2.4))} ${point(cuff.right)}L${point(band.right)}Q${point(offset(band.c,fore,-1.1))} ${point(band.left)}Z`;
 path(p,cuffPath,ramp(p,...cuff.left,...cuff.right,['#3a4346','#5e6866','#67716b','#515c5a','#3b444a']),'#3a4145',1);
 curvedCross(p,cuff,cuff.w*.78,1.25,'#8d938363',.84);
 return form;
}

export function wristSkin(p,{joint,hand,fore,cuff}){
 const n=cuff.n, a=offset(joint,fore,-1.55), b=offset(hand,fore,1.25);
 const al=offset(a,n,-3.35),ar=offset(a,n,3.35),bl=offset(b,n,-3.25),br=offset(b,n,3.5);
 path(p,`M${point(al)}Q${point(offset(joint,n,-3.8))} ${point(bl)}L${point(br)}Q${point(offset(joint,n,3.8))} ${point(ar)}Q${point(offset(a,fore,-.78))} ${point(al)}Z`,
   ramp(p,...al,...ar,['#78574f','#b1826c','#986e61','#643e43']),'#624953',.5);
}

let mutedGrip;
// Keep the source hand's knuckles, fingers and silhouette. Locally grade
// its procedurally drawn pigment to the other hand's quieter quay light;
// soften only granular pigment on opaque skin, never the alpha/edge.
export function postalGrip(p,anchor,rotation,mirror=1){
 if(!mutedGrip){
  const c=Object.assign(document.createElement('canvas'),{width:92,height:80});
  const g=c.getContext('2d',{willReadFrequently:true});g.translate(46,40);
  grip(g,0,0,-1,false);
  const img=g.getImageData(0,0,92,80),pix=img.data,stock=pix.slice();
  const light=i=>stock[i]*.229+stock[i+1]*.659+stock[i+2]*.112;
  for(let i=0;i<pix.length;i+=4){
   if(!stock[i+3])continue;
   let y=light(i),avg=3*y,n=3;
   if(stock[i+3]>244){
    for(const k of [-368,368,-4,4]){
     const j=i+k,l=light(j);
     if(j>=0&&j+3<stock.length&&stock[j+3]>244&&Math.abs(l-y)<36){avg+=l;n++;}
    }
   }
   y=.57*y+.43*avg/n;
   const t=Math.max(0,Math.min(1,(y-24)/169));
   for(let c=0;c<3;c++)pix[i+c]=matteCoat.handShadow[c]+matteCoat.handRange[c]*t;
  }
  g.putImageData(img,0,0);mutedGrip=c;
 }
 p.save();p.translate(...anchor);p.rotate(rotation);p.scale(.31*mirror,.31);p.drawImage(mutedGrip,-46,-40);p.restore();
}

function satchel(p,{numbered=true,shadow=true,handle}={}){
 if(shadow)oval(p,102,274,62,15,'#111b22b8');
 path(p,'M51 218Q75 202 100 209Q122 199 147 217L152 267Q111 285 55 268Z',
  ramp(p,49,224,148,266,['#363839','#606355','#545849','#424942','#263438']),'#221f27',2);
 path(p,'M57 216Q91 200 140 212L146 234Q90 246 52 237Z',
  ramp(p,56,209,135,235,['#797b68','#7b7661','#626650','#4e5448']),'#3e403a',1.15);
 stroke(p,[[57,234],[70,236],[98,233],[139,230]],'#b29d7c',.85);
 for(const x of [73,121]){
  path(p,`M${x-4} 213l10 -1 2 46 -9 4Z`,'#685249','#393238',1);
  rect(p,x-4,237,11,9,'#b79560');rect(p,x-1,239,5,5,'#3d3935');rect(p,x+3,237,1,7,'#dfbb7f');
 }
 if(numbered){
  path(p,'M96 239l15 -2 2 16 -14 2Z','#a38f6e','#5c5048',1);
  // No font/font fallback needed for the bag's existing number.
  stroke(p,[[100,243],[99,247],[104,246],[104,242],[105,251]],'#433e38',.8);
  stroke(p,[[106,242],[110,241],[108,249]],'#433e38',.8);
 }
 if(handle&&handle[1]<212){
  const [[a,b],[c,d]]=bagShape.hinges, [u,v]=handle;
  const loop=`M${a} ${b}Q${a+1.4} ${v+1.25} ${u} ${v}Q${c-1.6} ${v+.28} ${c} ${d}`;
  path(p,loop,null,'#362b29',5.1);
  path(p,loop,null,'#826954',3);
  path(p,`M${a+2.2} ${b-1.75}Q${a+3} ${v+.7} ${u} ${v-.55}Q${c-6} ${v-.4} ${c-3} ${d-4}`,null,'#b09371',.75);
  for(const [x,y] of bagShape.hinges){oval(p,x,y-1,1.36,1.18,'#8b795d');oval(p,x,y-1,.65,.65,'#bb9d6e');}
 }
 const r=seed(35);
 for(let i=0;i<79;i++)rect(p,56+r()*88,219+r()*47,1+2.8*r(),.65,i%3?'#272f326a':'#d8bea33d');
}
function desk(p,s,{bag=true,paper=true}={}){
 path(p,'M-10 251L436 247 459 295 -7 299Z',ramp(p,0,250,331,298,['#594939','#7f684e','#554438','#493b33']),'#252c31',1.15);
 poly(p,[[0,295],[442,291],[448,338],[-1,335]],ramp(p,0,292,300,330,['#4f3b32','#362d2c','#29252a']));
 for(const y of [260,277,292,309,320]){
  stroke(p,[[0,y],[154,y+3],[439,y-3]],'#27252889',1.25);
  stroke(p,[[2,y+1],[114,y+2],[440,y-2]],'#9d815b61',.72);
 }
 const r=seed(4681);
 for(let i=0;i<239;i++){const x=r()*440,y=253+r()*76;rect(p,x,y,1+13*r(),.63,i%4?'#191c2943':'#ebbc7b51');}
 oval(p,s.foot[0]+5,surfaceY+1,21,4,`rgba(22,16,19,${.14+.30*s.bearing})`);
 if(bag)satchel(p);
 if(!paper)return;
 path(p,'M230 259l83 -4 19 20 -83 6Z',ramp(p,235,259,323,281,['#cfc09e','#c9b48d','#a89071']),'#665649',1.05);
 stroke(p,[[249,265],[276,265],[292,263]],'#9c866b',.93);
 stroke(p,[[256,271],[271,270]],'#9c866b',.7);
 // The impression exists from the strike, but the opaque stamp sole
 // masks it until the edge has risen through the projected ring.
 if(s.impressionVisible){
  const x=278,y=266.8;
  p.save();p.translate(x,y);p.scale(1,.37);p.rotate(-.14);
  const ring='M-10 0Q-9 -8 -3 -9Q5 -10 9 -5Q13 1 9 6Q3 12 -5 8Q-9 6 -10 0Z';
  path(p,ring,null,'#783f3b',1.46);
  stroke(p,[[-7,-3],[6,-3]],'#783f3b',1.32);
  stroke(p,[[-6,1],[7,1]],'#783f3b',.91);
  stroke(p,[[-4,5],[4,5]],'#783f3b',.91);p.restore();
 }
}
function stamp(p,s){
 p.save();p.translate(...s.foot);p.rotate(s.angle);
 // The true lower edge of the rubber is at Y=0; the paper lives at that
 // edge only during contact. Draw fills, not a leaking centered outline.
 oval(p,0,-2.8,12,2.8,'#322126');
 path(p,'M-12 -8Q-3 -11 11 -8L12 -2Q-3 1 -12 -2Z',
   ramp(p,-12,-7,12,-4,['#3e2a29','#72523d','#ad8658','#623f2d']));
 stroke(p,[[-9,-7],[2,-8],[9,-7]],'#d8ba84',1.05);
 path(p,'M-3 -8L-4 -20 -6 -24Q-9 -30 -4 -33Q2 -37 7 -31Q10 -26 5 -22L3 -18 3 -8Z',
  ramp(p,-6,-28,6,-23,['#462e2e','#805c45','#b28b68','#654637']),'#3b292b',.72);
 stroke(p,[[-4,-28],[-1,-31],[4,-30]],'#e4bf86',.84);p.restore();
}
function leftPress(p,[x,y]){
 p.save();p.translate(x,y);
 path(p,'M-8 -8Q-2 -11 3 -8L5 -5 14 -4Q17 -2 13 -1L7 -1 12 0Q13 2 9 3L4 2 -1 -2 -6 -2Z',
  ramp(p,-8,-6,14,0,['#8d6659','#c19071','#a8735c','#885d54']),'#543c40',.7);
 stroke(p,[[-1,-6],[4,-4],[9,-4]],'#e3b58a',.85);
 stroke(p,[[4,-1],[9,0],[12,0]],'#684941',.72);p.restore();
}
export function drawTess(canvas,t,{yaw,scene=true,face}={}){
 const s=guardSample(t,{yaw}),p=canvas.getContext('2d'),zoom=Math.min(canvas.width/width,canvas.height/height);
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate((canvas.width-width*zoom)/2,(canvas.height-height*zoom)/2);p.scale(zoom,zoom);
 if(scene)room(p);
 body(p,s);neckAndScarf(p,s);
 p.save();p.translate(...s.head);p.scale(.82,.82);sculpt(p,0,0,{...mixTessFace(s.expression,face),lampY:139});p.restore();
 desk(p,s);
 const [x,y]=s.shoulder;
 const l=paintSleeve(p,[x-46,y+4],[x-53,211],[s.left[0]-5,s.left[1]-4],false);
 wristSkin(p,l);leftPress(p,s.left);
 const r=paintSleeve(p,[x+44,y+3],[x+66+5*s.bearing,185+10*s.bearing],s.right,true);
 wristSkin(p,r);stamp(p,s);postalGrip(p,s.right,.03+s.angle);
 p.restore();return s;
}
// Optional authoring fragment. Exactly the stock closing stamp frame at
// a joined t=0; afterwards only this clip decides its tabletop blocking.
export function drawTessHandoff(canvas,t,{yaw,scene=true,fromPostmark=false,face}={}){
 const s=handoffSample(t,{yaw,fromPostmark});
 if(fromPostmark&&s.t===0){
  drawTess(canvas,3.6,{yaw,scene,face});return s;
 }
 const p=canvas.getContext('2d'),zoom=Math.min(canvas.width/width,canvas.height/height),base=s.base;
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate((canvas.width-width*zoom)/2,(canvas.height-height*zoom)/2);p.scale(zoom,zoom);
 if(scene)room(p);
 body(p,s);neckAndScarf(p,s);
 p.save();p.translate(...s.head);p.scale(.82,.82);sculpt(p,0,0,{...mixTessFace(base.expression,face),lampY:139});p.restore();
 desk(p,{...base,...s.stamp,bearing:0},{bag:false,paper:fromPostmark});
 const [x,y]=s.shoulder,{bag}=s;
 const low=bag.elevation;
 if(low===0&&bag.anchor[0]===bagShape.pivot[0])oval(p,102,274,62,15,'#111b22b8');
 else oval(p,bag.anchor[0]-2,bag.supported[1]+low+2,53+low*.12,9+low*.12,`rgba(19,26,31,${.36-low*.0041})`);
 const right=paintSleeve(p,[x+44,y+3],s.rightElbow,s.right,true);
 wristSkin(p,right);stamp(p,s.stamp);
 if(s.rightGripping>0){
  p.save();p.globalAlpha=s.rightGripping;postalGrip(p,s.right,.03+s.stamp.angle);p.restore();
 }
 if(s.rightGripping<1){
  p.save();p.globalAlpha=1-s.rightGripping;p.translate(...s.right);p.scale(-1,1);leftPress(p,[0,0]);p.restore();
 }
 const left=paintSleeve(p,[x-46,y+4],s.leftElbow,s.leftCuff,false);wristSkin(p,left);
 p.save();p.translate(...bag.anchor);p.rotate(bag.angle);p.scale(bag.scale,bag.scale);
 p.translate(-bagShape.pivot[0],-bagShape.pivot[1]);satchel(p,{numbered:fromPostmark,shadow:false,handle:bag.handleLocal});p.restore();
 if(s.leftGripping<1){p.save();p.globalAlpha=1-s.leftGripping;leftPress(p,s.left);p.restore();}
 if(s.leftGripping>0){p.save();p.globalAlpha=s.leftGripping;postalGrip(p,s.left,-.11+bag.angle,-1);p.restore();}
 p.restore();return s;
}

export function drawTessHead(canvas,degrees,{seconds=1.1,face,blink,clay=false}={}){
 const s=guardSample(seconds,{yaw:degrees}),p=canvas.getContext('2d'),z=Math.min(canvas.width,canvas.height)/128;
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);p.translate(canvas.width*.50,canvas.height*.54);p.scale(z,z);
 sculpt(p,0,0,{...mixTessFace(s.expression,face,blink),lampY:139,clay});p.restore();
}
