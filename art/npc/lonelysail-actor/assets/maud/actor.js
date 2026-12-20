import {sculpt} from '#maud-sculpt';
import {rect,poly,path,oval,stroke,seed,ramp} from '../amos/film/paint.js';
import {ease} from '../amos/film/timeline.js';
import {R,rest,deskY,cradleContacts,project,cameraVector,poseAt,offset,lens,scaleAngle,wiped,rightSleeve} from './pose.mjs';
export {duration,action,poseAt,project,rightSleeve} from './pose.mjs';
export {createWetRub} from './wet-rub.mjs';
const W=480,H=304;
const key=[-.60,-.41,.684];
const cl=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*cl(t));
const q=(x,y)=>[x.toFixed(3),y.toFixed(3)].join(' ');
const st=(p,a,c,w=.8)=>stroke(p,a,c,w);
const dots=(p,d,b,sd,n,lt,dk)=>{
 p.save();p.clip(new Path2D(d));const r=seed(sd);
 for(let i=0;i<n;i++){const x=b[0]+r()*b[2],y=b[1]+r()*b[3],l=.48+r()*1.72;
  st(p,[[x,y],[x+l,y+(.4-r())*l]],i%4?dk:lt,i%9===0?.73:.47);}
 p.restore();
};
function scene(p,P,yaw){
 rect(p,0,0,W,H,ramp(p,23,17,437,222,['#5e6056','#4b4a43','#3d3934','#383635']));
 const win=[[35,26,-67],[157,26,-67],[157,149,-67],[35,149,-67]].map(P);
 const border='M'+q(...win[0])+'L'+win.slice(1).map(v=>q(...v)).join(' ')+'Z';
 const r=seed(41);
 for(let x=15;x<=473;){
  const w=16+30*r(),a=P([x,0,-68]),b=P([x+4,215,-68]),c=P([x+w,213,-68]),d=P([x+w,0,-68]);
  poly(p,[a,b,c,d],ramp(p,...a,...c,['#5a5851','#4b4940',r()>.54?'#454241':'#4d463c']));
  st(p,[a,b],'#373933',1.08);
  for(let i=0;i<12;i++){const y=r()*208,xx=x+r()*w;
   st(p,[P([xx,y,-68]),P([xx+.35,y+2+15*r(),-68])],i%3?'#262c305e':'#aa927a63',.55);}
  x+=w;
 }
 path(p,border,ramp(p,...win[0],...win[2],['#918e74','#858b79','#6b7a75','#627472']),'#4b4840',5);
 p.save();p.clip(new Path2D(border));
 const swell=p1=>P([p1[0],p1[1],-67]);
 poly(p,[[34,126],[62,119],[106,124],[135,112],[162,117],[168,155],[24,155]].map(swell),'#687573');
 for(let i=0;i<69;i++){const x=35+r()*124,y=27+r()*121;st(p,[P([x,y,-67]),P([x-.65,y+3+r()*8,-67])],'#bcbdab63',.58);}
 p.restore();
 for(const X of [96])st(p,[P([X,25,-67]),P([X+2,149,-67])],'#4f5149',3.1);
 st(p,[P([34,95,-67]),P([158,94,-67])],'#55564c',3.4);
 st(p,[P([31,151,-66]),P([164,151,-66])],'#897a66',3.6);
 // Hooked loops on distant timber. These do not cast invented light.
 const [nx,ny]=P([398,55,-69]);
 for(let i=0;i<5;i++){
  p.save();p.translate(nx+(i-2)*3.1,ny+i*.9);
  path(p,'M0 0 C-36 14 -36 79 -4 86 C29 88 40 36 7 10 Q1 2 0 0Z',null,i%2?'#8a7b5b':'#6c654e',1.1);
  p.restore();
 }
 st(p,[P([394,49,-68]),P([400,54,-67]),P([399,61,-65])],'#99917c',1.65);
}
function clothShape(p,P,h,s){
 const A=P([164+8*s,144+5*s,-15]),[x,y]=A;
 p.save();p.translate(x,y);
 const cloak='M-51 8Q-29 -8 -18 -8L-9 -16 12 -15Q39 -11 62 11L67 32 64 72 71 109 -68 110 -62 62Q-67 30 -51 8Z';
 path(p,cloak,ramp(p,-63,7,67,102,['#52615a','#59675d','#4c5a52','#414b47','#48443d']),'#343c3b',1.0);
 dots(p,cloak,[-70,-15,140,122],381,438,'#a89e786c','#293e3959');
 const collar='M-16 -13L-35 -2 -26 27 -15 44 -4 46 3 42Q-15 21 -17 0Z';
 path(p,collar,ramp(p,-35,-3,-3,36,['#6c7061','#5a6658','#42504a']),'#414943',.79);
 path(p,'M15 -15Q33 -5 40 6L20 11 11 41 -1 47 5 23 11 5Z',
  ramp(p,14,-10,24,42,['#848578','#667365','#4d5e55']),'#46504a',.76);
 const knit='M-13 -10L10 -13 18 -4 12 24 -4 35 -14 24 -20 7Z';
 path(p,knit,ramp(p,-13,-8,14,30,['#9a8b70','#7e7465','#6e695c']),'#6a6356',.7);
 for(let i=0;i<12;i++)st(p,[[-13+2*i,3],[-11+1.8*i,20+Math.sin(i*.26)*8]],i%2?'#b2a07a90':'#57564e92',.63);
 for(const [x,y] of [[11,43],[14,61],[16,82]]){
  oval(p,x,y,2.15,2.25,'#776b53');st(p,[[x-.8,y+.55],[x+.9,y-.48]],'#ba9a65',.68);}
 p.restore();
 const n=P([h[0]+.9,h[1]+33,h[2]-.93]);const m=P([174+6*s,133+4*s,-9]);
 const neck='M'+q(n[0]-13,n[1]-7)+'Q'+q(n[0]-5,n[1]+5)+' '+q(n[0]+11,n[1]-4)+' L'+q(m[0]+12,m[1]+4)+'L'+q(m[0]-12,m[1]+8)+'Z';
 path(p,neck,ramp(p,n[0]-11,n[1],m[0]+12,m[1]+3,['#a57961','#b3886b','#865f58']),'#694e46',.59);
}
function table(p,P){
 const [a,b,c,d]=[[18,deskY,-26],[469,deskY,-26],[489,deskY,81],[-5,deskY,81]].map(P);
 poly(p,[a,b,c,d],ramp(p,...a,...c,['#6a5b49','#7a6951','#786045','#6a5643']));
 poly(p,[d,c,P([489,281,81]),P([-5,281,81])],ramp(p,...d,...P([482,281,81]),['#635442','#5e4d3e','#4b4135']));
 for(let i=0,r=seed(233);i<143;i++){
  const x=r()*458+14,z=r()*96-18;
  st(p,[P([x,deskY,z]),P([x+.8+7*r(),deskY,z+.24])],i%5?'#4c3b335d':'#bca38675',.55);
 }
 for(const z of [3,37,76])st(p,[P([0,deskY,z]),P([480,deskY,z])],'#4b3932a1',1.05);
 st(p,[d,c],'#b79a6e90',1.03);
}
function netRest(p,P,front){
 const [a,b,c,d]=[[245,deskY-1,7],[309,deskY-1,7],[312,deskY-1,51],[239,deskY-1,50]].map(P);
 if(!front){
  poly(p,[a,b,c,d],'#63594660');
  for(let i=0;i<=5;i++)for(const side of [-1,1]){
   const X=246+i*11,cross=side===-1?50:11,ends=[[X,deskY-2,cross],[X+8*side,deskY-3,29],[X+16*side,deskY-2,62-cross]].map(P);
   st(p,ends,'#4e4337',2.15);st(p,ends,i%2?'#7f7159':'#9e8867',1.14);
  }
 }
 const back=cradleContacts.slice(0),near=back.filter(v=>v[2]>28); const list=front?near:back.filter(v=>v[2]<=28);
 for(const [x,y,z] of list){
  const points=[[x-6,deskY-.78,z+2],[x-3,y+1.24,z+.8],[x,y,z],[x+3,y+1.22,z-.72],[x+6,deskY-.6,z-1.3]].map(P);
  const d='M'+q(...points[0])+'Q'+q(...points[1])+' '+q(...points[2])+'Q'+q(...points[3])+' '+q(...points[4]);
  path(p,d,null,'#423a33',4.3);path(p,d,null,'#89765a',3.2);
  for(let j=0;j<=4;j++){const [u,v]=points[j];st(p,[[u-.37,v-1.06],[u+.73,v+.61]],'#a28e6e',.63);}
 }
}
const distSeg=(x,y,a,b)=>{
 const d=[b[0]-a[0],b[1]-a[1]],u=cl(((x-a[0])*d[0]+(y-a[1])*d[1])/(d[0]*d[0]+d[1]*d[1]));
 return Math.hypot(x-a[0]-u*d[0],y-a[1]-u*d[1]);
};
// Five strokes of the existing object's engraving, written in the float's own
// front-chart coordinates. No fonts, portrait pixels or paint-layer animation.
const seedMark=[
 [[-.18,-.32],[.195,-.43]], [[-.23,-.13],[.258,-.13]], [[.016,-.38],[.012,.26]],
 [[.008,-.08],[-.29,.21]], [[.02,-.07],[.301,.207]]
];
let optic,bitmap;
function glass(p,s,P,yaw,grime){
 const S=52,rr=R*1.08;
 if(!optic){const c=document.createElement('canvas');c.width=c.height=S;optic=c.getContext('2d');bitmap=optic.createImageData(S,S);}
 const [cv,sv]=lens(yaw),cp=Math.cos(scaleAngle),sp=Math.sin(scaleAngle),ct=Math.cos(s.turn),sturn=Math.sin(s.turn),pixels=bitmap.data,K=cameraVector(key,yaw);
 for(let j=0;j<S;j++)for(let i=0;i<S;i++){
  const u=(i+.5-S/2)*2.16/S,v=(j+.5-S/2)*2.16/S,r2=u*u+v*v,n=(j*S+i)*4;
  if(r2>=1){pixels[n+3]=0;continue;}
  const w=Math.sqrt(1-r2),gy=v*cp-w*sp,a=v*sp+w*cp;
  const gx=u*cv-a*sv,gz=u*sv+a*cv;
  const x=gx*ct-gz*sturn,z=gz*ct+gx*sturn;
  const sk=cl(u*K[0]+v*K[1]+w*K[2]);
  const reflection=Math.exp(-(((u-K[0]*.54)/.23)**2+((v-K[1]*.58)/.08)**2));
  const rim=(1-w)**1.7;
  const trail=grime?(1-wiped(x,gy,s.u)):1;
  // Tabular salt haze inside the glass chart. The rag clears this chart only;
  // the reflection still tracks the same window in every camera.
  const patch=Math.exp(-((x+.03)**2/.58+(gy-.014)**2/.19));
  const salt=z>0?(.09+.48*patch)*trail*cl(.70+.16*Math.sin(11*x+3.9*gy)+.13*Math.cos(15*gy-2.4*x)):.11;
  const line=z>.35?1-ease(Math.min(...seedMark.map(([a,b])=>distSeg(x,gy,a,b))),.013,.043):0;
  const edge=1-ease(Math.abs(w-.41),.017,.125);
  const source=reflection*(.78+.22*(1-ease(Math.abs(u-K[0]*.54),.072,.101)));
  const thin=[[-.63,.21],[-.42,.57],[.49,.16],[.34,.52]].reduce((v,[a,b])=>
   Math.max(v,(1-ease(Math.abs(Math.hypot(x-a,gy-b)-.028),.001,.038))*(z>.17?1:0)),0);
  const base=mix([15,54,56],[43,110,98],.24+.42*sk+.20*rim);
  let rgb=mix(base,[145,178,151],cl(.06+.78*source+.19*edge*sk)*(1-salt));
  rgb=mix(rgb,[83,111,96],salt*.73);
  rgb=mix(rgb,[190,207,179],line*(1-salt*1.62)*.81);
  rgb=mix(rgb,[107,144,127],thin*.25);
  rgb.forEach((v,k)=>pixels[n+k]=v);
  pixels[n+3]=cl(.55+.34*rim+.14*source+line*.27+salt*.19+(1-sk)*.045)*255;
 }
 optic.putImageData(bitmap,0,0);
 const [x,y]=P(s.center);
 oval(p,x,y,R,R,'#17323767'); // back tint; the project uses no physical refractive pass here
 p.drawImage(optic.canvas,x-rr,y-rr,rr*2,rr*2);
}
const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function sleeve(p,A,B,C,side,settle){
 const at=t=>{
  const u=1-t,old=[u*u*A[0]+2*u*t*B[0]+t*t*C[0],u*u*A[1]+2*u*t*B[1]+t*t*C[1]];
  if(!settle?.weight)return old;
  const E=settle.joint,first=lerp(A,E,.87),last=lerp(E,C,.15);
  let f;
  if(t<=.44)f=lerp(A,first,t/.44);
  else if(t>=.59)f=lerp(last,C,(t-.59)/.41);
  else {
   const q=(t-.44)/.15,r=1-q;
   f=first.map((x,i)=>r*r*x+2*q*r*E[i]+q*q*last[i]);
  }
  return lerp(old,f,settle.weight);
 };
 const data=[];
 for(let i=0;i<=26;i++){
  const t=i/26,o=at(t),u=1-t;
  let v;
  if(!settle?.weight)v=[u*(B[0]-A[0])+t*(C[0]-B[0]),u*(B[1]-A[1])+t*(C[1]-B[1])];
  else {const a=at(Math.max(0,t-.004)),b=at(Math.min(1,t+.004));v=b.map((x,j)=>x-a[j]);}
  const l=Math.hypot(...v)||1,r=12-6.6*t+2.1*Math.sin(t*Math.PI);
  data.push({o,a:k=>[o[0]-v[1]/l*r*k,o[1]+v[0]/l*r*k]});
 }
 const a=data[22],b=data[24],start=data[1],end=data[26];
 const edge='M'+data.map(k=>q(...k.a(-1))).join('L')+'L'+data.slice().reverse().map(k=>q(...k.a(1))).join('L')+'Z';
 path(p,edge,ramp(p,...start.a(-1),...end.a(1),side==='far'?['#4b5950','#647367','#536151','#46514e']:['#536259','#6f7869','#616d5f','#515c54','#48534e']),'#3d4641',.84);
 const minX=Math.min(A[0],B[0],C[0])-13,minY=Math.min(A[1],B[1],C[1])-12;
 dots(p,edge,[minX,minY,Math.max(A[0],B[0],C[0])-minX+13,Math.max(A[1],B[1],C[1])-minY+13],side==='far'?944:139,362,'#b9b18b63','#354a3d76');
 for(const [i,j,rr] of [[7,11,.72],[12,15,-.86],[17,20,.91]]){
  const k=data[i],l=data[j];
  path(p,'M'+q(...k.a(rr))+'Q'+q(...l.a(rr*.47))+' '+q(...l.a(-rr*.72)),null,'#353f38a4',.89);
  st(p,[k.a(.82*rr),l.a(.43*rr)],'#b1ad8679',.60);
 }
 const hem='M'+q(...a.a(-1))+'Q'+q(...b.a(-.4))+' '+q(...end.a(-.93))+' L'+q(...end.a(.94))+
   'Q'+q(...b.a(.84))+' '+q(...a.a(.98))+'Z';
 path(p,hem,ramp(p,...b.a(-1),...b.a(1),['#7d877d','#8e978a','#6f7c70']),'#5c675c',.51);
 const lowX=Math.min(...[a.a(-1),a.a(1),end.a(-1),end.a(1)].map(o=>o[0]));
 const lowY=Math.min(...[a.a(-1),a.a(1),end.a(-1),end.a(1)].map(o=>o[1]));
 dots(p,hem,[lowX,lowY,22,22],2784,43,'#acaa8b80','#3e494282');
 st(p,[end.a(-.89),end.a(.88)],'#b5ae8f',.62);
}
function fingers(p,P,center,left){
 const [x,y]=P(center);
 p.save();p.translate(x,y);
 const d=left?'M-17 -6Q-8 -6 -5 -3Q-2 -4 1 -8Q5 -11 7 -8L6 -4 9 -4Q11 -2 9 .8L4 5Q.6 8 -5 7L-15 3Z':'M-6 4Q-7 -1 -3 -5Q-.3 -8 4 -7L7 -4 15 -2 18 3Q12 8 7 7L5 3Q2 6 -1 9Q-5 10 -3 7L.1 3Z';
 path(p,d,ramp(p,-8,-8,10,8,['#ae8064','#c69675','#b48469','#8a6455']),'#72564a',.68);
 for(const [u,v] of left?[[1,-5],[4,-2],[2,2]]:[[-2,3],[1,1.5],[4,-.5]]){
  st(p,[[u-1.2,v-.7],[u+.8,v+.16]],'#895e52b8',.69);
  st(p,[[u-1.3,v-1.35],[u+.52,v-.54]],'#cfaa8685',.55);
 }
 p.restore();
}
function rag(p,P,at,s){
 const [x,y]=P(at);
 const d='M'+q(x-8,y-9)+'Q'+q(x+.7,y-11)+' '+q(x+7,y-7)+'Q'+q(x+9,y-4)+' '+q(x+7.5,y-.3)+
 'Q'+q(x+4.3,y+6.5)+' '+q(x-1,y+6)+'L'+q(x-7.5,y+7)+'Q'+q(x-10.5,y+2)+' '+q(x-8,y-9)+'Z';
 path(p,d,ramp(p,x-7,y-9,x+6,y+6,['#c4b892','#a89d7d','#c5af88','#8b7b64']),'#6d6453',.63);
 dots(p,d,[x-9,y-10,18,18],3137,53,'#ddd0ab8c','#675a489a');
 st(p,[[x-6,y-7],[x-2,y-5],[x-.6,y+3],[x-4,y+5]],'#65584985',.69);
 st(p,[[x+1,y-6],[x+4.1,y-4.1],[x+2.3,y+2],[x+4,y+4]],'#d8c6a4a9',.66);
}
function cheeks(s,yaw){
 const [c,v]=lens(yaw);
 const dir=[key[0]*c+key[2]*v,key[1],key[2]*c-key[0]*v];
 const blink=ease(s.t,.22,.276)*(1-ease(s.t,.295,.365))+.85*ease(s.t,2.80,2.88)*(1-ease(s.t,2.91,2.99));
 return {modelYaw:.19+.34*s.lean+yaw*Math.PI/180,pitch:.06+.16*s.lean,tilt:.033+.027*s.lean,
  blink,gaze:-.38+1.30*s.lean,gazeY:.31+.87*s.lean,face:{alert:.29,press:.94,lower:.84,slant:.10},
  snap:1,light:{power:.55},lampY:108,maudKey:dir};
}
export function drawMaud(canvas,seconds,{yaw=0,headOnly=false,grime=true,foldElbow=true}={}){
 if(!Number.isFinite(yaw)||Math.abs(yaw)>55)throw RangeError('Maud review camera ±55°');
 const s=poseAt(seconds),P=v=>project(v,yaw),p=canvas.getContext('2d');
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 if(headOnly){
  const sc=Math.min(canvas.width,canvas.height)/125;p.translate(canvas.width*.49,canvas.height*.49);p.scale(sc,sc);
  sculpt(p,0,0,cheeks(s,yaw));p.restore();return s;
 }
 const sc=Math.min(canvas.width/W,canvas.height/H);
 p.translate((canvas.width-W*sc)/2,(canvas.height-H*sc)/2);p.scale(sc,sc);
 scene(p,P,yaw);clothShape(p,P,s.head,s.lean);sculpt(p,...P(s.head),cheeks(s,yaw));table(p,P);
 netRest(p,P,false);
 sleeve(p,...[[130+9*s.lean,158,-11],[160,225,12],offset(s.left,[-13,-2,-1])].map(P),'far');
 const near=rightSleeve(s),joint=foldElbow&&near.weight?{weight:near.weight,joint:P(near.joint)}:null;
 sleeve(p,...[near.shoulder,near.oldBend,near.wrist].map(P),'near',joint);
 // Fade the desk contact shadow with the float's distance above the cradle.
 const lifted=ease(rest[1]-s.center[1],0,R*.3);
 const shadow='rgb('+(61+lifted)+' '+(59+lifted)+' '+(44+4*lifted)+' / '+(139-58*lifted)/255+')';
 oval(p,...P([s.center[0]+.8,deskY-.24,s.center[2]]),R+1.5,3.7,shadow);
 glass(p,s,P,yaw,grime);
 netRest(p,P,true);
 fingers(p,P,s.left,true);
 rag(p,P,s.ragP,s);
 fingers(p,P,s.right,false);
 p.restore();return s;
}
