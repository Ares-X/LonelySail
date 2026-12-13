// Cape one-room material study; original code, no concept image input or gameplay state.
// Caller supplies the SAME canonical pose to both approaches. Coordinates in metres.
export const roomR1=Object.freeze({w:4.7,d:4.15,h:2.57,door:Object.freeze({x:0,z:0,half:.59,h:1.92,hinge:[-.59,0,.04]}),
  window:Object.freeze({x:-2.32,z0:.69,z1:2.10,y0:1.04,y1:2.12}),
  desk:Object.freeze({x0:-1.81,x1:-.54,z0:1.45,z1:2.36,y:.81,light:[-1.48,1.13,1.58]})});
export const roomR2=Object.freeze({w:2.64,d:2.24,h:2.24,wall:.12,floor:-.02,site:[-277826.58,1.78,55222.53],
  door:roomR1.door,window:Object.freeze({x:-1.20,outerX:-1.32,z0:.69,z1:1.55,y0:.76,y1:1.94,openWaterline:true}),
  desk:Object.freeze({x0:.48,x1:1.15,z0:1.29,z1:1.99,y:.76,light:[.61,1.06,1.62]}),tower:[-53.42,36.6496,44.47]});
const TAU=Math.PI*2, cut=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const sub=(a,b)=>a.map((x,i)=>x-b[i]), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>{const t=Math.hypot(...a);return a.map(x=>x/t);};
const rnd=(i,s=1)=>{let x=Math.imul(i+191,1597334677)^Math.imul(s+11,3812015801);x=Math.imul(x^(x>>>16),2246822519);return ((x^(x>>>13))>>>0)/4294967296;};
const rgb=(a,k=1,b=0)=>'rgb('+a.map((x,i)=>Math.round(cut(x*k+b*[1,.62,.32][i],0,255))).join(',')+')';
export function capeRoomView(w=960,h=540,eye=[1.73,1.57,3.58],at=[-.68,1.18,1.07],fov=58) {
 const f=unit(sub(at,eye)),r=unit(cross(f,[0,1,0])),u=cross(r,f),s=h*.5/Math.tan(fov*Math.PI/360);
 const lens=p=>{const q=sub(p,eye),z=dot(f,q);return [w*.5+s*dot(r,q)/z,h*.5-s*dot(u,q)/z,z];};
 const viewingRay=(x,y)=>f.map((t,i)=>t+(x-w*.5)/s*r[i]+(h*.5-y)/s*u[i]);
 return {w,h,eye,at,lens,fov,viewingRay};
}
function poly(ctx,pts,style) {
 ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)ctx.lineTo(pts[i][0],pts[i][1]);ctx.closePath();if(style){ctx.fillStyle=style;ctx.fill();}
}
function clip(ctx,pts,fn){ctx.save();poly(ctx,pts);ctx.clip();fn();ctx.restore();}
function st(ctx,a,b,style,width=1) {ctx.strokeStyle=style;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.stroke();}
const paper=[134,105,72], oak=[79,53,38], floor=[62,44,35], stone=[42,46,44], metal=[49,48,44], copper=[117,73,33], lint=[133,103,72], soot=[26,25,28];
const wallQuad=(z,l,b,r,t)=>[[l,b,z],[r,b,z],[r,t,z],[l,t,z]];
const sideQuad=(x,l,b,r,t)=>[[x,b,l],[x,b,r],[x,t,r],[x,t,l]];
const pp=(x,y,z)=>[x,y,z];
function painter(view,room){
 const {lens,eye}=view, direct=room.desk.light;
 function project(Q) {
  const out=[];
  for(let i=0;i<Q.length;i++){
   const a=Q[i],b=Q[(i+1)%Q.length],p=lens(a)[2],q=lens(b)[2];
   if(p>=.12)out.push(lens(a));
   if((p-.12)*(q-.12)<0){const k=(.12-p)/(q-p);out.push(lens(a.map((c,j)=>c+k*(b[j]-c))));}
  }
  return out.length>2?out:null;
 }
 function light(p){const d=sub(p,direct),d2=dot(d,d);return 48/(1+d2*1.21);}
 function face(ctx,Q,base,v=1) {
   const p=project(Q);if(!p)return;
   const c=Q[0].map((n,j)=>(n+Q[1][j]+Q[2][j]+Q[3][j])*.25);
   poly(ctx,p,rgb(base,v,light(c)));
 }
 function geom(ctx,q,base,v=1){const out=project(q);if(!out)return;poly(ctx,out,rgb(base,v,light(q[0])));}
 function box(ctx,x0,y0,z0,x1,y1,z1,col,detail=false){
  const v=(x,y,z)=>pp(x?x1:x0,y?y1:y0,z?z1:z0),faces=[
   [[v(0,0,0),v(0,1,0),v(1,1,0),v(1,0,0)],.80,[0,0,-1]],[[v(1,0,1),v(1,1,1),v(0,1,1),v(0,0,1)],.96,[0,0,1]],
   [[v(0,0,1),v(0,1,1),v(0,1,0),v(0,0,0)],.75,[-1,0,0]],[[v(1,0,0),v(1,1,0),v(1,1,1),v(1,0,1)],.89,[1,0,0]],
   [[v(0,1,0),v(0,1,1),v(1,1,1),v(1,1,0)],1.16,[0,1,0]]
  ];
  for(const [q,f,n] of faces){
   if(dot(sub(eye,q[0]),n)<=0)continue;face(ctx,q,col,f);
   if(detail&&q.every(p=>lens(p)[2]>.16)){
    const s=q.map(lens),m=s[0],a=s[1],b=s[3];const h=Math.hypot(a[0]-m[0],a[1]-m[1]);
    clip(ctx,s,()=>{for(let i=1;i<9;i++){const t=rnd(i,91),u=rnd(i,28)*.65,y=rnd(i,26)*.22+.10;
    const mid=(x,j)=>[m[0]+(a[0]-m[0])*x+(b[0]-m[0])*j,m[1]+(a[1]-m[1])*x+(b[1]-m[1])*j];
    st(ctx,mid(u,t),mid(u+y,t),i%4===0?'#c18744a6':'#3e2c266b',h>130?1.25:.7);}});
   }
  }
 }
 return {face,geom,box,light};
}
const bounds=(ps)=>[Math.min(...ps.map(p=>p[0])),Math.min(...ps.map(p=>p[1])),Math.max(...ps.map(p=>p[0])),Math.max(...ps.map(p=>p[1]))];
const patch=(c,w,h,x,y,s=2)=>c.fillRect(Math.floor(x/s)*s,Math.floor(y/s)*s,w,h);
function wallWood(ctx,view,room,draw){
 const {lens}=view,l=-room.w*.5,r=-l,h=room.h,win=room.window,g=.01;
 for(let i=0;i<24;i++){
  const x=l+room.w*i/24, right=x+room.w/24-g;
  const bottom=(x<room.door.half&&right>-room.door.half)?room.door.h:0;
  for(const [a,b,bot] of bottom&&x<-room.door.half?[[x,-room.door.half,0],[-room.door.half,right,bottom]]:bottom&&right>room.door.half?[[x,room.door.half,bottom],[room.door.half,right,0]]:[[x,right,bottom]]){
   draw.face(ctx,wallQuad(0,a,bot,b,h),oak,.68+.33*rnd(i,1));
   st(ctx,lens([a+.006,bot,0]),lens([a+.005,h,0]),'#83614357',1.6);
   for(let j=0;j<7;j++){
    const y=bot+.025+rnd(j+79*i,7)*(h-bot-.18),dx=(b-a)*rnd(j+79*i,8);
    st(ctx,lens([a+dx,y,.002]),lens([a+dx,y+.038+.14*rnd(j+79*i,4),.002]),j%5===0?'#ad78543f':'#271b196e',1);
   }
  }
 }
 for(let i=0;i<22;i++){
  const a=room.d*i/22,b=room.d*(i+1)/22-.009;
  const spans=[];
  if(a<win.z0)spans.push([a,Math.min(b,win.z0),0,h]);
  if(b>win.z1)spans.push([Math.max(a,win.z1),b,0,h]);
  if(b>win.z0&&a<win.z1){spans.push([Math.max(a,win.z0),Math.min(b,win.z1),0,win.y0]);spans.push([Math.max(a,win.z0),Math.min(b,win.z1),win.y1,h]);}
  for(const [s,e,y,t] of spans){
   draw.face(ctx,sideQuad(l,s,y,e,t),oak,.67+.34*rnd(i,223));
   if(e-s<.04)continue;
   for (let j=0;j<7;j++){
    const p=rnd(i*17+j,82), q=rnd(i*17+j,92);
    const z=s+(e-s)*p, top=y+(t-y)*q, length=(t-y)*(.06+.15*rnd(i*17+j,61));
    st(ctx,lens([l+.004,top,z]),lens([l+.004,Math.min(t,top+length),z]),j%4?'#33292280':'#a0775055',j%4?1:2);
   }
  }
 }
 // Footing and frame are not a fullscreen overlay.
 draw.box(ctx,l,-.01,0,r,.13,.08,stone,true);
 draw.box(ctx,l,.02,.08,l+.077,.154,room.d,stone,true);
 for(let i=0;i<4;i++){
  const y=.31+i*.153;
  st(ctx,lens([l+.006,y,.14]),lens([l+.006,y,room.d-.055]),'#352a23bc',2.9);
 }
 // Load-bearing horizontal frames delimit actual negative space in both openings.
 for(const x of [-room.door.half-.08,room.door.half])draw.box(ctx,x-.027,.0,.018,x+.083,room.door.h+.17,.245,[87,62,46],true);
 draw.box(ctx,-.70,room.door.h,.018,.70,room.door.h+.15,.26,[84,55,37],true);
 draw.box(ctx,-.67,.005,-.03,.67,.08,.25,[102,72,46],true);
}
function timberFloor(ctx,view,room,draw) {
 const {lens}=view,l=-room.w*.5;const col=[69,51,40];
 for(let i=21;i>=0;i--){
   const x=l+room.w*i/22,x1=l+room.w*(i+1)/22-.011;
   const q=[[x,0,0],[x1,0,0],[x1,0,room.d],[x,0,room.d]];draw.face(ctx,q,col,.66+.41*rnd(i,90));
   if(q.some(p=>lens(p)[2]<.16))continue;
   for(let j=0;j<14;j++){
    const xx=x+(x1-x)*(.1+.79*rnd(i*17+j,13)),z=room.d*rnd(i*17+j,7),z1=Math.min(room.d,z+.11+.37*rnd(i*17+j,12));
    const bright= j%5===0, a=lens([xx,.002,z]),b=lens([xx,.002,z1]);
    st(ctx,a,b,bright?'#b9864f48':'#2d251fca',j%5===0?2.1:1.35);
    if(j%3===0){const k=(z+z1)*.5;const p=lens([xx,.002,k]);ctx.fillStyle='#443428';patch(ctx,2,2,p[0],p[1]);}
   }
   for(const z of [.29,1.68+(i%3)*.29,3.40+(i%2)*.24]){
    st(ctx,lens([x,.002,z]),lens([x1,.002,z]),'#272522b0',1.9);
    const p=lens([x+.024,.003,z+.053]);ctx.fillStyle='#241e1a';patch(ctx,3,2,p[0],p[1]);
   }
 }
 for(const z of [.34,3.31]) {const c=lens([-.9,-.003,z]);if(c[2]<.1)continue;ctx.fillStyle='#11101928';ctx.fillRect(Math.max(0,c[0]-55),c[1]-5,110,7);}
}
function weatherSpace(ctx,view,room,kind,t,rain) {
 const {lens}=view,w=room.window,d=room.door;
 const window=kind==='window', q=window?sideQuad(w.x,w.z0,w.y0,w.z1,w.y1):wallQuad(-.014,-d.half,0,d.half,d.h);
 const p=q.map(lens),[x0,y0,x1,y1]=bounds(p),ww=x1-x0,hh=y1-y0;
 const yWater=y0+hh*.62;
 clip(ctx,p,()=>{
  const g=ctx.createLinearGradient(0,y0,0,y1);g.addColorStop(0,window?'#182b48':'#213149');g.addColorStop(.55,'#465670');g.addColorStop(.70,'#354765');g.addColorStop(1,'#182b38');ctx.fillStyle=g;ctx.fillRect(x0,y0,ww,hh);
  const steps=[];for(let j=0;j<16;j++)steps.push([x0+ww*j/15,yWater-hh*(.07+.145*rnd(j,87)+.073*Math.sin(j*.29))]);
  poly(ctx,[...steps,[x1,y1],[x0,y1]],'#202c40');
  const l=x0+ww*.43, top=y0+hh*.21,dw=ww*.035,h0=hh*.29;
  if(window){
  // Lighthouse is a dark architectural silhouette; window/lantern state never lights it here.
  poly(ctx,[[l-dw*.62,top+h0],[l-dw*.29,top],[l+dw*.31,top],[l+dw*.75,top+h0]],'#292d3e');
  ctx.fillStyle='#222637';ctx.fillRect(l-dw*.61,top-3,dw*1.30,5);
  poly(ctx,[[l-dw*.58,top-2],[l,top-dw*.66],[l+dw*.66,top-2]],'#222638');
  ctx.fillStyle='#3e4556';ctx.fillRect(l-dw*.58,top+.9,Math.max(1,dw*.22),h0*.83);
  } else {const c1=y0+hh*.777,c2=y0+hh*.94;poly(ctx,[[x0,c1],[x0+ww*.65,c1],[x1,c2],[x1,y1],[x0,y1]],'#34434a');
  for(let j=0;j<5;j++){const p=c1+(c2-c1)*j/4;st(ctx,[x0,p],[x0+ww*(.62+j*.08),p+2],'#212d39',2.3);st(ctx,[x0+ww*.11,p+3],[x0+ww*(.56+j*.08),p+2],'#697a852e',1.4);}}
  for(let i=0;i<44;i++){
   const x=x0+ww*rnd(i,39), y=yWater+(y1-yWater)*rnd(i,85);
   st(ctx,[x,y],[x+2+rnd(i,12)*ww*.09,y],i%5===0?'#8594a33f':'#1f2c4077',i%5===0?1.5:1.2);
  }
  const count=Math.round(cut(rain)*92);
  for(let i=0;i<count;i++){const x=x0+ww*((rnd(i,33)+t*.09)%1),y=y0+hh*((rnd(i,46)+t*(.5+.1*rnd(i,19)))%1),len=4+10*rnd(i,57);
   st(ctx,[x,y],[x+len*.24,y+len],i%11===0?'#a5b9cc7b':'#8394a23e',i%7===0?1.45:.7);}
 });
 return {q,p,towerLantern:false,yWater};
}

