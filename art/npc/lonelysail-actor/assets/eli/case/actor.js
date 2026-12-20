import {sculpt} from '#eli-sculpt';
import {path,poly,rect,ramp,stroke,oval,seed} from '#actor-paint';
import {eliSample,casePlan,caseLid,project} from './pose.mjs';
export {eliSample,duration,action,caseLid,casePlan,project} from './pose.mjs';

const W=440,H=332;
const unit=([x,y])=>{const m=Math.hypot(x,y);return [x/m,y/m]};
const off=([x,y],[u,v],t)=>[x+u*t,y+v*t];
const q=a=>a.map(x=>x.toFixed(2)).join(' ');
const use=(p,points,tone)=>stroke(p,points,tone,.74);
function room(p){
 rect(p,0,0,W,H,ramp(p,22,0,397,202,['#2d3b3d','#2b3635','#252c2d','#24292d']));
 path(p,'M16 135L17 25 113 18 113 127Z','#3c4240','#1c2527',6);
 path(p,'M22 129V31L105 24 105 122Z',ramp(p,36,56,99,133,['#727d76','#617171','#455857']),'#594d42',1.9);
 for(const x of [50,79])poly(p,[[x,26],[x+3,26],[x+5,125],[x+2,127]],'#443d37');
 use(p,[[23,74],[104,67]],'#39352e');use(p,[[23,93],[104,86]],'#77715c');
 const sky=seed(164);
 for(let i=0;i<56;i++){
  const x=24+sky()*79,y=30+sky()*93;
  use(p,[[x,y],[x-1.9,y+2.6]],i%5?'#9cabaa42':'#bac2ad59');
 }
 path(p,'M15 135L109 126 123 134 30 143Z','#564c3e','#292a27',1.05);
 for(const y of [54,130,209]){
  poly(p,[[337,y],[430,y-5],[432,y+3],[339,y+9]],'#3a352e');
  use(p,[[338,y+7],[430,y+1]],'#716352');
 }
 for(let i=0;i<9;i++){
  const x=344+(i%4)*19,y=i<4?31:i<8?106:181;
  path(p,'M'+q([x,y])+'l10 -2 2 18 -12 5Z',i%3?'#4e524a':'#8a8772','#2b2d28',.7);
 }
 for(let i=0,r=seed(571);i<135;i++){
  const x=118+r()*294,y=r()*232;
  rect(p,x,y,.7+r()*10,.7,i%4?'#111c231f':'#aba89119');
 }
}
function coat(p,s){
 const [sx,sy]=s.shoulder;
 p.save();p.translate(sx,sy);
 const silhouette='M-49 -7Q-30 -23 -16 -21L19 -22Q40 -16 55 2L56 46Q54 71 63 105L-63 112Q-50 71 -53 38Z';
 path(p,silhouette,ramp(p,-56,-20,60,110,['#777866','#51574d','#414a44','#313936','#293137']),'#292e2b',1.5);
 poly(p,[[-21,-10],[-8,-13],[21,-10],[27,90],[12,106],[-32,94]],ramp(p,-21,-4,27,100,['#463839','#635449','#4f443a','#393236']));
 const canvas=seed(1468);
 p.save();p.clip(new Path2D(silhouette));
 for(let i=0;i<520;i++){
  const x=canvas()*113-55,y=canvas()*119-19;
  use(p,[[x,y],[x+.45+canvas()*2.2,y+.8]],i%6?'#20292329':'#a5a98b32');
 }
 p.restore();
 path(p,'M-30 -15L-13 -25 -2 -6 -24 18 -31 46 -43 56 -50 -6Z',
  ramp(p,-45,0,-4,43,['#5f6554','#444c42','#333d35']),'#303631',1);
 path(p,'M18 -23L37 -12 35 13 48 46 34 56 10 27 8 -5Z',
  ramp(p,16,-20,43,47,['#6d715d','#444f44','#303a34']),'#363a31',1);
 use(p,[[-46,-4],[-31,-12],[-19,-17]],'#989987a6');use(p,[[25,-15],[34,-8],[33,11]],'#a0a08b63');
 for(const [x,y] of [[-22,45],[-23,61],[-24,77],[24,49],[28,68]]){
  oval(p,x,y,1.5,1.65,'#b3a17c');oval(p,x+.28,y+.35,.7,1.0,'#554634');
 }
 use(p,[[-37,64],[-43,84],[-52,96]],'#9a998a53');
 p.restore();
}
function neckcloth(p,s){
 const [x,y]=s.head,[u,v]=s.shoulder;
 path(p,'M'+q([x-8,y+29])+'Q'+q([x+2,y+27])+' '+q([x+11,y+30])+'L'+q([u+14,v+4])+' '+q([u-12,v+2])+'Z',
  ramp(p,x-10,y+29,x+14,y+51,['#a26b53','#bd9476','#845a4b']),'#654c47',.67);
 p.save();p.translate(u,v-6);
 path(p,'M-13 -9L-7 -13 2 -4 13 -14 18 -10 14 5 6 12 11 27 -6 27 -12 8Z',
  ramp(p,-13,-8,19,27,['#c2b49b','#d1c2a9','#a9a18e','#77786f']),'#625d50',.88);
 path(p,'M-7 1L2 -1 11 4 6 10 -3 9Z','#9b907c','#6c6355',.74);
 use(p,[[-8,-3],[-5,-8],[-3,-2]],'#f1e2c9a6');use(p,[[-6,18],[-1,16],[4,20]],'#e0d3b084');
 p.restore();
}
function shapedArm(p,start,elbow,wrist,right){
 const [ax,ay]=start,[bx,by]=elbow,[cx,cy]=wrist,rows=[];
 for(let i=0;i<=28;i++){
  const t=i/28,u=1-t,x=u*u*ax+2*u*t*bx+t*t*cx,y=u*u*ay+2*u*t*by+t*t*cy;
  const [a,b]=unit([u*(bx-ax)+t*(cx-bx),u*(by-ay)+t*(cy-by)]),n=[-b,a],v=[a,b],r=14-8.9*t;
  rows.push({x,y,n,v,r,l:off([x,y],n,-r),h:off([x,y],n,r)});
 }
 const cuff=rows.at(-1),shoulder=rows[0],f=rows[8];
 const ribbon='M'+rows.map(x=>q(x.l)).join('L')+'Q'+q(off(wrist,cuff.v,1.9))+' '+rows.slice().reverse().map(x=>q(x.h)).join('L')+
  'Q'+q(off(start,shoulder.v,-5.8))+' '+q(rows[0].l)+'Z';
 path(p,ribbon,ramp(p,...f.l,...f.h,right?['#4a5045','#626856','#535c4e','#363e38']:['#3a4741','#576258','#4b554c','#363e37']),'#313831',1.05);
 p.save();p.clip(new Path2D(ribbon));
 for(let i=0,r=seed(right?621:624);i<230;i++){
  const k=rows[Math.round(r()*28)],pt=off([k.x,k.y],k.n,(r()-.5)*k.r*1.92);
  use(p,[pt,off(pt,i%5?k.v:k.n,.43+r()*1.24)],i%6?'#20262351':'#a8ae9055');
 }
 for(const j of [6,12,17,21]){
  const k=rows[j],mid=[k.x,k.y];
  path(p,'M'+q(off(mid,k.n,-k.r*.84))+'Q'+q(off(mid,k.v,3.15))+' '+q(off(mid,k.n,k.r*.69)),null,'#252d2b92',1.2);
  use(p,[off(k.l,k.v,-1.1),off(mid,k.v,1.65)],'#8c94765c');
 }
 use(p,rows.slice(3,25).map(k=>off([k.x,k.y],k.n,-k.r*.83)),'#8d948781');
 p.restore();
 const c=rows[25];poly(p,[c.l,c.h,cuff.h,cuff.l],ramp(p,...c.l,...c.h,['#adad99','#898f81','#626c67']));
 use(p,[cuff.l,cuff.h],'#4b50487a');
}
function table(p){
 path(p,'M-9 237L451 232 459 302 -6 307Z',ramp(p,84,243,377,300,['#53483c','#6b5745','#493c34','#40362d']),'#37332e',1.2);
 poly(p,[[0,307],[440,302],[445,334],[-5,335]],ramp(p,15,306,402,335,['#514237','#332d28','#282927']));
 const r=seed(651);
 for(let i=0;i<260;i++){
  const x=r()*440,y=240+r()*85;
  use(p,[[x,y],[x+1.2+r()*10,y-.11]],i%5?'#322d282f':'#b4a0873f');
 }
 for(const y of [248,271,292,304,319])use(p,[[-7,y+1],[153,y-1],[448,y-6]],'#2d282779');
}
function shell(p,x,y,scale,rot){
 p.save();p.translate(x,y);p.rotate(rot);p.scale(scale,scale);
 path(p,'M0 7Q-3 2 -11 -4Q-11 -9 -6 -10Q0 -14 6 -10Q11 -7 10 -4Q4 0 2 7Z',
  ramp(p,-9,-9,8,8,['#b3b3a0','#747f77','#68736e','#465352']),'#46504a',.72);
 for(let k=-3;k<=3;k++)path(p,'M0 6Q'+q([k*1.2,-1])+' '+q([k*2.9,-8+Math.abs(k)*1.25]),null,'#d3d4bb72',.63);
 p.restore();
}
function caseDraw(p,s){
 const {half:ww,depth:dd,height:h}=casePlan;
 const base=(u,v,d)=>project(u,v,d);
 const floor=[base(-ww,0,0),base(ww,0,0),base(ww,0,dd),base(-ww,0,dd)],top=[
  base(-ww,h,0),base(ww,h,0),base(ww,h,dd),base(-ww,h,dd)];
 oval(p,285,267,70,8,'#20282073');
 poly(p,[floor[0],top[0],top[3],floor[3]],ramp(p,...top[0],...floor[3],['#343e3d','#485150','#363b38']));
 poly(p,[floor[3],floor[2],top[2],top[3]],ramp(p,...top[3],...floor[3],['#79827a','#555e58','#424b46']));
 for(const dx of [-45,43]){
  use(p,[base(dx,h-1,dd+.02),base(dx,2.2,dd+.02)],'#313e3e');
  use(p,[base(dx+1.8,h-2,dd+.02),base(dx+1.8,2.2,dd+.02)],'#a0a79a78');
  for(const y of [3,11])oval(p,...base(dx+1,y,dd+.1),.9,.8,'#939588');
 }
 poly(p,top,'#293632');
 const felt=[base(-ww+3,h-.5,3),base(ww-3,h-.5,3),base(ww-3,h-.5,dd-3),base(-ww+3,h-.5,dd-3)];
 poly(p,felt,ramp(p,...felt[0],...felt[3],['#4a5b58','#4d605c','#3f514e']));
 for(const x of [-17,21])use(p,[base(x,h+.15,1),base(x,h+.15,dd-1)],'#8d958795');
 for(const [x,z,scale,angle]of [[-36,31,.63,-.19],[2,20,.52,-.82],[38,31,.74,.55]]){
  const a=base(x,h, z);oval(p,...a,7,3.1,'#222f2e82');shell(p,a[0],a[1],scale,angle);
  const [u,v]=base(x,h,dd-6);rect(p,u-4,v-1.0,8,1.4,'#adaf9e8a');
 }
 for(const [a,b]of [[top[0],top[3]],[top[3],top[2]],[top[1],top[2]]])use(p,[a,b],'#abb1a16f');
 const lid=(x,z)=>caseLid(x,z,s.angle);
 const lift=[lid(-ww,0),lid(ww,0),lid(ww,dd),lid(-ww,dd)];
 const underside=s.angle>Math.atan(.4);
 poly(p,lift,ramp(p,...lift[0],...lift[3],underside?['#424e49','#68746c','#383f3c']:['#666f65','#7e887d','#4f5b55']));
 const ins=[lid(-ww+3,3),lid(ww-3,3),lid(ww-3,dd-3),lid(-ww+3,dd-3)];
 poly(p,ins,ramp(p,...ins[0],...ins[3],underside?['#344542','#435751','#53655c']:['#56645c','#738076','#5e6e62']));
 for(let i=0,r=seed(98);i<56;i++){
  const x=(r()-.5)*100,z=5+38*r(),a=lid(x,z),b=lid(x+2+r()*6,z+.30);
  use(p,[a,b],i%4?'#1e2a2a3b':'#a7a9994a');
 }
 for(const [a,b] of [[lift[0],lift[1]],[lift[1],lift[2]],[lift[3],lift[2]],[lift[0],lift[3]]])use(p,[a,b],'#a3ac9eac');
 for(const x of [-39,41])use(p,[base(x,h+.1,-1),base(x+7,h+.1,-1)],'#a8a491');
 const [x,y]=s.grip;
 use(p,[[x-5.5,y+.65],[x-4.4,y-.9],[x+4.6,y-.9],[x+5.4,y+.65]],'#aba892');
}
function fingers(p,[x,y],hand,grasp){
 p.save();p.translate(x,y);
 if(hand==='left')p.scale(-1,1);
 const u=grasp?1:.24;
 path(p,'M-10 -4Q-6 -8 -2 -7L5 -5Q9 -6 11 -1L12 1Q10 3 8 3L6 2 7 5 3 6 1 5 -2 6Q-4 6 -5 3L-10 0Z',
  ramp(p,-7,-7,10,6,['#956e5d','#c79679','#a57662','#6f544f']),'#695045',.65);
 for(let i=0;i<3;i++){
  const a=1+i*2.2,b=-2+.43*i;
  use(p,[[a,b],[a+1.1,1.9+u*.83],[a+.65,3.7]],'#6d514d');
 }
 use(p,[[-6,-4],[-2,-4],[2,-2]],'#e1b296ac');use(p,[[6,-3],[8,-3],[10,-1]],'#dab09678');
 p.restore();
}

