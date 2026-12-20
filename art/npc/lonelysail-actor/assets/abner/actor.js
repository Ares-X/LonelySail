import {sculpt} from '#abner-sculpt';
import {rect,poly,path,oval,stroke,seed,ramp,halo} from '../amos/film/paint.js';
import {sample,shaving,duration,camera,project,woodY,benchY,mark,ribEnds,action} from './pose.mjs';
export {sample,duration,action,project};
export {createPlaneSound} from './foley.mjs';
const W=480,H=318;
const st=(p,pts,tone,width=.65)=>stroke(p,pts,tone,width);
const q=pt=>pt.map(n=>n.toFixed(3)).join(' ');
const soft=(p,pts,c,width=1)=>{p.save();p.lineCap='round';p.lineJoin='round';st(p,pts,c,width);p.restore();};
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function workshop(p,view){
 rect(p,0,0,W,H,ramp(p,26,5,454,269,['#292d2d','#292d2d','#343b3e','#2b2d2f','#272027']));
 const vert=11*Math.sin(view*Math.PI/180);
 p.save();p.translate(vert,0);
 path(p,'M265 10L465 23 483 176 289 160Z','#4a4a43','#221f21',12);
 path(p,'M270 15L464 30 471 168 290 155Z',ramp(p,270,24,285,148,['#7b8586','#88999c','#738688','#626f6d']));
 for(let i=0,r=seed(611);i<82;i++){
  const y=46+r()*100,x=276+r()*192;
  if(x<278+(y-48)*.14||x>464)continue;
  st(p,[[x,y],[x+2+r()*14,y+.2]],i%7?'#aab8b63c':'#55666c59');
 }
 path(p,'M304 141Q353 111 396 102L527 78 527 183 294 170Z','#474d4b','#4e514b',1);
 for(const d of ['M286 145Q372 114 477 103','M291 151Q380 121 486 108','M293 157Q381 131 487 115','M305 160Q399 139 496 126'])
  path(p,d,null,'#67645a',1.1);
 for(let i=0;i<5;i++){
  const x=307+i*37,y=137-i*7;
  path(p,`M${x} ${y+22}Q${x+3} ${y-15} ${x+15} ${y-26}`,null,'#353b3c',4.2);
  st(p,[[x+1,y+3],[x+6,y-13]],'#8c8d7b',.75);
 }
 for(const xx of [267,331,401,467]){
  const d=xx===267?21:12;
  path(p,`M${xx} 8L${xx+7} 8 ${xx+d+7} 177 ${xx+d} 177Z`,ramp(p,xx,19,xx+5,170,['#615044','#4c453e','#3f3b37']),'#322d29',1.6);
 }
 st(p,[[272,56],[468,71]],'#3b3a34',7);
 st(p,[[280,60],[468,75]],'#7a7563',.85);
 path(p,'M245 165L482 182 490 200 255 183Z',ramp(p,250,165,362,200,['#7a6650','#564a3e','#453c34']),'#2b2825',1.5);
 for(const x of [27,58,105,155,205,248]){
  path(p,`M${x} -9L${x+7} -9 ${x+3} 233 ${x-6} 235Z`,ramp(p,x-2,27,x+6,27,['#292426','#4b3e36','#363038']),'#221f23',.65);
 }
 halo(p,61,84,93,'#d89a4824');
 st(p,[[56,0],[55,56]],'#222126',1.9);
 path(p,'M47 67L50 60 62 59 66 67 66 91 64 97 48 97 44 91Z','#3b3023','#211e22',1.6);
 path(p,'M48 70L63 69 62 89 49 90Z',ramp(p,47,69,62,89,['#ead29a','#d2a467','#865a3b']));
 st(p,[[53,69],[52,92]],'#5b442c',1.2);st(p,[[60,69],[59,92]],'#5b442c',1.2);
 st(p,[[43,92],[66,91]],'#242025',1.8);st(p,[[47,68],[65,68]],'#504231',1);
 for(let i=0,r=seed(1907);i<445;i++){
   const x=r()*W,y=r()*209;
   if(x>269&&y>23&&y<167)continue;
   st(p,[[x,y],[x+(i%7?0.7:1.25),y+1+r()*8]],i%3?'#0f142029':'#bc845131',.48);
 }
 p.restore();
}
const shirt='M-81 11Q-62 -12 -44 -16L-17 -23 11 -21Q52 -21 77 1Q94 16 92 48L76 83 78 132 -83 132 -88 76 -98 44Q-97 27 -81 11Z';
const apron='M-46 25L29 24Q37 29 39 39L54 108 76 136 -70 137 -60 105 -53 41Q-49 34 -46 25Z';
function weave(p,d,n,code,bounds,light,dark){
 p.save();p.clip(new Path2D(d));
 const r=seed(code),[x0,y0,w,h]=bounds;
 for(let i=0;i<n;i++){
  const x=x0+r()*w,y=y0+r()*h,k=.58+1.9*r();
  st(p,[[x,y],[x+(i%6?k:.31),y+(i%6?.51:k)]],i%3?dark:light,.51);
 }
 p.restore();
}
function torso(p,[x,y]){
 p.save();p.translate(x,y);
 path(p,shirt,ramp(p,-68,5,84,114,['#b59b80','#93816e','#857b6e','#7e7a74','#645b55']),'#3d3330',1.35);
 path(p,'M-79 22Q-64 2 -43 -9L-18 -16 -18 -5 -64 39 -84 43Z','#cfb39367');
 path(p,'M49 -11Q75 -4 82 14L89 37 76 58 70 35 52 23Z','#a59d8ba0');
 path(p,'M-87 52L-67 65 -65 108 -70 131 -83 124Z','#605c54');
 path(p,'M63 45Q68 62 79 71L76 88 76 131 58 125Z','#55534e');
 for(const d of ['M-76 15Q-67 29 -67 53','M-83 32Q-72 39 -76 61','M-55 3Q-49 21 -50 39','M46 -6Q55 9 63 29','M67 41Q73 58 79 63'])
   path(p,d,null,'#62594ed0',1.0);
 weave(p,shirt,500,498,[-97,-18,189,147],'#e4c6975a','#443a323b');
 path(p,'M-21 -20L-14 -26 -6 -11 15 -19 10 10 -1 29 -12 11Z',
  ramp(p,-25,-19,10,30,['#a26f53','#bc835e','#94684f','#795545']),'#654b3a',.9);
 path(p,'M-22 -21L-38 -15 -34 7 -17 19 -16 -6 -6 -9Z','#b8a48c','#574c3f',.8);
 path(p,'M15 -22L28 -18 35 -5 25 16 13 17 9 -3Z','#b1a593','#675745',.8);
 st(p,[[-34,-11],[-26,4],[-20,10]],'#d4b89b9a');st(p,[[27,-14],[29,-8],[26,6]],'#d8c3aca0');
 for(const [a,b] of [[-47,-48],[29,21]]){
  poly(p,[[b-3,-10],[b+4,-12],[a+9,39],[a-1,40]],ramp(p,b,0,a+8,35,['#865d45','#5a463a','#715039']));
  for(const u of [-.2,5.5])st(p,[[b+u,-9],[a+u,32]],'#aa896466',.75);
 }
 path(p,apron,ramp(p,-56,27,69,124,['#725240','#553c34','#594036','#473431','#3a2c2a']),'#362922',1.15);
 weave(p,apron,610,298,[-71,26,150,108],'#bda08266','#372a2965');
 for(const d of ['M-46 27L27 27 35 36 48 102','M-49 42Q-51 58 -55 73L-59 99','M-48 64Q-12 69 34 65','M-39 83Q-6 91 39 82','M-35 91L36 90 43 123 -48 125Z'])
  path(p,d,null,'#c3986b70',.66);
 for(const a of [-45,30]){
  path(p,`M${a-4} 32l8 -1 2 9 -9 1Z`,null,'#b89d6a',1.55);
  st(p,[[a,32],[a+.8,39]],'#5b4730',1.0); oval(p,a,43,1.1,1.1,'#977653');
 }
 st(p,[[4,91],[8,68],[10,66]],'#a0794e',3.2);
 st(p,[[14,92],[15,62],[16,55]],'#675d51',2.3);
 p.restore();
}
function faceState(s,angle){
 const em=.14*s.gaze+.08*s.liftEye;
 const u=(s.t+1.5)%2.967;
 return {modelYaw:.26+angle*Math.PI/180+.110*s.gaze-.085*s.liftEye,pitch:.18-.08*s.liftEye+.084*s.gaze,
  tilt:-.105+.035*s.bend, blink:Math.max(0,1-Math.abs(u-.62)/.102),
  gaze:-.62+.99*s.gaze,gazeY:.72-.77*s.liftEye,face:{alert:.31+em,press:.91,slant:.102*s.gaze,lower:.65},
  snap:1,light:{power:.68},lampY:66};
}
function slattedBench(p,P){
 const corners=[[6,benchY,-44],[466,benchY,-44],[471,benchY,77],[2,benchY,77]];
 const top=corners.map(P),low=[P([2,253,77]),P([471,253,77])];
 poly(p,top,ramp(p,...top[0],...top[2],['#6f5340','#886a50','#645044','#504338']));
 poly(p,[top[3],top[2],low[1],low[0]],ramp(p,...top[3],...low[1],['#534132','#6a5240','#3e312c']));
 for(let i=0,r=seed(906);i<435;i++){
   const x=r()*464,z=-43+r()*118,l=1+r()*19;
   if(x+l>469)continue;
   st(p,[P([x,benchY,z]),P([x+l,benchY,z-.18])],i%4?'#41302751':'#c0a07b7a',.65);
 }
 for(const z of [-30,7,42,75]){
  st(p,[P([5,benchY,z]),P([467,benchY,z])],'#3f2f27',1.1);
  st(p,[P([5,benchY,z+2]),P([467,benchY,z+2])],'#a68c6b68');
 }
 st(p,[top[3],top[2]],'#b38c698b',1.05);
 for(const x of [72,392])poly(p,[[x-10,251,70],[x+11,251,70],[x+14,316,70],[x-13,316,70]].map(P),'#40332c');
}
const back=(x)=>-39+5*Math.sin((x-106)/325*Math.PI),front=x=>30+3.2*Math.sin((x-106)/325*Math.PI);
const samples=Array.from({length:49},(_,i)=>ribEnds[0]+(ribEnds[1]-ribEnds[0])*i/48);
function timber(p,P){
 const f=samples.map(x=>P([x,woodY(x),front(x)])),b=samples.map(x=>P([x,woodY(x),back(x)]));
 const floor=samples.map(x=>P([x,benchY,front(x)]));
 soft(p,[P([111,benchY,35]), P([431,benchY,35])],'#32232061',6.5);
 poly(p,[...f,...floor.slice().reverse()],ramp(p,...f[0],...floor.at(-1),['#966c50','#694635','#5d4236','#4d362f']));
 poly(p,[...b,...f.slice().reverse()],ramp(p,...b[0],...f.at(-1),['#937056','#b28d68','#977459','#846853','#725a49']));
 st(p,f,'#ca9d756f',.83);
 for(let i=0,r=seed(714);i<300;i++){
  const x=108+312*r(),u=r(),l=1.3+r()*13,z=back(x)+(front(x)-back(x))*u;
  st(p,[P([x,woodY(x),z]),P([x+l,woodY(x+l),z])],i%5?'#442b2549':'#ead6a289',i%5?.47:.61);
 }
 for(const u of [.13,.29,.55,.85]){
  st(p,samples.map(x=>{const z=back(x)+(front(x)-back(x))*u+.75*Math.sin(x*.058+u*8);return P([x,woodY(x),z]);}),'#60412d69',.79);
 }
 for(const [x,n]of [[249,4],[274,3],[298,4],[320,1]])for(let j=0;j<n;j++){
  const u=x+j*3.9,y=woodY(u),z=mark[2]+j*.74;
  st(p,[P([u+.8,y-.06,z-5.4]),P([u,y-.06,z]),P([u-1.2,y-.06,z+4.15])],'#472e27',1.12);
  st(p,[P([u+1.5,y-.06,z-4.3]),P([u+.6,y-.06,z+3.4])],'#bc9371',.55);
 }
 for(let i=0,r=seed(1012);i<12;i++){
  const x=132+r()*157,z=36+r()*33,a=P([x,benchY,z]);
  const l=2+r()*5.8,b=1.1+r()*2.1;
  path(p,'M'+q(a)+'q'+q([l*.25,-b])+' '+q([l*.61,-b*.53])+'t'+q([l*.37,b*.18]),null,i%3?'#a67d51':'#d5b27b',.64);
 }
}
function plane(p,P,s){
 const {center:x,lift,z}=s.plane,X=(u,v,w)=>P([x+u,207-lift+v,z+w]);
 const face=[[-28,0,8],[27,0,8],[30,-6,8],[24,-13,8],[-25,-13,8],[-29,-7,8]].map(a=>X(...a));
 poly(p,[X(-25,-13,-9),X(24,-13,-9),X(24,-13,8),X(-25,-13,8)],'#8b6550');
 poly(p,face,ramp(p,...X(-27,-12,9),...X(24,1,9),['#8a5a3e','#6e4532','#765541','#4c332a']));
 st(p,[X(-28,0,9),X(27,0,9)],'#b7885c',.84);
 st(p,[X(-27,-10,9),X(24,-10,9)],'#b68a5d62',.64);
 poly(p,[X(1,-14,-7),X(6,-14,-7),X(9,-29,-4),X(4,-28,-4)],'#656d66');
 poly(p,[X(1,-14,8),X(6,-14,8),X(9,-29,4),X(4,-28,4)],ramp(p,...X(6,-27,4),...X(5,-14,7),['#c8c3a8','#8d8f7f','#515e59']));
 st(p,[X(3,-29,-4),X(10,-29,4)],'#bdbbaa',.9);
 st(p,[X(1,-.9,8.16),X(6,-.9,8.16)],'#b0aea1',.65);
 st(p,[X(9,-8,8.12),X(6,-2,8.12),X(2,-2,8.12)],'#4b352b',.65);
 if(s.cut){
   const from=X(5,-2,2),up=X(6,-3.9-s.load*5,3),away=X(1,-5.1-s.load*4,3.4);
   path(p,'M'+q(from)+'Q'+q(up)+' '+q(away),null,'#d4b484',.72+.31*s.load);
 }
 const rear=X(-15,-16,2),pilot=X(19,-16,-1);
 path(p,'M'+q(X(-23,-13,3))+'Q'+q(X(-25,-29,3))+' '+q(X(-17,-31,3))+'Q'+q(X(-9,-31,2))+' '+q(X(-11,-20,2))+'L'+q(X(-15,-13,3))+'Z',
  ramp(p,...X(-25,-28,3),...rear,['#ac7b55','#805237','#563827']),'#4a342e',.82);
 oval(p,...pilot,4.6,4.1,'#956d4b');st(p,[X(17,-20,-1),X(20,-20,-1)],'#bf956a');
}
// Same underlying arm, cuff outline and actor-space grip anchors. Compression
// comes from the local turn of its centerline; all pigment is inside the sleeve.
function rolledCloth(p,rows,cloth,near){
 const sh=rows[9],at=rows[3].v,to=rows[17].v;
 const twist=at[0]*to[1]-at[1]*to[0],inside=twist<0?1:-1;
 const bend=Math.min(.95,.25+Math.abs(twist));
 path(p,cloth,ramp(p,...sh.offset(-sh.r),...sh.offset(sh.r),near?
  ['#9b846d','#b09c84','#b9a88e','#968676','#6e6258']:
  ['#827264','#a08e7c','#a99a86','#908376','#665d54']),'#66594d',.72);
 p.save();p.clip(new Path2D(cloth));
 const point=(i,n,along=0)=>{
  const k=rows[i],a=k.offset(k.r*n);
  return [a[0]+along*k.v[0],a[1]+along*k.v[1]];
 };
 const g=[
  [3,6,5,-1, .40,.91, 2.1, .34],
  [7,10,8,-1,.11,.74,3.6,.49],
  [8,11,12, 1,.31,.76, 2.6,.35],
  [10,13,12,-1,.29,.91, 1.5,.41],
  [11,13,14, 1,.48,.85, 1.65,.32]
 ];
 for(const [i,j,k,part,u,v,l,opacity] of g){
  const side=part*inside;
  const a=point(i,side*v),b=point(j,side*u),c=point(k,side*(u-.11),l*bend);
  const edge=point(j,side*.78,l*bend);
  const d='M'+q(a)+'Q'+q(b)+' '+q(c)+'Q'+q(edge)+' '+q(a)+'Z';
  const lo=opacity*(.47+.57*bend);
  path(p,d,ramp(p,...a,...b,[[0,'rgb(50 44 38 / '+lo+')'],[.73,'#58474050'],[1,'#5e4e4100']]));
  path(p,'M'+q(point(i+1,side*v+.04))+'Q'+q(point(j,side*u,l*.65))+' '+q(c),null,'#d2ba9182',.71);
 }
 const p0=point(12,-1),p1=point(13,-.51),p2=point(12,.12),p3=point(13,1),p4=point(15,1),p5=point(15,.12),p6=point(15,-.55),p7=point(15,-1);
 const d='M'+q(p0)+'Q'+q(p1)+' '+q(p2)+'L'+q(p3)+' '+q(p4)+'Q'+q(p5)+' '+q(p6)+'L'+q(p7)+'Z';
 path(p,d,ramp(p,...p0,...p4,['#a4937f','#bdae96','#928371','#776b5f']));
 path(p,'M'+q(point(14,-.97))+'Q'+q(point(14,-.18,1.8))+' '+q(point(14,.87)),null,'#54473c88',.67);
 path(p,'M'+q(point(13,-.90))+'Q'+q(point(13,-.15,1.25))+' '+q(point(13,.82)),null,'#d4c19db2',.74);
 for(let r=seed(near?683:673),i=0;i<142;i++){
  const j=1+Math.floor(r()*14),n=(2*r()-1)*.94,k=rows[j],a=point(j,n),b=point(j,n+(i%6===0?.035:.012),.41+r()*1.14);
  st(p,[a,b],i%6===0?'#edcfa25e':'#5b51464f',.49);
  if(i%15===0)st(p,[a,[b[0]+.21*k.n[0],b[1]+.21*k.n[1]]],'#e0cfb350',.48);
 }
 p.restore();
}
function ribbon(p,start,elbow,end,near){
 const rows=[],mix=near?1:.87;
 for(let i=0;i<=32;i++){
  const t=i/32,u=1-t,vt=[u*(elbow[0]-start[0])+t*(end[0]-elbow[0]),u*(elbow[1]-start[1])+t*(end[1]-elbow[1])],m=Math.hypot(...vt);
  const x=u*u*start[0]+2*t*u*elbow[0]+t*t*end[0],y=u*u*start[1]+2*t*u*elbow[1]+t*t*end[1];
  const n=[-vt[1]/m,vt[0]/m],v=[vt[0]/m,vt[1]/m],r=mix*(17.5-11.8*t+3.3*Math.sin(t*3.65));
  const offset=k=>[x+n[0]*k,y+n[1]*k];rows.push({x,y,v,n,r,offset});
 }
 const profile=(a,b)=>'M'+rows.slice(a,b+1).map(k=>q(k.offset(-k.r))).join('L')+'L'+rows.slice(a,b+1).reverse().map(k=>q(k.offset(k.r))).join('L')+'Z';
 const skin=profile(12,32),cloth=profile(0,15),sk=rows[23];
 path(p,skin,ramp(p,...sk.offset(-sk.r),...sk.offset(sk.r),near?['#9c674e','#c59068','#b87e5b','#885944']:['#836450','#af805d','#a67956','#765647']),'#70503e',.67);
 rolledCloth(p,rows,cloth,near);
 const b=rows[15];
 st(p,[b.offset(-b.r),b.offset(b.r)],'#5c4a43a6',.70);
 // Keep the same forearm texture outside the cuff, with identical seeded draws.
 for(let i=0,r=seed(near?683:673);i<126;i++){
  const k=rows[1+Math.floor(r()*30)],pt=k.offset((2*r()-1)*k.r*.88),l=.34+r()*1.65;
  if(k!==b&&rows.indexOf(k)<16)continue;
  st(p,[pt,[pt[0]+k.v[0]*l,pt[1]+k.v[1]*l]],i%8?'#5d3c3143':'#f0cea771',.6);
 }
}
function grasp(p,P,pt,near){
 p.save();p.translate(...P(pt));if(!near)p.scale(.92,.92);
 path(p,'M-8 -4Q-5 -8 1 -8L7 -7Q11 -6 11 -2L10 3Q9 5 6 5L2 3Q-2 5 -4 3L-8 2Z',
  ramp(p,-5,-8,4,6,near?['#c58d66','#d39c71','#aa7252','#855944']:['#a47d5b','#bd916a','#ad7956','#7f5846']),'#795540',.57);
 gripCreases(p);
 p.restore();
}
function gripCreases(p){
 for(let j=0;j<3;j++){
  const x=2+j*2.44;st(p,[[x,-4.9],[x+1.05,-1.73],[x+.75,3.36]],'#714d3ded',.66);
 }
 st(p,[[-3,-6],[0,-7],[3,-6]],'#edbd89a4',.6);
}
function reachingHand(p,P,s){
 const a=P(s.wrist),b=P(s.index),m=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/m,(b[0]-a[0])/m],open=s.release;
 const v=(p,k)=>[p[0]+n[0]*k,p[1]+n[1]*k];
 const spread=[v(a,-4.5),v(lerp(a,b,.35),-5.1),v(lerp(a,b,.70),-1.8),v(b,-1.34),v(b,1.32),v(lerp(a,b,.53),3.12),v(a,5.0)];
 const highlights=()=>{
  soft(p,[v(lerp(a,b,.62),-.81),v(lerp(a,b,.91),-.79)],'#e4b392',1.15*.94);
  soft(p,[v(lerp(a,b,.32),2.2),v(lerp(a,b,.61),1.9)],'#80573c',.59);
 };
 p.save();p.globalAlpha*=open;
 soft(p,[v(a,1.8),v(lerp(a,b,.44),3),v(lerp(a,b,.69),3.8)],'#996748',5.9);
 p.restore();
 if(open===1){
  poly(p,spread,ramp(p,...v(a,-4.2),...v(a,5.4),['#d79b73','#bb855e','#976344']));
  highlights();return;
 }
 // Open one continuous skin outline during the authored release. The
 // wrist remains on the handle until the existing reach starts.
 const closed=[[-8,-4],[1,-8],[7,-7],[11,-2],[10,3],[6,5],[2,3],[-4,3],[-8,2]];
 const extended=[...spread.slice(0,6),lerp(spread[5],spread[6],.55),spread[6],lerp(spread[6],spread[0],.5)];
 const world=([x,y])=>[a[0]+x,a[1]+y];
 const knot=closed.map((point,i)=>q(lerp(world(point),extended[i],open)));
 const bend=(i,xy)=>'Q'+q(lerp(world(xy),lerp(extended[i-1],extended[i],.5),open))+' '+knot[i];
 const outline='M'+knot[0]+bend(1,[-5,-8])+'L'+knot[2]+bend(3,[11,-6])+
  'L'+knot[4]+bend(5,[9,5])+'L'+knot[6]+bend(7,[-2,5])+'L'+knot[8]+'Z';
 const tones=[[197,141,102],[211,156,113],[170,114,82],[133,89,68]],tip=[215,155,115],mid=[187,133,94],base=[151,99,68];
 const tips=[tip,lerp(tip,mid,2/3),lerp(mid,base,1/3),base];
 const from=lerp(world([-5,-8]),v(a,-4.2),open),to=lerp(world([4,6]),v(a,5.4),open);
 const colors=tones.map((c,i)=>'rgb('+lerp(c,tips[i],open).join(' ')+')');
 path(p,outline,ramp(p,...from,...to,colors),'rgb(121 85 64 / '+(1-open)+')',.57);
 p.save();p.globalAlpha*=1-open;p.translate(...a);gripCreases(p);p.restore();
 p.save();p.globalAlpha*=open;highlights();p.restore();
}
function neck(p,[x,y],[u,v]){
 const d='M'+q([x-19,y+23])+'L'+q([x+18,y+25])+' '+q([u+12,v+2])+' '+q([u-12,v+9])+'Z';
 path(p,d,ramp(p,x-18,y+22,u+14,v+8,['#7c5343','#b27d56','#bd8964','#95654d']),'#645044',.8);
}
export function drawHead(canvas,angle=0,{seconds=0,clay=false}={}){
 const s=sample(seconds),p=canvas.getContext('2d'),scale=Math.min(canvas.width,canvas.height)/118;
 if(!Number.isFinite(angle)||Math.abs(angle)>75)throw RangeError('Head review angle outside ±75°');
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate(canvas.width*.49,canvas.height*.5);p.scale(scale,scale);sculpt(p,0,0,{...faceState(s,angle),clay});p.restore();return s;
}
export function drawAbner(canvas,seconds,{yaw=0}={}){
 camera(yaw);
 const s=sample(seconds),P=a=>project(a,yaw),p=canvas.getContext('2d'),sc=Math.min(canvas.width/W,canvas.height/H);
 const chest=P([184+11*s.bend,140+3*s.bend,-8]),head=P([184+23*s.bend,78+7*s.bend,-9]);
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate((canvas.width-W*sc)/2,(canvas.height-H*sc)/2);p.scale(sc,sc);
 workshop(p,yaw);neck(p,head,chest);torso(p,chest);sculpt(p,...head,faceState(s,yaw*.86));
 slattedBench(p,P);timber(p,P);
 const rearW=P([s.rear[0]-5,s.rear[1]-.5,s.rear[2]]);
 const xf=143+9*s.bend;
 ribbon(p,P([xf,150+2*s.bend,-17]),P([136+33*s.bend,204,-9]),rearW,false);
 plane(p,P,s);
 for(const curl of shaving(s.t)){
  const a=P([curl.x,curl.y,curl.z]);
  const dx=(curl.id%3-1)*.91+.51*curl.age, h=.85+(curl.id%4)*.41;
  const d='M'+q(a)+'q'+q([-.7+dx,-h*1.65])+' '+q([2.7+dx,-h*2])+
   'q'+q([h,-.35])+' '+q([h*.84,1.2])+'q .05 1.02 -1.26 1.13';
  path(p,d,null,curl.age<.20?'#d1b17d':'#b8875b',.64);
 }
 grasp(p,P,s.rear,false);
 const nearStart=P([237+9*s.bend,151+4*s.bend,19]);
 const nearEnd=P([s.wrist[0]-5,s.wrist[1]-.7,s.wrist[2]+.7]);
 ribbon(p,nearStart,P([234+39*s.bend,199+5*s.gaze,27]),nearEnd,true);
 if(s.release>0)reachingHand(p,P,s);else grasp(p,P,s.wrist,true);
 p.restore();return s;
}