function windowRails(ctx,view,room,draw){
 const e=room.window,{lens}=view, x=e.x+.056;
 for(const z of [e.z0-.028,e.z1-.025])draw.box(ctx,x-.04,e.y0-.04,z,x+.144,e.y1+.072,z+.075,oak,true);
 for(const y of [e.y0-.037,e.y1-.018])draw.box(ctx,x-.031,y,e.z0-.10,x+.14,y+.068,e.z1+.088,[93,65,41],true);
 draw.box(ctx,x-.10,e.y0-.054,e.z0-.128,x+.27,e.y0+.008,e.z1+.13,[116,79,48],true);
 const z=(e.z0+e.z1)*.5, y=e.y0+(e.y1-e.y0)*.48;
 if(!e.openWaterline){
  draw.box(ctx,x+.014,e.y0+.03,z-.027,x+.084,e.y1-.03,z+.024,[93,66,45],true);
  draw.box(ctx,x+.006,y,e.z0+.033,x+.087,y+.037,e.z1-.026,[102,69,43],true);
 }
 const a=lens([x+.125,e.y0+.013,e.z0]),b=lens([x+.126,e.y0+.013,e.z1]);st(ctx,a,b,'#dba66f79',2);
 for(let slab=0;slab<2;slab++)for(let j=0;j<4;j++){
  const z=e.z0+(e.z1-e.z0)*(.06+.12*j+.49*slab);
  const y=e.y1-(e.y1-e.y0)*(.11+.13*rnd(j+slab*4,93));
  const a=lens([x+.01,y,z]),b=lens([x+.01,y-.03,z-.004]);
  st(ctx,a,b,j%2?'#9eb0c843':'#b4c8d864',j%2?1.0:1.7);
 }
 for(const j of [1,2,4,5]){
   const a=lens([x+.127,e.y0+.014,e.z0+j*(e.z1-e.z0)/7]);
   ctx.fillStyle='#c1ab775f';patch(ctx,5,2,a[0],a[1],2);
 }
}
function tableDecor(ctx,view,room,draw,ownsBowl,backfinish){
 const {lens}=view,o=room.desk;
 const U=s=>o.x0+(o.x1-o.x0)*s, Z=s=>o.z0+(o.z1-o.z0)*s;
 const X=(a,b,c,d,e,f,g=oak)=>draw.box(ctx,a,b,c,d,e,f,g,true);
 for(const x of [o.x0+.067,o.x1-.127])for(const z of [o.z0+.038,o.z1-.108])X(x,0,z,x+.093,o.y-.029,z+.074,[72,47,34]);
 X(o.x0+.030,o.y-.22,o.z0+.039,o.x1-.04,o.y-.067,o.z1-.036,[79,48,31]);
 for(let j=0;j<5;j++){
  const z=o.z0+(o.z1-o.z0)*j/5, b=o.z0+(o.z1-o.z0)*(j+1)/5-.005, x0=o.x0+.018*rnd(j,7),x1=o.x1-.018*rnd(j,9);
  X(x0,o.y-.062,z,x1,o.y,b,[70+j*2,51+j,40]);
 }
 if(backfinish)backfinish();
 const runner=[[U(.09),o.y+.01,Z(.11)],[U(.49),o.y+.01,Z(.12)],[U(.47),o.y+.012,Z(.50)],[U(.08),o.y+.012,Z(.46)]];
 draw.face(ctx,runner,[98,93,76],.85);const ss=runner.map(lens);
 if(ss.every(p=>p[2]>.18)){clip(ctx,ss,()=>{for(let j=0;j<9;j++)st(ctx,lens([U(.07),o.y+.015,Z(.12+j*.036)]),lens([U(.53),o.y+.015,Z(.13+j*.035)]),j%3?'#5f62504a':'#92866e85',j%3?1:2.2);});}
 const page=(x,z,w,d,dy=0)=>[[x,o.y+.009+dy,z],[x+w,o.y+.010+dy,z-.014],[x+w-.022,o.y+.013+dy,z+d],[x-.012,o.y+.010+dy,z+d+.018]];
 draw.face(ctx,page(U(.16),Z(.58),(o.x1-o.x0)*.58,(o.z1-o.z0)*.35),[94,70,48],.86);
 draw.face(ctx,page(U(.14),Z(.55),(o.x1-o.x0)*.32,(o.z1-o.z0)*.37,.009),paper,1.18);
 draw.face(ctx,page(U(.46),Z(.57),(o.x1-o.x0)*.29,(o.z1-o.z0)*.32,.009),[155,122,81],.95);
 for(let i=0;i<6;i++){
  const z=Z(.58+.041*i),t=lens([U(.45),o.y+.023,z]);
  st(ctx,lens([U(.202+.025*(i%2)),o.y+.021,z]),t,'#6248329d',1);
  st(ctx,lens([U(.53),o.y+.024,z+.013]),lens([U(.708-.023*(i%3)),o.y+.024,z+.012]),'#62483278',1);
 }
 const pencil0=lens([U(.18),o.y+.028,Z(.80)]),pencil1=lens([U(.38),o.y+.036,Z(.69)]);st(ctx,pencil0,pencil1,'#322c27',2.8);
 const bowl=lens([U(.69),o.y+.021,Z(.31)]), ratio=Math.max(1,1.8/bowl[2]),k=9.5*ratio;
 if(ownsBowl){
 ctx.fillStyle='#292523';ctx.beginPath();ctx.ellipse(bowl[0],bowl[1]+3,k*1.15,k*.43,-.04,0,TAU);ctx.fill();
 ctx.fillStyle='#816347';ctx.beginPath();ctx.ellipse(bowl[0],bowl[1],k,k*.42,-.04,0,TAU);ctx.fill();
 ctx.fillStyle='#413228';ctx.beginPath();ctx.ellipse(bowl[0],bowl[1]-1,k*.85,k*.34,-.04,0,TAU);ctx.fill();
 ctx.fillStyle='#a27d4d';ctx.beginPath();ctx.ellipse(bowl[0],bowl[1]+.35,k*.57,k*.25,-.04,0,TAU);ctx.fill();
 }
 return {bowl,book:lens([U(.43),o.y,Z(.69)]),lamp:lens(o.light)};
}
function wallShelf(ctx,view,room,draw){
 const l=room.window.x;
 draw.box(ctx,l+.06,1.51,2.21,l+.30,1.55,3.29,[91,62,39],true);
 for(const z of [2.27,3.14])draw.box(ctx,l+.073,1.28,z,l+.25,1.52,z+.055,[72,55,44],true);
 for(const [j,z] of [2.46,2.55,2.65,2.73].entries()){
  draw.box(ctx,l+.10,1.56,z,l+.25,1.68+j*.042,z+.063,[[100,71,47],[86,77,56],[86,69,51],[112,92,61]][j],true);
  const {lens}=view;
  st(ctx,lens([l+.251,1.586,z+.013]),lens([l+.251,1.586,z+.048]),'#b49a605f',1.6);
 }
 const x=l+.1,z=2.02,y=1.55, u=view.lens([x,y,z]);ctx.fillStyle='#4a3d31';ctx.fillRect(u[0]-8,u[1]-31,17,31);ctx.fillStyle='#8a714e';ctx.fillRect(u[0]-5,u[1]-38,12,8);
}
function lantern(ctx,view,room,t,still){
 const {lens}=view,L=room.desk.light,o=room.desk, x=L[0],z=L[2];
 const a=lens([x,o.y,z]),b=lens([x,o.y+.38,z]),c=lens([x,o.y+.182,z]);
 const h=a[1]-b[1],w=h*.38;
 const f=still?1:.82+.18*Math.sin(t*9.3)+.07*Math.sin(t*17.1);
 const glow=ctx.createRadialGradient(c[0],c[1],1,c[0],c[1],h*2.4);
 glow.addColorStop(0,'rgba(255,172,68,'+(.27*f)+')');glow.addColorStop(.42,'rgba(247,142,47,'+(.076*f)+')');glow.addColorStop(1,'#fa942600');
 ctx.fillStyle=glow;ctx.fillRect(c[0]-h*2.4,c[1]-h*2.4,h*4.8,h*4.8);
 poly(ctx,[[a[0]-w*.91,a[1]-3],[a[0]-w*.81,a[1]-h*.14],[a[0]+w*.82,a[1]-h*.14],[a[0]+w*.88,a[1]-3]],'#875832');
 st(ctx,[a[0]-w*.85,a[1]-h*.13],[a[0]+w*.76,a[1]-h*.13],'#c59453',2.2);
 const g=ctx.createLinearGradient(c[0]-w,c[1],c[0]+w,c[1]);
 g.addColorStop(0,'#6a432e');g.addColorStop(.23,'#be7838');g.addColorStop(.55,'#f9c16b');g.addColorStop(.79,'#d1934d');g.addColorStop(1,'#6d4a35');
 poly(ctx,[[a[0]-w*.60,a[1]-h*.20],[b[0]-w*.48,b[1]+h*.12],[b[0]+w*.55,b[1]+h*.12],[a[0]+w*.64,a[1]-h*.19]],g);
 poly(ctx,[[c[0]-w*.13,c[1]+h*.10],[c[0]-w*.063,c[1]+h*.16],[c[0]+w*.17,c[1]+h*.06],[c[0]+w*.011+f*1.7,c[1]-h*.17],[c[0]-w*.17,c[1]+h*.118]],'#fff2a6');
 st(ctx,[a[0]-w*.71,a[1]-h*.155],[b[0]-w*.55,b[1]+h*.07],'#403026',3);
 st(ctx,[a[0]+w*.71,a[1]-h*.155],[b[0]+w*.62,b[1]+h*.07],'#4c3424',2.5);
 st(ctx,[b[0]-w*.63,b[1]+h*.13],[b[0]+w*.69,b[1]+h*.13],'#705638',4.2);
 ctx.strokeStyle='#77573a';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(b[0],b[1],w*.45,h*.20,-.06,Math.PI,TAU);ctx.stroke();
}
function steam(ctx,origin,t,rain){
 const x=origin[0],y=origin[1];for(let i=0;i<7;i++){
  const k=(t*.53+rnd(i,9))%1,q=Math.sqrt(k),d=rnd(i,32)-.5;
  const b=[x+13*d+8*Math.sin(k*5+i),y-9-q*46],r=1.7+4.6*k;
  ctx.fillStyle='rgba(222,197,155,'+((1-k)*(.15+.14*rain))+')';ctx.fillRect(Math.round(b[0]),Math.round(b[1]),r*1.5,Math.max(1,r*.52));
 }
}
function timberDoor(ctx,view,room,openness) {
 const d=room.door,{lens}=view,a=-cut(openness)*1.60,h=d.h,w=d.half*2;
 const v=(u,y,depth=.008)=>[d.hinge[0]+u*Math.cos(a)-depth*Math.sin(a),y,d.hinge[2]-u*Math.sin(a)-depth*Math.cos(a)];
 const q=(u0,y0,u1,y1)=>[v(u0,y0),v(u1,y0),v(u1,y1),v(u0,y1)].map(lens);
 const whole=q(0,.072,w,h-.010);
 poly(ctx,whole,'#2b2224');
 const stroke=openness>.8?.65:1;
 for(let i=0;i<8;i++){
  const a=w*i/8,b=w*(i+1)/8-.007;poly(ctx,q(a,.086,b,h-.027),rgb([79,52,37],.80+.29*rnd(i,41),6));
  for(let j=0;j<11;j++){
   const u=a+.017+(b-a-.027)*rnd(i*13+j,8),y=.12+rnd(i*13+j,9)*(h-.50);
   st(ctx,lens(v(u,y)),lens(v(u,y+.09+rnd(i*13+j,71)*.24)),j%4?'#2c201ac4':'#a873445e',stroke);
  }
 }
 for(const y of [.28,1.56]){
  poly(ctx,q(.013,y,w-.025,y+.061),'#554239');
  st(ctx,lens(v(.025,y+.058)),lens(v(w-.021,y+.058)),'#ad81536e',1.8);
  poly(ctx,q(.001,y+.01,.18,y+.056),'#343238');
 }
 const knob=lens(v(w-.127,.94,-.027));ctx.fillStyle='#b0814b';patch(ctx,7,6,knob[0]-3,knob[1]-3);
 return {whole, v, knob};
}
function foreground(ctx,view,room,deskOrder=true) {
 const draw=painter(view,room), l=-room.w*.5;
 // A true near frame for the eye without putting solid curtains over feet.
 if(deskOrder){
   draw.box(ctx,l+.060,.009,2.91,l+.70,.43,3.28,[60,48,39],true);
   draw.box(ctx,l+.08,.425,2.885,l+.72,.478,3.29,[76,58,42],true);
   const {lens}=view;
   for(const z of [2.99,3.16]){
    const a=lens([l+.683,.124,z]),b=lens([l+.723,.444,z-.026]),d=lens([l+.722,.452,z+.016]),e=lens([l+.686,.126,z+.026]);
    poly(ctx,[a,b,d,e],'#3d3c3b');st(ctx,b,d,'#a3916f78',1.65);
   }
 }
 const grad=ctx.createLinearGradient(view.w*.78,0,view.w,0);
 grad.addColorStop(0,'#18111100');grad.addColorStop(1,'#16101a76');
 ctx.fillStyle=grad;ctx.fillRect(view.w*.78,0,view.w*.22,view.h);
}
function roofInterior(ctx,view,room,draw){
 const l=-room.w*.5, h=room.h, z=room.d;
 // Gapped roof boards supported by irregular dark transverse rafters; all remain behind the door plane.
 for(let i=0;i<17;i++){
  const x=l+room.w*i/17,b=l+room.w*(i+1)/17-.012;
  draw.face(ctx,[[x,h,0],[b,h,0],[b,h,z],[x,h,z]], [46,34,30],.73+.37*rnd(i,67));
 }
 for(const a of [.16,1.11,2.18,3.31]){
  const top=h-.022,last=a+.132, y=top-.14, r=-l;
  draw.face(ctx,[[l,y,a],[r,y,a],[r,y,last],[l,y,last]],[60,42,32],.84+rnd(a*103|0,7)*.36);
  draw.face(ctx,[[l,y,a],[r,y,a],[r,top,a],[l,top,a]],[51,35,30],.89);
  draw.face(ctx,[[l,y,last],[r,y,last],[r,top,last],[l,top,last]], [49,32,26],.84);
 }
 for(const z of [.09,1.83,2.62,3.51])
  draw.box(ctx,l-.015,2.40,z,l+.12,2.58,z+.103,[66,46,34],true);
}
function floorLight(ctx,view,room){
 const {lens}=view,q=[[-2.26,.006,.51],[-.19,.006,.51],[-.19,.006,2.93],[-2.26,.006,2.93]].map(lens);
 const [x,y]=lens([room.desk.light[0]-.06,.005,room.desk.light[2]-.18]);
 if(q.some(p=>p[2]<.15))return;
 clip(ctx,q,()=>{const g=ctx.createRadialGradient(x,y,4,x,y,142);g.addColorStop(0,'#d99a552f');g.addColorStop(.36,'#99704325');g.addColorStop(.82,'#ac6e3c0b');g.addColorStop(1,'#8b4b2000');ctx.fillStyle=g; ctx.fillRect(x-150,y-140,300,280);});
}