export function drawEliHead(canvas,degrees,{seconds=1.92,blink,clay=false}={}){
 const p=canvas.getContext('2d'),z=Math.min(canvas.width,canvas.height)/128,s=eliSample(seconds,{yaw:degrees});
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);p.translate(canvas.width*.5,canvas.height*.54);p.scale(z,z);
 sculpt(p,0,0,{...s.expression,blink:blink??s.expression.blink,lampY:146,clay});
 p.restore();return s;
}
export function drawEli(canvas,seconds,{yaw,scene=true}={}){
 const p=canvas.getContext('2d'),z=Math.min(canvas.width/W,canvas.height/H),s=eliSample(seconds,{yaw});
 const [sx,sy]=s.shoulder;
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate((canvas.width-W*z)/2,(canvas.height-H*z)/2);p.scale(z,z);
 if(scene)room(p);
 coat(p,s);neckcloth(p,s);
 p.save();p.translate(...s.head);p.scale(.86,.86);
 sculpt(p,0,0,{...s.expression,lampY:146});p.restore();
 table(p);
 shapedArm(p,[sx-46,sy+3],[sx-58,216],off(s.left,[.95,-.15],-5),false);
 shapedArm(p,[sx+46,sy+3],[sx+100,190],off(s.right,[.27,.97],-5.5),true);
 caseDraw(p,s);
 fingers(p,s.left,'left',true);fingers(p,s.right,'right',s.engaged);
 p.restore();return s;
}
