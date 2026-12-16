import {sculpt} from '#mabel-sculpt';
import {rect,path,poly,stroke,oval,ramp,seed} from '../amos/film/paint.js';
import {ease} from '../amos/film/timeline.js';
import {poseAt,project,cameraSpace,anchor,sheetZ,meshStep,hole,mix,offset,needleAxis,needleLength,netNode,topSuspension} from './pose.mjs';
export {action,duration,poseAt,project,createMendCue} from './pose.mjs';
export {createHempSound} from './hemp-foley.mjs';
const key=[-.64,-.46,.614],W=480,H=304;
const q=v=>v.map(a=>a.toFixed(3)).join(' ');
const trace=(p,a,c,w=.8)=>stroke(p,a,c,w);
const n=(min,v,max)=>Math.min(max,Math.max(min,v));
function textures(p,shape,b,init,count,colors){
 p.save();p.clip(new Path2D(shape));const r=seed(init);
 for(let i=0;i<count;i++){
  const u=b[0]+b[2]*r(),v=b[1]+b[3]*r(),l=.32+r()*2.25;
  trace(p,[[u,v],[u+l,v+(r()-.62)*l]],colors[i%8===0?0:i%3===0?1:2],i%7===0?.69:.47);
 }
 p.restore();
}
function room(p,P){
 rect(p,0,0,W,H,ramp(p,5,27,458,258,['#414e54','#495655','#494c48','#423b36']));
 const r=seed(9250);
 for(let x=-10;x<536;){
  const w=18+28*r(),a=P([x,0,-78]),b=P([x+w,0,-78]),c=P([x+w-3,243,-78]),d=P([x+.4,243,-78]);
  poly(p,[a,b,c,d],ramp(p,...a,...c,['#424d4d',r()>.55?'#505851':'#484d47','#48433a']));
  trace(p,[a,d],'#2e3a3c',.78);
  for(let i=0;i<19;i++){const u=x+r()*w*.96,v=r()*243;trace(p,[P([u,v,-78]),P([u+1.2,v+3+r()*19,-78])],i%4?'#37373377':'#9a8b6661',.47+r()*.23);}
  x+=w;
 }
 const frame=[[37,25,-76],[153,25,-76],[153,121,-76],[37,121,-76]].map(P);
 const shape='M'+q(frame[0])+'L'+frame.slice(1).map(q).join(' ')+'Z';
 path(p,shape,ramp(p,...frame[0],...frame[2],['#81918a','#798a83','#657e7f','#526968']),'#3b413a',5);
 p.save();p.clip(new Path2D(shape));
 const ledge=[[36,102],[70,93],[93,98],[113,93],[139,100],[160,91],[163,124],[26,125]].map(([x,y])=>P([x,y,-75.6]));
 poly(p,ledge,'#65736d');
 for(let i=0;i<67;i++){const x=38+116*r(),y=21+103*r();trace(p,[P([x,y,-75]),P([x-1.1,y+3+9*r(),-75])],'#c6cbb161',.55);}
 p.restore();
 trace(p,[P([94,24,-75]),P([94,121,-75])],'#4b4d43',3.2);
 trace(p,[P([35,72,-75]),P([155,73,-75])],'#4b4d43',2.9);
 trace(p,[P([31,125,-75]),P([161,125,-75])],'#80776a',3.1);
 for(const [x,y] of [[66,172],[92,156],[390,94],[407,79]]){
  const [u,v]=P([x,y,-77.7]);oval(p,u,v,2.05,2.08,'#644e3a');trace(p,[[u+.1,v-1],[u+.7,v]],'#ab8c61',.62);
 }
 const backgroundSeat=[[108,219,-45],[222,221,-45],[227,246,-31],[107,246,-28]].map(P);
 poly(p,backgroundSeat,'#554b40');trace(p,backgroundSeat.slice(2),'#77644f',2);
 trace(p,[P([111,233,-31]),P([107,291,-31])],'#5c5042',6);
 trace(p,[P([212,233,-31]),P([220,289,-31])],'#51473e',6);
}
function clothes(p,P,s){
 const [x,y]=P([177+8.1*s.lean,160+6.0*s.lean,-14]);
 p.save();p.translate(x,y);
 const lap='M-62 95Q-42 87 -22 93L40 94Q61 97 67 112L61 122Q65 143 60 164L-65 163 -72 145Q-71 129 -62 95Z';
 path(p,lap,ramp(p,-60,102,67,162,['#5a4a44','#6d5145','#5b463f','#48413f']),'#403c3c',.94);
 textures(p,lap,[-72,96,144,73],511,310,['#ad8e6a7a','#8d6b5366','#3d343778']);
 for(const d of ['M-68 134Q-54 123 -23 126L8 135','M63 126Q46 132 36 144 30 154','M-56 151Q-36 141 -21 143']){
  path(p,d,null,'#9880687d',.85);
 }
 const top='M-62 13Q-44 -4 -24 -6L-14 -17 12 -16Q43 -8 63 8L72 39 64 70Q59 87 58 105L53 122 -57 123 -74 111 -78 85Q-80 51 -62 13Z';
 path(p,top,ramp(p,-67,10,71,105,['#42484a','#51575a','#495051','#35404a','#394145']),'#2e373c',1.05);
 textures(p,top,[-80,-18,155,140],697,645,['#ac997263','#665b4f9e','#222e3672']);
 const vest='M-41 0Q-31 -1 -25 10L-16 25Q-23 52 -11 69L20 63 28 18 40 3 47 10 48 31Q46 54 53 77L52 107 46 121 -45 120 -58 113 -57 75Q-51 69 -50 34Z';
 path(p,vest,ramp(p,-56,14,54,102,['#6b4e43','#856252','#714f45','#60463e','#655045']),'#493731',.86);
 textures(p,vest,[-58,-1,115,123],982,566,['#b78b6083','#996b4e5e','#5035318c']);
 for(const d of ['M-40 2Q-47 28 -45 48L-51 70','M40 11Q40 35 43 49L47 68','M-43 109L-32 111 -29 113 18 112 43 115','M-16 72Q-17 86 -8 98']){
  path(p,d,null,'#ac826096',.73);
 }
 const scarf='M-21 -10Q-18 -15 -8 -16L8 -16Q20 -14 27 -4L27 5 11 15 6 21 -5 13 -16 13 -29 2Z';
 path(p,scarf,ramp(p,-23,-12,27,17,['#756350','#897259','#70594a','#675248']),'#514139',.72);
 for(let i=0;i<10;i++)trace(p,[[-21+4*i,-4+Math.sin(i*.24)*3],[-13+3.4*i,10+Math.sin(.42*i)*1.8]],i%2?'#ac8b62a3':'#50443aa1',.57);
 for(const i of [-1,1]){oval(p,8+i*2,66+i*13,2.25,2.45,'#9b7552');trace(p,[[6+i*2,67+i*13],[8.9+i*2,65+i*13]],'#c09b71',.67);}
 p.restore();
 const a=P(offset(s.head,[-13,30,-.7])),b=P(offset(s.head,[13,34,1.3])),neck=P([186+8*s.lean,152+5*s.lean,-5]);
 path(p,'M'+q(a)+'Q'+q([neck[0]-13,neck[1]-5])+' '+q([neck[0]-7,neck[1]+3.7])+'Q'+q([neck[0]+5,neck[1]+5.2])+' '+q([neck[0]+13,neck[1]-2])+'L'+q(b)+'Z',
  ramp(p,...a,...neck,['#a77a61','#b18569','#8f6857']),'#614940',.58);
}
function sleeve(p,S,E,V,far){
 const pts=[];
 for(let i=0;i<=30;i++){
  const v=i/30,u=1-v;
  const a=[u*u*S[0]+2*u*v*E[0]+v*v*V[0],u*u*S[1]+2*u*v*E[1]+v*v*V[1]];
  const d=[u*(E[0]-S[0])+v*(V[0]-E[0]),u*(E[1]-S[1])+v*(V[1]-E[1])],m=Math.hypot(...d)||1;
  const r=13.6-8.8*v+2.25*Math.sin(Math.PI*v);
  pts.push({a,side:k=>[a[0]-d[1]*r*k/m,a[1]+d[0]*r*k/m]});
 }
 const strip=(i,j,a=1)=>{
  const set=pts.slice(i,j+1);
  return 'M'+set.map(s=>q(s.side(-a))).join('L')+'L'+set.slice().reverse().map(s=>q(s.side(a))).join('L')+'Z';
 };
 const main=strip(0,27),first=pts[6],last=pts[21],limit=[Math.min(S[0],E[0],V[0])-17,Math.min(S[1],E[1],V[1])-15,Math.max(S[0],E[0],V[0])-Math.min(S[0],E[0],V[0])+36,Math.max(S[1],E[1],V[1])-Math.min(S[1],E[1],V[1])+33];
 path(p,strip(24,30),ramp(p,...last.side(-1),...last.side(1),['#aa7a5d','#bd916e','#996c58']),'#7d5749',.53);
 path(p,main,ramp(p,...first.side(-1),...last.side(1),far?
  ['#4b5051','#555b5c','#464c50','#3c4448']:['#5d6260','#666a64','#575d58','#424b50','#3a444b']),'#343a3f',.71);
 textures(p,main,limit,far?1217:2191,396,['#b3a17c79','#86806b55','#36404d69']);
 for(const [i,z] of [[7,.72],[12,-.91],[17,.88],[21,-.72]]){
  const k=pts[i],l=pts[i+2];
  path(p,'M'+q(k.side(z))+'Q'+q(l.side(z*.41))+' '+q(l.side(-z*.72)),null,'#374145a8',.88);
  trace(p,[k.side(z*.85),l.side(z*.32)],'#b2a78a8e',.61);
 }
 const hem=strip(24,27,1.04),a=pts[24],b=pts[27];
 path(p,hem,ramp(p,...a.side(-1),...b.side(1),['#838375','#a0957d','#777874']),'#4d5555',.58);
 trace(p,[b.side(-.86),b.side(.88)],'#bcaf8e',.66);
}
function pinch(p,wrist,G,grip,far){
 const vx=G[0]-wrist[0],vy=G[1]-wrist[1],length=Math.hypot(vx,vy)||1,nx=vx/length,ny=vy/length;
 const hand=(x,y)=>[G[0]+nx*x-ny*y,G[1]+ny*x+nx*y];
 const C=(x,y)=>q(hand(x,y));
 const extend=(1-grip)*1.82,curl=grip*2.7;
 const web='M'+C(-13.1,-4.1)+'C'+C(-10,-5.6)+' '+C(-8.2,-7.33)+' '+C(-4.16,-7.10)+
 'Q'+C(.91+extend,-7.6)+' '+C(4.20+extend,-5.1+curl*.29)+
 'Q'+C(5.42+extend,-2.5+curl*.39)+' '+C(2.2+extend*.4,-1.1-curl*.16)+
 'Q'+C(.6,-1.55)+' '+C(-.90,-2.49+curl*.22)+'L'+C(-4.6,-2.07)+
 'Q'+C(-6.2,-.84)+' '+C(-4.1,.57)+'Q'+C(-1.85,1.6)+' '+C(.39+extend,.68)+
 'Q'+C(3.07+extend,.29)+' '+C(3.11+extend,2.45)+'Q'+C(3.65+extend,4.66)+' '+C(-1.46,5.35)+
 'Q'+C(-4.2,6.1)+' '+C(-8,4.46)+'L'+C(-13.8,4.1)+'Z';
 path(p,web,ramp(p,...hand(-5,-6),...hand(1,5),far?
  ['#a57b62','#b58a6e','#ab7b64','#866050']:['#b98565','#ca9b78','#b28365','#8c6351']),'#654e44',.53);
 const fan='M'+C(-11,2.4)+'Q'+C(-6.6,-.75)+' '+C(-3.77,1.09)+'Q'+C(-2,2.9)+' '+C(-4.57,4.49)+'Q'+C(-8.7,4.87)+' '+C(-11,2.4)+'Z';
 path(p,fan,ramp(p,...hand(-8,.8),...hand(-6,4),['#d2a883bb','#a67760a2']));
 const pad='M'+C(1+extend,-5.89+curl*.17)+'Q'+C(3.51+extend,-6.2+curl*.27)+' '+C(4.12+extend,-4.39+curl*.37)+
 'Q'+C(4.73+extend,-3.32+curl*.37)+' '+C(3.02+extend,-3.41+curl*.34)+'Q'+C(1.45+extend,-3.95)+' '+C(1+extend,-5.89+curl*.17)+'Z';
 path(p,pad,far?'#c19e83':'#cfab8d','#97715b',.37);
 trace(p,[hand(-10.6,-1.79),hand(-7.4,-2.63),hand(-4.06,-2.07)],'#dfb48f87',.61);
 trace(p,[hand(-8.1,1.18),hand(-6.1,1.0),hand(-3.5,2.36)],'#8c65589e',.62);
 const shade=far?'#996d5eaa':'#946a5ab4';
 trace(p,[hand(-6.8,3.91),hand(-4.1,3.35),hand(-3.9,2.68)],shade,.61);
 trace(p,[hand(-5.05,4.41),hand(-2.68,3.73),hand(-2.49,2.69)],shade,.55);
 trace(p,[hand(-4.45,3.42),hand(-2.3,3.95),hand(-.72,3.49)],'#dda7899e',.53);
 const tx=.44+extend*.74;
 trace(p,[hand(tx,.82),hand(tx+1.05,1.53),hand(tx+1.36,2.71)],grip>.45?'#d1a688':'#b68f72',.57);
}
function net(p,P,s){
 const rope=p=>P([p[0],p[1],sheetZ-1.7]);
 const top=[rope([251,111]),rope([385,111]),rope([407,119])],frameTop=top;
 trace(p,frameTop,'#332d29',7.8);trace(p,frameTop,'#755c46',6.3);
 trace(p,frameTop.map(([x,y])=>[x,y-1.6]),'#9c805d',1.08);
 const frame=(x,y)=>P([x,y,sheetZ-1.6]);
 trace(p,[frame(397,121),frame(401,282),frame(413,290)],'#4c3b31',5.1);
 trace(p,[frame(397.2,124),frame(400.3,281)],'#9b7c57',1.19);
 for(let i=-3;i<=5;i++)for(let j=-3;j<=4;j++){
  if((i+j)%2===0)continue;
  const a=netNode(i,j,s.tension);
  if(a[0]<245||a[0]>400)continue;
  for(const k of [-1,1]){
   const b=netNode(i+k,j+1,s.tension);
   if(b[0]<241||b[0]>400||b[1]>285)continue;
   if(i===-1&&j===0&&k===1){
    // One real missing edge. The short ends still hang from old knots.
    for(const [u,v] of [[a,b],[b,a]])for(let strand=0;strand<3;strand++){
     const t=mix(u,v,.134+strand*.039);
     trace(p,[P(u),P(offset(t,[.48*strand,1.44+strand*.61,0]))],strand?'#8f795c':'#aa9471',.65);
    }
    continue;
   }
   const points=[P(a),P(offset(mix(a,b,.50),[0,.98,0])),P(b)];
   trace(p,points,'#514235',1.92);trace(p,points,((i+9)*(j+8)+k)%4?'#9b8662':'#ac9470',.78);
  }
  const q=P(a);
  oval(p,...q,1.57,1.43,'#7f6b52');trace(p,[[q[0]-.6,q[1]-.67],[q[0]+.77,q[1]-.05]],'#b6a17b',.66);
 }
 for(const j of [-3,-2,-1,0,1,2,3]){
  for(const i of [-3,4]){
   if((i+j)%2===0)continue;
   const a=netNode(i,j,s.tension),b=offset(a,[i<0?-6:16,-10,-.4]);
   if(b[0]<234||b[0]>403)continue;
   trace(p,[P(a),P(b)],'#78674f',1);
  }
 }
 for(const v of topSuspension){
  const a=P([v[0]-.2,hole[1]-3*meshStep[1],sheetZ]),b=P(v);trace(p,[a,b],'#7d694e',2);
  trace(p,[[b[0]-.1,b[1]-1.6],[b[0]+1,b[1]+1.3]],'#b5a17a',1.31);
 }
}
const axial=(s,d,x=0)=>offset(s.needle.tail,[needleAxis[0]*d+.90*x,needleAxis[1]*d+.26*x,needleAxis[2]*d+.407*x]);
function shuttle(p,P,s,side){
 // Same solid shuttle in both passes; split the strip on the actual net z.
 const radii=[[0,.7],[3,2.5],[10,3.9],[22,3.65],[29,2.43],[34,1.48],[37,.15]];
 const pole=(sheetZ-s.needle.tail[2])/needleAxis[2];
 const split=side==='rear'?[n(0,pole,needleLength),needleLength]:[0,n(0,pole,needleLength)];
 if(split[0]>=split[1])return;
 const rad=i=>{let j=radii.findIndex(x=>x[0]>=i);if(j===0)return radii[0][1];const [a,b]=radii[j-1],[c,d]=radii[j];return b+(d-b)*(i-a)/(c-a);};
 const stations=[split[0],...radii.map(([d])=>d).filter(d=>d>split[0]&&d<split[1]),split[1]];
 const verts=[...stations.map(i=>P(axial(s,i,-rad(i)))),...stations.slice().reverse().map(i=>P(axial(s,i,rad(i))))];
 poly(p,verts,'#b38954');trace(p,stations.map(i=>P(axial(s,i,-rad(i)))),'#dab77a',.85);
 trace(p,stations.map(i=>P(axial(s,i,rad(i)))),'#684b37',.81);
 const d=needleLength-15.05;
 // An engraved line can span the sheet before its centre crosses. Keep
 // each visible portion on the same side as the wood it sits on.
 function engrave(a,b,color,width){
  const aFront=a[2]>=sheetZ,bFront=b[2]>=sheetZ,front=side==='front';
  if(aFront===bFront){if(aFront!==front)return;}
  else{
   const touch=mix(a,b,(sheetZ-a[2])/(b[2]-a[2]));
   if(aFront===front)b=touch;else a=touch;
  }
  trace(p,[P(a),P(b)],color,width);
 }
 engrave(axial(s,d),axial(s,d+2.0,.70),'#4a3a2e',1.58);
 engrave(axial(s,d-1.07,-1),axial(s,d+1.5,-1),'#dec086',.72);
 if(split[1]>7&&split[0]<28)trace(p,[P(axial(s,Math.max(split[0],7),-.62)),P(axial(s,Math.min(split[1],28),1.13))],'#845e43',.58);
}
function line(p,P,s,side,cord){
 if(!cord)return;
 for(const r of s.path){
  if(r.side!==side)continue;
  const path=Array.from({length:34},(_,i)=>P(mix(mix(r.from,r.bend,i/33),mix(r.bend,r.to,i/33),i/33)));
  trace(p,path,side==='rear'?'#514537':'#574333',1.89);
  trace(p,path,side==='rear'?'#ab9166':'#d5b37d',side==='rear'?.77:.94);
 }
}
function face(s,yaw){
 const dir=cameraSpace(key,yaw),blink=.92*ease(s.t,.26,.32)*(1-ease(s.t,.35,.40))+
  .76*ease(s.t,3.67,3.75)*(1-ease(s.t,3.78,3.85));
 return {modelYaw:.26+.32*s.lean+yaw*Math.PI/180,pitch:.07+.14*s.lean,tilt:-.025+.048*s.lean,
  blink,gaze:-.82+1.43*s.lean,gazeY:.44+1.13*s.lean,face:{alert:.32,press:.92,lower:.91,slant:.16},
  snap:1,light:{power:.73},lampY:119,mabelKey:dir};
}
// An optional author cue supplies pose plus clipped sleeves and props. This
// painter retains ownership of the stock actor, shared scenery and layer order.
function paintAuthorCue(p,P,cue,s,yaw){
 for(const pass of ['rear','front']){
  for(const arm of s.arms){
   p.save();p.beginPath();
   p.moveTo(...arm.clip[pass][0]);for(const point of arm.clip[pass].slice(1))p.lineTo(...point);
   p.closePath();p.clip();
   sleeve(p,arm.shoulder,arm.elbow,arm.hand.wrist,arm.far);
   p.restore();
  }
  cue.paintProps(p,P,s,yaw,pass);
  if(pass==='rear')net(p,P,s.base);
 }
 for(const arm of s.arms)pinch(p,arm.hand.wrist,arm.hand.grip,arm.grip,arm.far);
}
export function drawMabel(canvas,seconds,{yaw=0,headOnly=false,cord=true,loadNet=true,authorCue}={}){
 if(!Number.isFinite(yaw)||Math.abs(yaw)>54)throw RangeError('Mabel review camera ±54°');
 const alternate=authorCue?.sample(seconds,yaw);
 const s=alternate?.base??poseAt(seconds,{loadNet}),p=canvas.getContext('2d'),P=t=>project(t,yaw);
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 if(headOnly){
  const sc=Math.min(canvas.width,canvas.height)/134;
  p.translate(canvas.width*.49,canvas.height*.49);p.scale(sc,sc);sculpt(p,0,0,face(s,yaw));p.restore();return alternate??s;
 }
 const sc=Math.min(canvas.width/W,canvas.height/H);
 p.translate((canvas.width-W*sc)/2,(canvas.height-H*sc)/2);p.scale(sc,sc);
 room(p,P);clothes(p,P,s);sculpt(p,...P(s.head),face(s,yaw));
 if(alternate){paintAuthorCue(p,P,authorCue,alternate,yaw);p.restore();return alternate;}
 sleeve(p,...[s.shoulders.rear,[257+10*s.lean,211,-18],s.rearW].map(P),true);
 shuttle(p,P,s,'rear');
 pinch(p,P(s.rearW),P(s.rear),s.rearGrip,true);
 line(p,P,s,'rear',cord);
 net(p,P,s);
 sleeve(p,...[s.shoulders.front,[211,233,33],s.frontW].map(P),false);
 shuttle(p,P,s,'front');line(p,P,s,'front',cord);pinch(p,P(s.frontW),P(s.front),s.frontGrip,false);
 p.restore();return s;
}