export function makeCapeRoom(makeCanvas,opts={}) {
 const room=opts.room??roomR1,view=opts.view??capeRoomView(opts.width??960,opts.height??540), draw=painter(view,room);
 const blank=()=>makeCanvas(view.w,view.h), base=blank(),fixed=blank(),table=blank(),front=blank(), t=table.getContext('2d');
 const c=base.getContext('2d');c.fillStyle='#231c20';c.fillRect(0,0,view.w,view.h);
 timberFloor(c,view,room,draw);floorLight(c,view,room);roofInterior(c,view,room,draw);wallWood(c,view,room,draw);
 const f=fixed.getContext('2d');windowRails(f,view,room,draw);wallShelf(f,view,room,draw);
 const ownsBowl=opts.externalBowl!==true,anchors=tableDecor(t,view,room,draw,ownsBowl);
 foreground(front.getContext('2d'),view,room);
 return Object.freeze({view,room,base,fixed,table,front,anchors,ownsBowl,gate:'cape-shared-hut-r1'});
}
export function drawCapeRoom(ctx,assets,state={},drawActor){
 const {view,room,base,fixed,table,front,anchors,ownsBowl}=assets;
 const actors=typeof drawActor==='function'?{walk:drawActor}:drawActor;
 const t=state.reducedMotion?0:(state.timeS??0), rain=cut(state.rain??.72), openness=cut(state.openness??0);
 const ground=state.feet?.y??room.floor??0,foot=state.feet?view.lens([state.feet.x,ground,state.feet.z]):null;
 const a=state.feet;
 // Single shared painter for Approach A and B. No route/mode read, no input or clock write.
 ctx.drawImage(base,0,0);weatherSpace(ctx,view,room,'window',t,rain);weatherSpace(ctx,view,room,'door',t,rain);ctx.drawImage(fixed,0,0);
 const actor=()=>{if(foot&&actors?.walk&&foot[2]>.13){actors.walk(ctx,{x:foot[0],y:foot[1],height:Math.abs(foot[1]-view.lens([a.x,ground+1.69,a.z])[1]),opacity:1});}};
 const underDesk=!!a&&a.z<room.desk.z1-.12;
 const behindDoor=!!a&&a.z<.05;
 if(behindDoor)actor();
 const door=timberDoor(ctx,view,room,openness);
 if(!behindDoor&&underDesk)actor();
 if(actors?.behindWorktop)actors.behindWorktop(ctx,anchors);
 ctx.drawImage(table,0,0);lantern(ctx,view,room,t,state.reducedMotion);
 if(ownsBowl&&!state.reducedMotion)steam(ctx,anchors.bowl,t,rain);
 if(actors?.atWorktop)actors.atWorktop(ctx,anchors);
 if(!behindDoor&&!underDesk)actor();
 ctx.drawImage(front,0,0);
 return {foot:foot?foot.slice(0,2):null,doorKnob:door.knob.slice(0,2),lamp:anchors.lamp.slice(0,2),bowl:anchors.bowl.slice(0,2),windowTowerLamp:false,underDesk,behindDoor};
}

