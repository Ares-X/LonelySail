import {path,ramp,seed} from './paint.js';
import {lock,rim,ash} from './wave.js';
import {ease} from './timeline.js';

// Project strand junctions in the rotating skull's local coordinates.
// The ends loosen at the silhouette instead of following the jaw.
let layer;
const silver=['#1b1920','#29232a','#40323a','#57474a','#766667','#a49389','#b3b3b4'];
export function locks(out,yaw,pitch,roll,multi=false) {
 // Composite the occluding locks as a group. Per-strand alpha would turn
 // dozens of overlapping hairs opaque at the first few degrees of a turn.
 if(!layer){
   const c=document.createElement('canvas');c.width=out.canvas.width;c.height=out.canvas.height;
   layer=c.getContext('2d');
 }
 let p=layer;
 p.resetTransform();p.clearRect(0,0,p.canvas.width,p.canvas.height);
 p.setTransform(out.getTransform());
 const side=yaw<0?-1:1,angle=Math.abs(yaw),c=Math.cos(angle),s=Math.sin(angle);
 const point=(x,y,z)=>[x*c+z*s,y*Math.cos(pitch)+(z*c-x*s)*Math.sin(pitch)];
 const r=seed(596);
 p.save();p.rotate(roll);p.scale(side,1);
 const visibility=multi?0:ease(angle,.03,.82);
 const cool=silver;
 if(visibility>0){
   p.save();p.globalAlpha=.87;
   const e=point(-40,4,6),v=e[0],b=e[1];
   const tuft=(key,a,h,k,l,w,pal,shade)=>{
     const q=[...point(...a),...point(...h),...point(...k),...point(...l)];
     const b=r()-.5;
     q[0]+=b*6;q[1]+=b*4;q[2]+=b*24;q[3]+=r()*16-8;q[4]-=b*12;q[5]+=b*14;
     q[6]+=r()*10-5;q[7]+=r()*10-5;
     lock(p,key,q,w*.83,pal,shade+b*.91);
     const strand=q.map((u,k)=>u+(r()-.5)*(k<2?4:13));
     lock(p,key+5577,strand,.42+r()*.65,pal,shade+r()*1.52);
   };
   // The nape lies behind the ear. Interleave long curls, shadows and loose silver hairs.
   for(let i=0;i<88;i++) {
     const u=r(),a=(u-.06)*1.75,h=-30-r()*19,dx=-43*Math.cos(a),dz=10-57*Math.sin(a);
     const t=13+r()*19+Math.sin(a*3)*6;
     const k=r()*15-7;
     tuft(2301+i,[dx*.66,h,dz*.62],[dx*1.34,h+28,dz*1.18-k],[dx*1.12,t-15,dz+k],[dx*.83,t,dz+3+k],1.8+r()*3.8,cool,-.76+.4*Math.sin(i));
   }
   // Warm crescent of the helix, partly hidden behind the temporal locks.
   p.save();p.translate(v,b);p.scale(.48+.33*s,.87);p.rotate(-.17);
   path(p,'M-11 -5Q-10 -17 -1 -16Q11 -15 9 -4Q8 6 2 14Q-5 20 -7 10Z',ramp(p,-9,-2,9,4,['#372027','#8a4e36','#9f5739','#4d2821']),'#321b21',1.5);
   path(p,'M-7 -2Q-4 -13 3 -10Q8 -7 3 0L-2 0L0 6L-4 10Z','#412024');
   path(p,'M-8 -1Q-7 -14 2 -13Q9 -11 7 -4M3 -8Q-3 -4 -3 1',null,'#ca8161',1.3);
   path(p,'M-2 12Q4 8 6 1',null,'#d291628f',.9);p.restore();
   // Short temporal curls turn away at the upper ear, exposing the lobe.
   for(let i=0;i<31;i++){
     const w=r()*7-4,dz=14+r()*7;
     tuft(i+1291,[-32,-31,dz],[-49,-13,dz+w],[-35,-1,dz+6],[-37+w,6+r()*10,14+r()*5],1+r()*1.3,ash,-.26);
   }
   for(let i=0;i<54;i++) {
     const a=r()*1.77-.34;
     const x=-41*Math.cos(a),z=-44*Math.sin(a),d=r()*22-6;
     tuft(356+i,[x*.32,-58+r()*13,29+z*.44],[x-11,-62+r()*16,z+23],[x-15,-31+d,z-4],[x-2,-21+r()*13,z-10+d*.42],1+r()*2.75,cool,-.28);
   }
   // Break the large swept silhouette into overlapping, backlit curls.
   for(let i=0;i<44;i++){
     const w=r(),z=16-52*w,y=-31+34*r(),x=-44+14*w;
     const curl=6+r()*9;
     tuft(5772+i,[x+10,y-23,z+12],[x-15,y-5,z+curl],[x+7,y-4,z-curl*1.64],[x-3,y+5+r()*8,z-3],.55+r()*1.64,cool,.12-.85*w);
   }
   p.restore();
   p.save();p.globalAlpha=.9;
   // Sideburns overlap the hinge of the jaw. Beard roots follow the jaw
   // rather than the screen, with shorter locks near the cheekbone.
   for(let i=0;i<86;i++){
     const f=r(),u=r(),x=-36+13*f+u*5,y=12+f*21+8*u,z=10+f*16+5*r();
     const l=6+r()*10,bend=5+r()*6;
     tuft(2401+i,[x,y,z],[x-3,y+6,z+bend],[x+2,y+8,z-bend*.81],[x+6,y+l,z+1],.9+r()*1.32,ash,-.64+f*.82);
   }
   p.restore();
 }
 p.restore();
 // Fine tufts extend past the crown, catching the window on the right.
 out.save();out.resetTransform();out.globalAlpha=visibility;
 out.drawImage(p.canvas,0,0);out.restore();p=out;
 if(multi&&angle>.08){
   // Fine highlights around the silhouette, drawn on arcs of the skull.
   const rng=seed(9937);
   out.save();out.rotate(roll);
   const strength=ease(angle,.08,1.33);
   for(let j=0;j<136;j++){
     const sign=j%2?1:-1;
     const a=rng()*1.83-1.53;
     const u=Math.cos(a),v=Math.sin(a),jitter=3*rng();
     const width=(48+3*s*s+jitter)*sign,height=60+rng()*4;
     const x=width*u,y=height*v,arc=4+rng()*10;
     const move=2.6*Math.sin(angle*1.7+j);
     const sweep=sign*(arc+move);
     const radius=(j%3?7:12)*rng();
     const q=[x+v*sweep-4*sign*u,y-u*arc,x+radius*sign*u,y+radius*v,x+sign*(radius*u-arc*v),y+u*arc,x-v*sweep+move,y+arc*1.3*u];
     out.globalAlpha=strength*(.23+.49*rng())*(sign<0?1:ease(angle,2.34,2.98))*(1-ease(a,.06,.36));
     lock(out,3800+j,q,.26+.49*rng(),sign<0?ash:rim,.7);
   }
   out.restore();
 }
 const whiskers=seed(232);
 for(const dir of [-1,1]){
   const view=ease(-dir*yaw,-.12,.65),far=ease(dir*yaw,.04,.76);
   p.save();p.rotate(roll);p.globalAlpha=(.64+.3*view)*(1-far)*(1-ease(angle,.52,1.65));
   for(let i=0;i<96;i++){
     const f=whiskers(),u=whiskers();
     const y=26+f*23+u*6,x=dir*(24-13*f+whiskers()*3),z=16+13*f+whiskers()*11;
     const w=1+whiskers()*6,L=5+whiskers()*(11-6*f);
     const q=(a,b,c)=>{const [X,Y]=point(a*side,b,c);return [X*side,Y]};
     const line=[...q(x,y,z),...q(x+dir*w,y+6,z+6),...q(x-2*dir*w,y+L-4,z-4),...q(x-dir*1.2,y+L,z+2)];
     lock(p,i+8643,line,.27+whiskers()*.9,ash,-.86+1.48*f+whiskers()*.85);
   }
   p.restore();
 }
 const rand=seed(216);
 p.save();p.rotate(roll);
 const edge=[
  [-40,-28,-27,-68,1,-59,9,-66],[-12,-59,2,-78,13,-54,32,-58],
  [-24,-51,-53,-49,-36,-15,-59,-15],[-31,-36,-62,-39,-38,-7,-65,-9],
  [-29,-28,-46,-12,-63,-10,-58,5],[-35,-11,-56,-1,-52,7,-47,14],
  [17,-47,31,-69,40,-36,46,-35],[27,-39,42,-57,49,-15,53,-26],
  [37,-34,54,-33,43,-4,57,-11],[39,-11,58,-3,45,5,48,17]
 ];
 for(let j=0;j<edge.length;j++){
   p.globalAlpha=.83*(1-ease(j>=6?yaw:-yaw,.03,.73))*(1-ease(angle,.86,1.78));
   for(let i=0;i<3;i++){
     const a=edge[j].map((n,k)=>n+(rand()-.5)*(k<2?8:14));
     p.beginPath();p.moveTo(...a.slice(0,2));p.bezierCurveTo(...a.slice(2));
     p.lineWidth=.4+rand()*.52;
     p.strokeStyle=j<6?'#efb77c94':'#96bfea99';
     if(j<6&&yaw>.02){
       const t=ease(yaw,.02,.74);
       p.strokeStyle='rgba('+(239-74*t)+','+(183-17*t)+','+(124+56*t)+',.55)';
     }
     p.stroke();
   }
 }
 p.globalAlpha=1;
 for(const sign of [-1,1]){

   p.save();p.globalAlpha=1-ease(Math.abs(yaw),.02,.86);
   for(let i=0;i<14;i++){
     const x=sign*(37+rand()*8),y=-28+rand()*36,dx=sign*(8+rand()*8);
     lock(p,402+i,[x-2*sign,y-10,x+dx,y+6,x+dx*.1,y+11,x+dx,y+rand()*16],.33+rand()*.47,sign<0?ash:rim,.75);
   }
   p.restore();
 }
 for(let i=0;i<28;i++){
   const sign=i%2?-1:1;
   const shift=clampYaw(yaw);
   const x=sign*(19+rand()*6)+shift*21;
   const y=21+rand()*12,dx=sign*(1+rand()*4);
   p.globalAlpha=(1-Math.abs(shift)*.93)*.66;
   lock(p,4402+i,[x,y,x+dx,y+9,x+dx-3,y+5,x+dx-3,y+9+rand()*5],.31+rand()*.46,sign<0?ash:rim,.54);
 }
 p.restore();
}
function clampYaw(t){return Math.max(-1,Math.min(1,t))}
