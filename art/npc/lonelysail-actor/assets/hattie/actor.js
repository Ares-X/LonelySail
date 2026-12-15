import {sculpt} from '#hattie-sculpt';
import {rect,poly,path,oval,stroke,seed,ramp,halo} from '../amos/film/paint.js';
import {duration,action,frame,hand,key,counterY,project,atFrame,sample,RAD,armAt} from './pose.mjs';
import {ease} from '../amos/film/timeline.js';
export {duration,action,project,sample,hand,frame};
export {createClothSound} from './cloth-sound.mjs';
const W=480,H=304;
const st=(p,pts,c,w=.78)=>stroke(p,pts,c,w);
const q=a=>a.map(x=>x.toFixed(3)).join(' ');
const lu=(v,a,b)=>a+(b-a)*v;
function textural(p,d,seedN,count,bounds,l,dark){
 const r=seed(seedN),[x,y,w,h]=bounds;
 p.save();p.clip(new Path2D(d));
 for(let i=0;i<count;i++){
  const u=x+w*r(),v=y+h*r(),length=.4+r()*2.35;
  st(p,[[u,v],[u+(i%5===0?.3:length),v+(i%5===0?length:.75)]],i%4===0?l:dark,i%7===0?.83:.55);
 }
 p.restore();
}
function room(p,view,t,P){
 rect(p,0,0,W,H,ramp(p,42,15,426,230,['#26252c','#33282a','#493126','#574031']));
 const r=seed(373);
 for(let x=17;x<=430;){
  const w=17+23*r(),a=x+7*r(),angle=Math.sin(view*RAD);
  path(p,`M${x-2*angle} 0L${a+w*.84} 0 ${a+w*.9} 235 ${x+4} 245Z`,
   ramp(p,x,0,x+2,221,[r()<.45?'#36292b':'#3c2d2e','#4d3830','#3d302d']),'#241e21',.92);
  for(let i=0;i<17;i++){
   const xx=x+w*.87*r(),y=240*r();
   st(p,[[xx,y],[xx+.45,y+6+r()*28]],i%4?'#251f2454':'#855a4261',.45+r()*.4);
  }
  x+=w+1.4;
 }
 const win='M21 28L106 33 106 148 20 145Z';
 path(p,win,ramp(p,36,32,106,150,['#738283','#566b73','#394b54']),'#252427',5.7);
 p.save();p.clip(new Path2D(win));
 for(let i=0,r=seed(9902);i<88;i++){
  const x=23+r()*86,y=32+r()*113;st(p,[[x,y],[x-1.15,y+4+r()*10]],i%4?'#a4aea857':'#c1c3b34b',.61);
 }
 path(p,'M13 116Q71 97 113 108 114 150 18 149Z','#49555d');
 p.restore();
 st(p,[[62,29],[63,144]],'#493c37',3.2);
 st(p,[[20,88],[107,94]],'#3a3331',2.7);
 st(p,[[17,147],[104,151],[115,152]],'#6a5243',3.6);
 // Angled return wall; picture face really looks toward the diner and camera.
 const wall=[atFrame(-49,-104,-4),atFrame(69,-104,-4),atFrame(69,154,-4),atFrame(-49,154,-4)].map(P);
 poly(p,wall,ramp(p,...wall[0],...wall[2],['#6e5039','#71533d','#5b3d34','#49332e']));
 st(p,[wall[0],wall[3]],'#3f3029',1.6);
 for(let i=0;i<9;i++){
  const u=-44+13.8*i;
  st(p,[P(atFrame(u,-104,-3.95)),P(atFrame(u,154,-3.95))],i%3===0?'#7b6045a3':'#48312692',.80);
 }
 // Stove and warm fire belong to the workshop plate, not a lighting overlay.
 path(p,'M395 161L460 160 466 209 386 218Z',ramp(p,391,159,447,216,['#644b42','#5a4237','#342725']),'#332725',1.5);
 path(p,'M405 201L409 181Q425 162 446 179L451 202Z','#301d19','#a26d41',1.25);
 p.save();p.clip(new Path2D('M405 201L409 181Q425 162 446 179L451 202Z'));
 halo(p,432,196,24,'#d8813cab');
 for(let i=0;i<4;i++){
  const f=.5+.5*Math.sin(3.1*t+i*2.51),x=418+6.7*i;
  path(p,`M${x-5} 203Q${x-7} ${195-8*f} ${x} ${175+13*f}Q${x+1} 189 ${x+6} 196L${x+5} 204Z`,
   ramp(p,x,179,x,204,['#c88146','#eab05c','#ac5026']));
 }
 p.restore();
 path(p,'M389 209L467 205 467 219 386 223Z','#594337','#432b26',1);
}
function oldPhoto(p,P){
 const C=(u,v,z=2.2)=>P(atFrame(u,v,z));
 const panel=(a,b,z)=>[C(-a,-b,z),C(a,-b,z),C(a,b,z),C(-a,b,z)];
 poly(p,[C(-37,-29,-2),C(39,-29,-2),C(39,29,-2),C(-37,29,-2)],'#31251fd5');
 const wood=panel(frame.halfW+1,frame.halfH+1);
 poly(p,wood,ramp(p,...wood[0],...wood[2],['#5b3b31','#916942','#59412f','#3e3029']));
 const margin=panel(30,22);poly(p,margin,'#9b7755');
 const plate=panel(26,18,2.5);
 poly(p,plate,ramp(p,...plate[0],...plate[2],['#807d6d','#898776','#79756a','#5a594e']));
 // Deliberately unreadable study of maritime silhouettes behind old glass.
 // No synthesized/reference portrait, named crew, or reveal of the captain.
 for(const [u,v,h,shade] of [[-19,1,9,'#5b5951'],[-12.4,-1.5,10,'#6b6557'],[-3.3,1.1,10,'#5b5950'],
  [6.1,-1.0,11,'#665e4f'],[12.0,1.0,8,'#635f53'],[19,-.4,7.5,'#565750']]){
  poly(p,[C(u-3.7,16),C(u-3.15,v+2),C(u+2.3,v+2),C(u+4.1,16)],shade);
  const c=C(u,v-1.7);const a=C(u-2.38,v-1.7),b=C(u+2.38,v-1.7);
  oval(p,...c,Math.max(.66,Math.hypot(a[0]-b[0],a[1]-b[1])*.5),h*.257,shade);
 }
 poly(p,[C(-24,-14,3.15),C(23,-10,3.15),C(23,-4,3.15),C(-24,-9,3.15)],'#cabfa225');
 st(p,[plate[0],plate[1]],'#dbc29c96',.85);
 st(p,[wood[0],wood[1],wood[2]],'#a789646b',.6);
 st(p,[C(-30,-22),C(-28,-21),C(-27,-22)],'#d1a87c70',.76);
}
const coat='M-68 12Q-53 -6 -25 -10L-12 -20 15 -18Q44 -12 66 9L77 38Q78 59 70 84L72 124 -69 125 -77 83 Q-82 41 -68 12Z';
const apron='M-36 21L27 19 37 38 Q39 61 55 111L63 128 -57 129 -48 104 -41 39Z';
function costume(p,[x,y]){
 p.save();p.translate(x,y);
 path(p,coat,ramp(p,-73,9,76,116,['#50414a','#63464a','#684849','#79514b','#594042']),'#372b31',1.11);
 path(p,'M-59 16Q-43 3 -19 -8L-20 7 -34 44 -63 53Z','#76545770');
 path(p,'M40 -1Q59 6 70 22L75 37 60 52 46 26Z','#986b566e');
 textural(p,coat,802,597,[-75,-18,150,143],'#c4997275','#382e3a4f');
 const neckline='M-15 -19Q-3 -17 7 -16L17 -18 23 -8Q16 3 7 14L-6 16Q-18 7 -24 -4Z';
 path(p,neckline,ramp(p,-18,-14,22,13,['#99684e','#b58360','#bd8764','#945f4c']),'#664740',.57);
 path(p,'M-12 -20Q-24 -15 -33 -13Q-33 1 -18 15L-4 21 -6 15Q-17 8 -22 -5Z',
  ramp(p,-30,-11,-3,21,['#7b5e61','#5b464f','#664b50']),'#4d3945',.74);
 path(p,'M16 -20Q32 -18 40 -1Q25 1 16 10L8 26 -4 24Q6 20 9 10L23 -7Z',
  ramp(p,17,-14,40,17,['#876363','#755656','#654853']),'#543e48',.78);
 st(p,[[-25,-6],[-16,7],[-9,14]],'#ad837e7f',.68);
 st(p,[[32,-7],[23,-2],[16,7]],'#bc8f76a8',.70);
 for(const [a,b] of [[-41,-33],[24,29]]){
  poly(p,[[a,-9],[a+5,-10],[b+7,36],[b,37]],ramp(p,a,-10,b+4,39,['#aca090','#d0ad88','#a48469']));
  st(p,[[a+1,-8],[b+1,34]],'#6b554947',.66);
 }
 path(p,apron,ramp(p,-41,30,57,123,['#aaa091','#b8a48a','#a79580','#8e7364','#846955']),'#604c43',1.05);
 textural(p,apron,173,629,[-55,19,121,112],'#eed6ac65','#6d524e71');
 for(const d of ['M-33 24Q-20 26 26 22L32 30','M-38 50Q-39 79 -48 111','M33 42Q36 78 46 98','M-25 48Q-17 64 -8 64','M-16 85Q4 78 23 77'])
  path(p,d,null,'#7861518c',.87);
 for(const a of [-33,29]){
  oval(p,a,24,2.18,2.13,'#8f694a');oval(p,a-.4,23.58,.94,.8,'#d0ab75');
 }
 p.restore();
}
function neck(p,[x,y],[u,v]){
 const d='M'+q([x-18,y+24])+'L'+q([x+17,y+23])+' '+q([u+16,v+11])+' '+q([u-16,v+8])+'Z';
 path(p,d,ramp(p,x-17,y+24,u+16,v+5,['#78503f','#a57453','#c39068','#a16d4d']),'#6b4b3d',.79);
}
function counter(p,P){
 const b=[[13,counterY,-19],[465,counterY,-19],[473,counterY,74],[1,counterY,74]].map(P);
 const f=[P([1,251,74]),P([473,251,74])];
 poly(p,b,ramp(p,...b[0],...b[2],['#6e5144','#8e6c51','#846048','#7b5643']));
 poly(p,[b[3],b[2],f[1],f[0]],ramp(p,...b[3],...f[1],['#62463b','#76543c','#594037']));
 st(p,[b[3],b[2]],'#9d795ac8',1.07);
 for(let i=0,r=seed(2229);i<137;i++){
  const x=15+r()*441,z=-17+r()*89;if(x+7>461)continue;
  st(p,[P([x,counterY,z]),P([x+1.1+r()*8.7,counterY,z+.17])],i%4?'#533a3074':'#c09f7c71',.56);
 }
 for(const z of [8,40,71])st(p,[P([8,counterY,z]),P([466,counterY,z])],'#47302a77',.98);
}
function arm(p,from,bend,to){
 const rows=[];
 for(let i=0;i<=30;i++){
  const t=i/30,u=1-t,x=u*u*from[0]+2*u*t*bend[0]+t*t*to[0],y=u*u*from[1]+2*u*t*bend[1]+t*t*to[1];
  const wx=u*(bend[0]-from[0])+t*(to[0]-bend[0]),wy=u*(bend[1]-from[1])+t*(to[1]-bend[1]),den=Math.hypot(wx,wy);
  const n=[-wy/den,wx/den],v=[wx/den,wy/den],r=14.1-8.0*t+2.5*Math.sin(t*Math.PI);
  rows.push({x,y,n,v,r,off:amount=>[x+n[0]*r*amount,y+n[1]*r*amount]});
 }
 const edge=(a,b)=>'M'+rows.slice(a,b+1).map(k=>q(k.off(-1))).join('L')+'L'+rows.slice(a,b+1).reverse().map(k=>q(k.off(1))).join('L')+'Z';
 const skin=edge(20,30),cloth=edge(0,23),k=rows[19],h=rows[27];
 path(p,skin,ramp(p,...h.off(-1),...h.off(1),['#9c694f','#ca9270','#be8b68','#996a52']),'#7a5445',.61);
 path(p,cloth,ramp(p,...k.off(-1),...k.off(1),['#885f57','#946257','#775459','#66464e','#55404a']),'#543a40',.76);
 textural(p,cloth,136,240,[Math.min(from[0],to[0],bend[0])-16,Math.min(from[1],bend[1],to[1])-15,110,124],'#dec4a365','#3c29374f');
 for(const [j,d,e] of [[9,-.83,.48],[13,.89,-.15],[18,-.77,.82]]){
  const k=rows[j],l=rows[j+2],mid=[l.x+l.v[0]*2,l.y+l.v[1]*2];
  path(p,'M'+q(k.off(d))+'Q'+q(mid)+' '+q(l.off(e)),null,'#392b3690',.72);
  st(p,[k.off(d*.75),[mid[0]+l.n[0]*1.4,mid[1]+l.n[1]*1.4]],'#bd9076a1',.53);
 }
 const a=rows[22],b=rows[24];
 poly(p,[a.off(-1.04),b.off(-1.02),b.off(1.02),a.off(1.04)],ramp(p,...a.off(-1),...a.off(1),['#c3ac94','#a79081','#826d68']));
 st(p,[a.off(-.95),a.off(.95)],'#d1b499',.66);
 st(p,[b.off(-1),b.off(1)],'#6e5553',.72);
}
function restingHand(p,P){
 const {palm,index,middle,ring}=hand;
 const near=([x,y,z],dx,dy,dz)=>[x+dx,y+dy,z+dz];
 const tip=(finger,dx,dy,dz)=>q(P(near(finger,dx,dy,dz)));
 const wrist=q(P([238.6,220.5,23.1])),dorsal=P([249.8,215.5,22.7]);
 // Treat each supported finger pad as an endpoint, not as a Bézier control
 // point. All contour offsets are local to that same projected hand.
 const shape=`M${wrist}Q${q(P([240.8,217.0,25.5]))} ${q(dorsal)}
 C${tip(palm,2.35,-5.25,.40)} ${tip(index,-5.6,-5.1,-1.3)} ${tip(index,-4.6,-3.6,-1)}
 Q${tip(index,-.8,-3.0,.3)} ${tip(index,1.15,-.95,.28)} Q${tip(index,1.84,-.35,.32)} ${q(P(index))}
 Q${tip(index,-2.15,-.12,.46)} ${tip(index,-4.55,-1.56,.72)}
 Q${tip(middle,4.0,-1.32,.28)} ${q(P(middle))}
 Q${tip(middle,-1.52,-.05,-.25)} ${tip(middle,-3.18,-1.0,-.7)}
 Q${tip(ring,2.55,-.86,.34)} ${q(P(ring))}
 Q${tip(ring,-1.8,-.18,-.48)} ${tip(ring,-2.2,-1.38,-.97)}
 Q${tip(ring,-3.07,-2.25,-2.07)} ${wrist}Z`;
 // Each little occlusion lies on the table under its own pad. Never join
 // them with a straight floating line as the table recedes in side views.
 for(const [finger,width] of [[index,2.2],[middle,2.55],[ring,2.18]]){
  const contact=P(near(finger,-.45,0,.6));
  oval(p,...contact,width,1.13,'#4e352983');
 }
 path(p,shape,ramp(p,...dorsal,...P(ring),['#cf9471','#bd896b','#9d6e54']),'#805640',.55);
 for(const [finger,dx] of [[index,-2.6],[middle,-2.8],[ring,-2.45]]){
  const start=P(near(finger,dx,-1.60,-1.12)),end=P(near(finger,-.47,-.60,-.37));
  st(p,[start,end],'#dcb088a3',.48);
 }
 for(const [finger,dx,dy] of [[index,-8,-3.35],[middle,-5.3,-2.95],[ring,-3.9,-2.55]]){
  const a=P(near(finger,dx,dy,-1.32)),b=P(near(finger,dx+1.65,dy-.53,-.82));
  st(p,[a,b],'#78523d86',.50);
 }
}
function eyeState(s,view,warm){
 const a=view*RAD,c=Math.cos(a),q=Math.sin(a);
 const dir=[key[0]*c+key[2]*q,key[1],key[2]*c-key[0]*q];
 return {modelYaw:s.headYaw+a,pitch:s.headPitch+.045,blink:s.blink,tilt:-.033+.047*s.shoulder,
   gaze:-1.56+s.eyeYaw*18.0+1.30*ease(s.t,.43,.65)*(1-ease(s.t,.71,1.03)),gazeY:.31,face:{alert:.21,press:.89,lower:.81,slant:.06},
   snap:1,light:{power:.61},lampY:112,hattieKey:dir,warm};
}
export function drawHattie(canvas,seconds,{yaw=0,warm=true,headOnly=false}={}){
 if(!Number.isFinite(yaw)||Math.abs(yaw)>62)throw RangeError('Hattie review camera ±62°');
 const s=sample(seconds),P=a=>project(a,yaw),p=canvas.getContext('2d');
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 if(headOnly){
  const sc=Math.min(canvas.width,canvas.height)/118;
  p.translate(canvas.width*.47,canvas.height*.50);p.scale(sc,sc);
  sculpt(p,0,0,eyeState(s,yaw,warm));p.restore();return s;
 }
 const sc=Math.min(canvas.width/W,canvas.height/H);
 p.translate((canvas.width-W*sc)/2,(canvas.height-H*sc)/2);p.scale(sc,sc);
 room(p,yaw,s.t,P);oldPhoto(p,P);
 const chest=P([179+5.8*s.shoulder,146+2.3*s.shoulder,-9]),head=P(s.head);
 neck(p,head,chest);costume(p,chest);sculpt(p,...head,eyeState(s,yaw,warm));
 counter(p,P);
 arm(p,...armAt(s.shoulder).map(P));
 restingHand(p,P);
 p.restore();return s;
}