// B arm art-only locked-side-camera card. s is route owner's normalized travelled distance.
// No teleport, water-plane logic, or world geometry: the route still decides when the foreground wipes.
export function makeCapeLane(makeCanvas,width=960,height=540){
 const c=makeCanvas(width,height), g=c.getContext('2d');
 const fg=makeCanvas(width,height), front=fg.getContext('2d'), W=width,H=height;
 const X=u=>Math.floor(u*W),Y=v=>Math.floor(v*H);
 const P=(v)=>v.map(([x,y])=>[X(x),Y(y)]);
 const box=(ctx, x,y,w,h,style)=>{ctx.fillStyle=style;ctx.fillRect(X(x),Y(y),Math.ceil(w*W),Math.ceil(h*H));};
 const fill=(ctx, ps,s)=>poly(ctx,P(ps),s);
 const line=(ctx,a,b,s,k=1)=>st(ctx,P([a])[0],P([b])[0],s,k);
 const sky=g.createLinearGradient(0,0,0,Y(.79));sky.addColorStop(0,'#16223b');sky.addColorStop(.43,'#49617d');sky.addColorStop(.61,'#3d556e');sky.addColorStop(1,'#20334a');
 box(g,0,0,1,1,sky);
 for(let j=0;j<3;j++){
  const ps=[];
  for(let i=0;i<=24;i++)ps.push([i/24,.30+j*.078+.048*Math.sin(i*.16+j)+.045*rnd(i,j+10)]);
  fill(g,[...ps,[1,.73],[0,.73]],['#314259','#27384c','#233447'][j]);
 }
 // A sliver of cooler water with tiny coherent wind streaks, never a fake lamp for the lighthouse.
 fill(g,[[0,.46],[.56,.46],[.75,.58],[.57,.91],[0,.95]],'#273950');
 for(let i=0;i<91;i++){
  const x=.56*rnd(i,42),y=.475+.422*rnd(i,81);if(x>.60-(y-.65)*.14)continue;
  const y1=Y(y);st(g,[X(x),y1],[X(x+.007+.034*rnd(i,77)),y1+1],i%6?'#58647e3d':'#90a5b86c',i%7?1.4:2.5);
 }
 // A single near-side cottage occluder at the end of the route, not a second town.
 fill(g,[[.748,.285],[.927,.250],[1,.338],[1,.707],[.748,.635]],'#3c302e');
 fill(g,[[.725,.292],[.843,.179],[.947,.225],[1,.288],[1,.349],[.91,.285],[.745,.343]],'#272d39');
 for(let i=0;i<15;i++){
  const x=.752+.017*i, top=.284-.036*(x-.75),y=.633+.23*(x-.75);
  fill(g,[[x,top],[x+.014,top-.003],[x+.014,y+.003],[x,y]],rgb([73,52,46],.73+.39*rnd(i,90)));
  line(g,[x+.002,top+.014],[x+.002,y-.007],'#9f7b5d49',1.5);
  for(let j=0;j<5;j++){const xx=x+.004+.006*rnd(i*6+j,12), yy=top+(y-top)*rnd(i*6+j,9);line(g,[xx,yy],[xx,yy+.007+.018*rnd(i*6+j,72)],'#2f2529',1);}
 }
 fill(g,[[.811,.389],[.889,.397],[.889,.581],[.811,.563]],'#211e24');
 fill(g,[[.819,.399],[.883,.407],[.883,.565],[.819,.554]],'#605043');
 line(g,[.810,.386],[.895,.396],'#9c744e',3.8);
 line(g,[.811,.567],[.892,.583],'#928174',3.8);
 // Phase-controlled directional wet stone: long facet glints point down the path, no all-screen noise.
 const stoneCols=['#434247','#56565a','#63616a','#45444b','#55525a'];
 fill(g,[[0,.76],[.303,.697],[.811,.56],[.89,.577],[.681,.775],[.45,.886],[0,.953]],'#34363c');
 for(let i=0;i<8;i++)for(let j=0;j<10;j++){
  const s=i/8,z=(i+1)/8,t=j/10,k=(j+1)/10;
  const road=(u,v)=>[.28+.581*u+(v-.5)*(.57-.47*u),.801-.221*u+(v-.5)*(.24-.19*u)];
  let a=road(s,t),b=road(z,t),c0=road(z,k),d=road(s,k);
  const da=.002*rnd(i*13+j,8), db=.010*(rnd(i*13+j,64)-.5);
  a=[a[0]+da,a[1]+db];b=[b[0]-.003,b[1]+db];c0=[c0[0]-.002,c0[1]-.004+db];d=[d[0]+da,d[1]-.004+db];
  fill(g,[a,b,c0,d],stoneCols[Math.floor(rnd(i*13+j,30)*stoneCols.length)]);
  if(rnd(i*13+j,31)>.28)line(g,a,b,i%2?'#8b88884f':'#9a8a805a',i<3?2.6:1.6);
 }
 // Walk-in marker is art release only; all walking/collisions remain provided by the game.
 function pierLine(ctx,us,vs,ue,ve,ink='wood') {
  line(ctx,[us,vs],[ue,ve],ink==='wood'?'#3b2e2a':'#231e21',ink==='wood'?8:3.4);
  line(ctx,[us,vs-.003],[ue,ve-.003],ink==='wood'?'#8e6c534d':'#96785c7f',ink==='wood'?2.4:1.1);
 }
 for(const [x,y,s] of [[.08,.87,.06],[.31,.80,.051],[.58,.71,.04],[.741,.62,.032]]){
  fill(front,[[x-s*.15,y-.254],[x+s*.19,y-.263],[x+s*.29,y+.106],[x-s*.196,y+.112]],'#35292b');
  fill(front,[[x+s*.19,y-.263],[x+s*.37,y-.240],[x+s*.36,y+.10],[x+s*.29,y+.106]],'#251e23');
  fill(front,[[x-s*.18,y-.257],[x+s*.19,y-.271],[x+s*.38,y-.245],[x+s*.14,y-.231]],'#6b635f');
  for(let i=0;i<8;i++){const a=x+s*(rnd(i,31)-.25),b=y-.19+rnd(i,77)*.26;line(front,[a,b],[a,b+.018],i%3?'#5d444051':'#b6906866',1.2);}
 }
 pierLine(front,.091,.677,.315,.620);
 pierLine(front,.315,.620,.594,.573,'rope');
 pierLine(front,.599,.573,.748,.497,'rope');
 return Object.freeze({base:c,foreground:fg,width,height});
}
export function drawCapeLane(ctx,layer,state={},drawActor){
 const W=layer.width,H=layer.height,s=cut(state.s??0),t=state.reducedMotion?0:(state.timeS??0), rain=cut(state.rain??.72);
 ctx.drawImage(layer.base,0,0);
 const x=(.094+.749*s)*W,y=(.817-.244*s+.023*s*(1-s))*H;
 if(drawActor)drawActor(ctx,{x,y,height:(.274-.132*s)*H,opacity:1});
 ctx.drawImage(layer.foreground,0,0);
 for(let i=0;i<Math.round(rain*95);i++){
  const x=W*((rnd(i,10)+t*.32)%1),y=H*((rnd(i,31)+t*(.72+.2*rnd(i,15)))%1),h=3+11*rnd(i,39);
  st(ctx,[x,y],[x+h*.23,y+h],i%11===0?'#a7c3d864':'#849aae43',i%11?1.23:1.55);
 }
 return {foot:[x,y],s,cameraBand:'cape-fixed-side-provisional'};
}

