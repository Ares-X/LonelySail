import {ease} from './timeline.js';
import {seed,path,stroke,ramp} from './paint.js';
import {wave,ash,rim} from './wave.js';

// Head space. The leading edge of the cheek is the occluding contour.
// The far orbit leaves the outline before the nose reaches full profile.
export function projection(yaw,chin=0) {
  const side=1-ease(yaw,.46,1);
  const rear=1-ease(yaw,0,.57);
  return {side,rear,far:ease(yaw,.58,.977),ear:37-32*side-54*rear+4*chin,
    nose:-34-27*side+24*rear+13*chin,centre:-23*side+14*rear+10*chin,temple:25-25*side-58*rear+5*chin};
}

export function ear(p,x,visibility) {
  if(visibility<=0)return;
  p.save();p.translate(x,-1);p.scale(visibility,1);
  path(p,'M-9 -3C-5 -14 10 -15 9 -4Q8 10 -1 19Q-8 23 -9 12Z',
    ramp(p,-10,-4,8,10,['#47262c','#c97b56','#8d4a3b','#452731']),'#331f29',1.5);
  path(p,'M-6 4Q-3 -9 5 -7L4 1 -3 11 -4 4Z','#552833');
  stroke(p,[[-6,0],[-2,-6],[3,-9],[7,-6],[6,0]],'#eaa379',1.3);
  stroke(p,[[-6,14],[-1,10],[1,4]],'#a4654b',1.4);
  p.restore();
}

// Roots travel with the temple. Independent random streams keep a curl's
// highlights stable when a neighbouring curve changes length.
function lock(p,i,q,width,palette,light) {
  wave(p,seed(i+3401),q,width,palette,light);
  const [a,b,c,d,e,f,g,h]=q;
  p.beginPath();p.moveTo(a,b);p.bezierCurveTo(c,d-width*.9,e,f-width*.89,g,h);
  p.strokeStyle=palette[5]+'94';p.lineWidth=.88;p.stroke();
}
export function hair(p,{ear:x,rear,side,temple}) {
  const r=seed(387);
  const n=temple;
  path(p,'M'+n+' -28Q'+(n-5)+' 3 '+(n+5)+' 25L'+(n+8)+' 40Q50 56 55 6Q62 -55 10 -62L-25 -51Z','#302634');
  for(let i=0;i<34;i++){
    const v=(i+r()*.7)/34,u=n+(51-n)*v,y=-39+r()*24;
    const end=30+19*r()-22*v*v+rear*7;
    const d=(r()-.32)*25;
    lock(p,i,[u*.81,y,u+21-d,y+21,u-17+d,end-7,u+d*.67,end],2.1+r()*3.2,v<.2?rim:ash,-.9);
  }
  for(let i=0;i<24;i++) {
    const u=n+(50-n)*r(), v=-21+r()*40, w=r()*14-5;
    lock(p,350+i,[u-8,v-15,u+w+13,v,u-14+w,v+12,u+6,v+14+r()*9],r()*4+1.1,i%4?ash:rim,-.31);
  }
  ear(p,x,1-rear*.91);
  const roots=[
    [-45,-9,-56,-33,-43,-58,-23,-58],[-53,-11,-62,-39,-34,-63,-24,-54],
    [-43,-20,-43,-62,-14,-56,-9,-48],[-41,-28,-44,-49,-20,-72,0,-57],
    [-31,-33,-28,-57,-6,-66,12,-54],[-13,-41,1,-76,30,-66,37,-49],
    [-21,-45,-5,-53,1,-72,21,-64],[-8,-47,11,-61,30,-51,41,-28],
    [3,-44,18,-63,34,-29,52,-38],[11,-44,20,-56,40,-12,55,-24],
    [16,-44,39,-44,35,-12,55,-15],[16,-38,18,-20,50,-20,58,-11],
    [10,-39,23,-26,12,-14,27,-3],[17,-39,26,-26,19,-14,24,3],
    [29,-31,38,-6,51,-15,63,3],[49,-14,68,5,46,17,60,23],
    [-13,-51,-26,-73,-47,-47,-54,-53],[-12,-51,6,-64,10,-72,19,-68],
    [-29,-48,-60,-48,-42,-18,-59,-13],[-21,-45,-39,-41,-24,-33,-38,-29],
    [-8,-46,-24,-61,-17,-38,-28,-37],[18,-50,37,-59,48,-41,51,-30],
    [-43,-28,-56,-12,-62,-16,-61,-6],[-44,-31,-46,-48,-58,-26,-68,-31],
    [22,-55,38,-70,39,-46,56,-44],[50,-25,68,-7,60,1,68,4]];
  for(let i=0;i<roots.length;i++){
    const curve=roots[i],left=curve[0]<-14;
    for(let k=0;k<3;k++){
      const q=curve.map((a,j)=>{
        const shift=(i===12||i===13)?(temple-25):-(1-Math.min(1,Math.abs(a)/52))*(side*16+rear*11);
        return a+(j%2===0?shift:0)+(r()-.5)*(k===0?2:9);
      });
      lock(p,100+i*3+k,q,(i<16?1:.52)*(k===0?5.5:1.24),left?rim:ash,k===1?1.02:-.18);
    }
  }
  for(let i=0;i<17;i++) {
    const u=r()*86-42,v=-63+.009*u*u;
    const wind=u<0?-1:1;
    p.beginPath();p.moveTo(u,v+7);
    p.bezierCurveTo(u+wind*8,v-9,u+wind*23,v-6+r()*10,u+wind*19,v+3+r()*10);
    p.strokeStyle=i%3===0?'#bbe0ff7a':'#bfa59184';p.lineWidth=.82;p.stroke();
  }
}