// Actual Cape half-room dimensions; original offline cloth/slate/sky atlas is sampled only in this explicit art mode.
// Internally image pixels are 480×270 and scaled by a whole-number factor; no scene-sized concept art.
export function capeStoryCloseup(width=480,height=270){
  return capeRoomView(width,height,[-.61,1.22,.28],[-.43179933685049,1.45204741445832,2.05606264560017],88);
}
const atlasPixels=a=>{const g=a.getContext('2d');return {canvas:a,w:a.width,h:a.height,d:g.getImageData(0,0,a.width,a.height).data};};
const repeat=(v)=>v-Math.floor(v);
const tile=(atlas,slot,u,v)=>{
  const w=atlas.w/2,h=atlas.h/2;
  const x=Math.floor(repeat(u)*(w-4))+2+(slot&1)*w,y=Math.floor(repeat(v)*(h-4))+2+(slot>>1)*h,j=(x+y*atlas.w)*4;
  return [atlas.d[j],atlas.d[j+1],atlas.d[j+2]];
};
function halfRoomRay(ctx,view,room,atlas,colour=true){
 const W=view.w,H=view.h, img=ctx.createImageData(W,H), out=img.data;
 const ixlo=room.window.x, ixhi=room.w*.5-room.wall;
 const near=.02,far=room.d-room.wall;
 const setup=[
  {a:1,l:room.floor,i:0,j:2,min:[ixlo,near],max:[ixhi,far],slot:1},{a:1,l:room.h,i:0,j:2,min:[ixlo,near],max:[ixhi,far],slot:1},
  {a:0,l:ixlo,i:2,j:1,min:[near,room.floor],max:[far,room.h],slot:0},{a:0,l:ixhi,i:2,j:1,min:[near,room.floor],max:[far,room.h],slot:0},
  {a:2,l:near,i:0,j:1,min:[ixlo,room.floor],max:[ixhi,room.h],slot:0},{a:2,l:far,i:0,j:1,min:[ixlo,room.floor],max:[ixhi,room.h],slot:0} ];
 const A=[room.desk.light[0],room.desk.light[1],room.desk.light[2]], win=[ixlo,(room.window.y0+room.window.y1)/2,(room.window.z0+room.window.z1)/2];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=(x+y*W)*4,dir=view.viewingRay(x+.5,y+.5),eye=view.eye;
  let depth=Infinity,hit,p;
  for(const f of setup){
   const t=(f.l-eye[f.a])/dir[f.a];
   if(t<=.07||t>=depth)continue;
   const P=eye.map((v,j)=>v+dir[j]*t),u=P[f.i],v=P[f.j];
   if(u<f.min[0]||u>f.max[0]||v<f.min[1]||v>f.max[1])continue;
   hit=f;depth=t;p=P;
  }
  if(!hit){out.set([21,24,35,255],i);continue;}
  const vertical=hit.a!==1, u=p[hit.i],v=p[hit.j];
  const astray=hit.a===0&&hit.l===ixlo&&u>room.window.z0&&u<room.window.z1&&v>room.window.y0&&v<room.window.y1;
  const door=hit.a===2&&hit.l===near&&Math.abs(u)<room.door.half&&v<room.door.h;
  if(astray||door){out.set([28,39,58,255],i);continue;}
  let base;
  if(vertical){
   const cell=Math.floor(u/.23),k=.82+.30*rnd(cell,74+hit.a);
   const split=Math.abs(repeat(u/.23)-.02);
   base=colour?tile(atlas,0,.12+.736*u,1.02-.551*v):[65,51,44];
   base=base.map((t,j)=>t*k*(split<.021?.72:1));
  }else{
   const plank=Math.floor(v/.19), k=.76+.33*rnd(plank,51);
   base=colour?tile(atlas,1,.451*u+.445,.669*v+.07):[59,46,40];
   base=base.map(q=>q*k*(hit.l>2?.62:1));
  }
  const d2=dot(sub(p,A),sub(p,A)), dw2=dot(sub(p,win),sub(p,win));
  const warm=Math.exp(-d2*1.55)*.94,cool=Math.exp(-dw2*2.0)*.59;
  const dark=hit.l===room.h?.73: .83+.13*cut(p[1]+.28);
  const edge=vertical?cut(Math.min(Math.abs(u-hit.min[0]),Math.abs(u-hit.max[0]))*5):1;
  const s=(.71+.24*edge)*dark;
  const adj=(j)=>base[j]*s+[.13,.095,.047][j]*180*warm+[.028,.062,.14][j]*128*cool+[7,9,15][j];
  for(let k=0;k<3;k++)out[i+k]=Math.round(cut(adj(k),0,255));
  out[i+3]=255;
 }
 ctx.putImageData(img,0,0);
}
function roomFrameR2(ctx,view,room,draw){
 const {lens}=view, e=room.window, w=room.w*.5-.12, z=.03;
 for(const x of [-room.door.half-.07,room.door.half]){
  draw.box(ctx,x-.018,-.018,z,x+.067,room.door.h+.11,z+.12,[65,46,34],true);
 }
 draw.box(ctx,-room.door.half-.075,room.door.h,.029,room.door.half+.076,room.door.h+.11,.16,[72,49,35],true);
 draw.box(ctx,-room.door.half-.042,-.016,-.022,room.door.half+.042,.027,.09,[83,61,43],true);
 for(const x of [-w,w-.10]){
  draw.box(ctx,x,.015,1.997,x+.096,room.h,2.097,[70,50,41],true);
  draw.box(ctx,x,-.02,.14,x+.080,.135,2.06,[63,49,43],true);
 }
 for(const zz of [.58,1.79]){
  draw.box(ctx,-w,room.h-.165,zz,w,room.h-.01,zz+.13,[67,48,39],true);
  const a=lens([-w,room.h-.153,zz]),b=lens([w,room.h-.17,zz]);
  if(a[2]>.12&&b[2]>.12)st(ctx,a,b,'#b1845980',1.2);
 }
}
function frameWindowR2(ctx,view,room,draw){
 const {lens}=view,e=room.window,x=e.x;
 // Exact clear opening, 24–28 mm thin frame remains outside known ray, no inherited crossbars.
 for(const z of [e.z0-.027,e.z1])draw.box(ctx,x-.025,e.y0-.025,z,x+.034,e.y1+.030,z+.027,[64,52,45],true);
 for(const y of [e.y0-.028,e.y1])draw.box(ctx,x-.028,y,e.z0-.034,x+.03,y+.028,e.z1+.034,[71,57,46],true);
 draw.box(ctx,x-.032,e.y0-.051,e.z0-.033,x+.108,e.y0-.028,e.z1+.036,[76,68,57],true);
 const a=lens([x+.033,e.y0-.01,e.z0]), b=lens([x+.033,e.y0-.01,e.z1]);if(!hidden([a,b]))st(ctx,a,b,'#777c7a65',1.3);
}
function hidden(q){return q.some(p=>p[2]<.071);}
function trueCapeWeather(ctx,view,room,atlas,kind,t,rain){
 const {lens}=view,e=room.window, d=room.door, window=kind==='window';
 const q=window?sideQuad(e.x,e.z0,e.y0,e.z1,e.y1):wallQuad(.021,-d.half,-.005,d.half,d.h);
 const p=q.map(lens);if(hidden(p))return null;
 const [x0,y0,x1,y1]=bounds(p),ww=x1-x0,hh=y1-y0;
 // Source silhouettes, using exact relative tower direction, not a silhouette stamped into every view.
 const pos=room.tower;
 const fraction=(e.x-view.eye[0])/(pos[0]-view.eye[0]),ray=view.eye.map((a,i)=>a+(pos[i]-a)*fraction);
 const towerInAperture=window&&fraction>0&&fraction<1&&ray[1]>e.y0&&ray[1]<e.y1&&ray[2]>e.z0&&ray[2]<e.z1;
 clip(ctx,p,()=>{
  const g=ctx.createLinearGradient(0,y0,0,y1);g.addColorStop(0,'#22344a');g.addColorStop(.59,'#334e67');g.addColorStop(.76,'#222d44');g.addColorStop(1,'#192932');
  ctx.fillStyle=g;ctx.fillRect(x0,y0,ww,hh);
  const pad=window?.09:.15;
  ctx.globalAlpha=.40;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(atlas.canvas,atlas.w/2+3,atlas.h/2+3,atlas.w/2-6,atlas.h/2-6,Math.round(x0),Math.round(y0),Math.ceil(ww),Math.ceil(hh));
  ctx.globalAlpha=1;
  // Bring the drawn ridge up to the actual tower footing, not a floating tower sticker.
  const foot=lens([pos[0],17.55,pos[2]]);
  for(let s=0;s<3;s++){
   const ridge=[];
   for(let j=0;j<=36;j++){
    const x=x0+ww*j/36, background=y0+hh*(.65+pad+s*.064-.081*Math.sin(j*.29+s)-.034*rnd(j+s*31,13));
    const dz=Math.exp(-Math.abs(x-foot[0])/Math.max(8,ww*(.18+s*.073)));
    const stand=foot[1]-1+s*9+(rnd(j+s*35,5)-.5)*s*2;
    ridge.push([x,towerInAperture?Math.min(background,background*(1-dz)+stand*dz):background]);
   }
   if(towerInAperture&&s===0){
      let nearest=0;
      for(let j=1;j<ridge.length;j++)if(Math.abs(ridge[j][0]-foot[0])<Math.abs(ridge[nearest][0]-foot[0]))nearest=j;
      ridge[nearest]=[foot[0],foot[1]+.5];
   }
   poly(ctx,[...ridge,[x1,y1],[x0,y1]],['#25384e','#1e2d41','#1b2939'][s]);
   if(s===1)for(let j=2;j<ridge.length-2;j+=2){const a=ridge[j],z=ridge[j+1];st(ctx,[a[0]+1,a[1]+2],[z[0],z[1]+2],'#63748550',1);}
  }
  if(towerInAperture){
   const ctr=lens(pos), A=lens([pos[0],17.55,pos[2]]), B=lens([pos[0],40.25,pos[2]]);
   const rr=Math.max(2,Math.abs(lens([pos[0]+1.44,pos[1],pos[2]])[0]-ctr[0]));
   poly(ctx,[[A[0]-rr*2.6,A[1]-1.2],[A[0]-rr*.9,A[1]-2.1],[A[0]+rr*2.5,A[1]-1.2],[A[0]+rr*4.5,A[1]+23],[x1,y1],[x0,y1],[A[0]-rr*5.8,A[1]+19]],'#202d41');
   st(ctx,[A[0]-rr*2.9,A[1]+.1],[A[0]+rr*2.8,A[1]+.6],'#63708456',1);
   poly(ctx,[[A[0]-rr*1.52,A[1]],[ctr[0]-rr*.77,ctr[1]+2],[ctr[0]+rr*.65,ctr[1]+2],[A[0]+rr*1.47,A[1]]],'#2c3345');
   st(ctx,[ctr[0]+rr*.64,ctr[1]+3],[A[0]+rr*1.37,A[1]],'#45506a',1);
   poly(ctx,[[ctr[0]-rr*.74,ctr[1]+1],[ctr[0]-rr*.71,ctr[1]-3],[ctr[0]+rr*.71,ctr[1]-3],[ctr[0]+rr*.74,ctr[1]+1]],'#202838');
   poly(ctx,[[ctr[0]-rr*.88,ctr[1]-3],[B[0],B[1]],[ctr[0]+rr*.89,ctr[1]-3]],'#1b2437');
  }
  for(let i=0;i<Math.round(rain*47);i++){
   const x=x0+ww*((rnd(i,33)+t*.09)%1),y=y0+hh*((rnd(i,46)+t*(.48+.10*rnd(i,19)))%1),len=3+5*rnd(i,57);
   st(ctx,[Math.round(x),Math.round(y)],[Math.round(x-.16*len),Math.round(y+len)],i%11===0?'#a3bbd279':'#718da349',i%11===0?1.15:.64);
  }
 });
 return {ray,lit:false,visible:towerInAperture,p:p.map(t=>t.slice(0,2))};
}
function tuneDeskR2(ctx,view,room,draw,atlas,colour){
 const {lens}=view,o=room.desk, Q=[[o.x0,o.y+.001,o.z0],[o.x1,o.y+.001,o.z0],[o.x1,o.y+.001,o.z1],[o.x0,o.y+.001,o.z1]];
 const p=Q.map(lens);if(hidden(p))return;
 clip(ctx,p,()=>{for(let v=0;v<17;v++)for(let u=0;u<18;u++){
  const a=o.x0+(o.x1-o.x0)*u/18,b=o.x0+(o.x1-o.x0)*(u+1)/18,z=o.z0+(o.z1-o.z0)*v/17,w=o.z0+(o.z1-o.z0)*(v+1)/17;
  const q=[[a,o.y+.003,z],[b,o.y+.003,z],[b,o.y+.003,w],[a,o.y+.003,w]].map(lens);
  if(rnd(u+v*18,2)<.24)continue;
  const c=colour?tile(atlas,1,.19+u/23,.05+v/20):[70,49,36], gl=1/(1+27*Math.hypot((a-o.light[0]),(z-o.light[2]))**2);
  ctx.globalAlpha=.22+.12*rnd(v+u*17,74);
  poly(ctx,q,rgb(c,.98,21*gl));ctx.globalAlpha=1;
 }});
}

// R9's broken warm marks, projected into the tabletop instead of painted over hands or glass.
function deskR9Marks(ctx,view,room) {
 const {lens}=view,o=room.desk, L=o.light;
 for(let i=0;i<93;i++){
  const a=.04+.90*rnd(i,62),v=.06+.85*rnd(i,49),x=o.x0+(o.x1-o.x0)*a,z=o.z0+(o.z1-o.z0)*v;
  const d=Math.hypot((x-L[0])/.42,(z-L[2])/.39),v0=rnd(i,34);if(d>.99||v0<.36)continue;
  const p=lens([x,o.y+.006,z]),q=lens([Math.min(o.x1-.01,x+.024+v0*.065),o.y+.006,z+.006]);
  if(hidden([p,q]))continue;
  ctx.globalAlpha=(1-d)*(.12+.23*v0);
  st(ctx,[Math.round(p[0]),Math.round(p[1])],[Math.round(q[0]),Math.round(q[1])],v0>.63?'#d39760':'#9f663e',v0>.79?2:1);
  ctx.globalAlpha=1;
 }
}
export function prepareCapeHalfroom(makeCanvas,materialAtlas,opts={}){
 const view=opts.view??capeStoryCloseup(),room=roomR2,atlas=atlasPixels(materialAtlas),draw=painter(view,room);
 const layer=()=>makeCanvas(view.w,view.h),base=layer(),fixed=layer(),table=layer();
 const g=base.getContext('2d'), f=fixed.getContext('2d'), c=table.getContext('2d');
 halfRoomRay(g,view,room,atlas,opts.texture!==false);
 roomFrameR2(f,view,room,draw);frameWindowR2(f,view,room,draw);
 const shelfX=room.w*.5-.15;
 draw.box(f,shelfX-.48,1.21,2.02,shelfX-.06,1.25,2.095,[65,47,34],true);
 for(let i=0;i<6;i++){const a=shelfX-.435+i*.056, z=2.05;
   draw.box(f,a,1.25,z,a+.044,1.338+.077*rnd(i,15),z+.052,[[75,63,50],[73,54,50],[80,59,49]][i%3],true);
 }
 const ownsBowl=!opts.externalBowl;
 const anchors=tableDecor(c,view,room,draw,ownsBowl,()=>{tuneDeskR2(c,view,room,draw,atlas,opts.texture!==false);deskR9Marks(c,view,room);});
 return {view,room,base,fixed,table,atlas,anchors,ownsBowl,cache:layer()};
}
export function paintCapeHalfroom(ctx,A,state={},actors={}){
 const {view,room,base,fixed,table,atlas,anchors,ownsBowl,cache}=A;
 const t=state.reducedMotion?0:(state.timeS??0),rain=cut(state.rain??.72), scale=ctx.canvas.width/view.w;
 const g=cache.getContext('2d');g.imageSmoothingEnabled=false;g.drawImage(base,0,0);
 const window=trueCapeWeather(g,view,room,atlas,'window',t,rain);
 trueCapeWeather(g,view,room,atlas,'door',t,rain);
 g.drawImage(fixed,0,0);
 const panelVisible=!hidden(wallQuad(.02,-room.door.half,.02,room.door.half,room.door.h).map(view.lens));
 const feet=state.feet,ground=feet?.y??room.floor,foot=feet?view.lens([feet.x,ground,feet.z]):null;
 const desk=room.desk,deskDepth=view.lens([(desk.x0+desk.x1)*.5,desk.y,(desk.z0+desk.z1)*.5])[2];
 const walkPose=foot&&foot[2]>.12?{x:foot[0],y:foot[1],height:Math.abs(foot[1]-view.lens([feet.x,ground+1.69,feet.z])[1])}:null;
 const outside=!!(walkPose&&feet.z<.025),behindTable=!!(walkPose&&foot[2]>=deskDepth);
 if(walkPose&&outside&&actors.walk)actors.walk(g,walkPose);
 if(panelVisible)timberDoor(g,view,room,cut(state.openness??0));
 if(walkPose&&!outside&&behindTable&&actors.walk)actors.walk(g,walkPose);
 if(actors.behindWorktop)actors.behindWorktop(g,anchors);
 g.drawImage(table,0,0);lantern(g,view,room,t,state.reducedMotion);
 if(walkPose&&!outside&&!behindTable&&actors.walk)actors.walk(g,walkPose);
 if(ownsBowl&&!state.reducedMotion)steam(g,anchors.bowl,t,rain);
 if(actors.atWorktop)actors.atWorktop(g,anchors);
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.clearRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.drawImage(cache,0,0,view.w*scale,view.h*scale);ctx.restore();
 return {view:[view.w,view.h],scale,window,bowl:anchors.bowl.map((x,i)=>i<2?x*scale:x),lamp:anchors.lamp.map((x,i)=>i<2?x*scale:x),panelVisible,walkPose,behindTable};
}

// R7 directional wet breaks on one fixed side card, not a second game world.
export function prepareCapeGangwaySide(makeCanvas,materialAtlas){
 const W=480,H=270,A=makeCapeLane(makeCanvas,W,H), atlas=atlasPixels(materialAtlas), g=A.base.getContext('2d');
 const q=[[.047,.776],[.332,.709],[.813,.567],[.871,.580],[.699,.733],[.44,.846],[.06,.939]].map(p=>[p[0]*W,p[1]*H]);
 clip(g,q,()=>{
   g.imageSmoothingEnabled=false;
   g.globalAlpha=.67;
   g.drawImage(atlas.canvas,2,atlas.h/2+2,atlas.w/2-4,atlas.h/2-4,16,148,409,106);
   g.globalAlpha=1;
   for(let row=0;row<36;row++){
    const y=151+row*3, s=.38+row/30, x=382-row*5.3+9*Math.sin(row*.38);
    for(let j=0;j<6;j++){
       const u=rnd(j+row*11,44);if(u<.34)continue;
       g.globalAlpha=.18+.28*u;
       st(g,[Math.round(x+(j-3)*9*s),y],[Math.round(x+(j-3)*9*s+4+9*u*s),y+1],u>.81?'#c8a783':'#7a8998',1);
    }
   }
   g.globalAlpha=1;
 });
 const x=A.foreground.getContext('2d');
 // Only paint into one actual foreground polygon, so the actor silhouette remains clipped by that same mesh.
 const b=[[.074,.615],[.092,.601],[.103,.963],[.069,.974]].map(p=>[p[0]*W,p[1]*H]);
 clip(x,b,()=>{x.imageSmoothingEnabled=false;x.globalAlpha=.65;x.drawImage(atlas.canvas,3,3,atlas.w/2-6,atlas.h/2-6,28,157,34,106);x.globalAlpha=1;});
 return {...A,frame:makeCanvas(W,H)};
}
export function paintCapeGangwaySide(ctx,A,state={},actor){
 const g=A.frame.getContext('2d'), ret=drawCapeLane(g,A,state,actor),k=ctx.canvas.width/A.width;
 ctx.save();ctx.imageSmoothingEnabled=false;ctx.drawImage(A.frame,0,0,A.width*k,A.height*k);ctx.restore();
 return {...ret,foot:ret.foot.map(x=>x*k),portalLocal:[0,0,0]};
}
