import {oval,rect,ramp,stroke,seed,path} from './paint.js';

import {ease} from './timeline.js';
const mix=(a,b,u)=>a+(b-a)*u;

// The cane goes ahead of the weaker right leg. The left leg steps through;
// the right follows after a short delay, with less clearance and less roll.
export function walk(t,{from,to,duration,steps,strideWidth=23}) {
  const u=Math.max(0,Math.min(steps,t/duration*steps));
  const n=Math.min(Math.floor(u),steps-1),f=u-n,right=n%2===0;
  const span=(to-from)/steps;
  const start=side=>from+side*strideWidth*.65;
  const mark=(i,side)=>{
    if(i<0)return start(side);
    if(i>=steps-2)return to+(i===steps-1?1:-1)*strideWidth*.78;
    return from+span*(i+(side>0?.87:1.03));
  };
  const phase=right?ease(f,.29,.94):ease(f,.04,.83);
  const feet=[-1,1].map((side,i)=>{
    const moving=i===(right?1:0);
    const x=moving?mix(mark(n-2,side),mark(n,side),phase):mark(n-1,side);
    const floor=472+side*5;
    const sweep=moving?Math.sin(phase*Math.PI):0;
    const lift=(right?9:16)*sweep;
    const roll=sweep*(.55-phase)*(right?.18:.35);
    return {x,y:floor-lift,floor,roll,lift};
  });
  // The torso continues to move through double support; slow down to settle.
  const travel=u+.38*(1-ease(u,0,1))-.38*ease(u,steps-1,steps);
  const weight=Math.sin(f*Math.PI)**2;
  const x=from+span*(travel-.38)*steps/(steps-.76)+(right?-3:2)*weight;
  const y=191+(right?1:-4)*weight+2*Math.sin(Math.PI*u)**2;
  // Fixed world-space plants. Transfer the stick only with both boots grounded.
  const cycle=Math.min(Math.floor((steps-1)/2),Math.floor((u+.14)/2))*2;
  const lift=ease(u,Math.max(0,cycle-.14),cycle+.29);
  const plant=i=>from-76+Math.max(0,Math.min(steps,i+.98))*span;
  const cane=mix(plant(cycle-2),plant(cycle),lift);
  const caneY=482-13*Math.sin(Math.PI*lift);
  const gripX=x-56+.24*(cane-x+76);
  const gripY=caneY-Math.sqrt(230*230-(gripX-cane)**2);
  return {x,y,feet,cane,caneY,gripX,gripY};
}

export function boards(p) {
  const r=seed(536);
  rect(p,0,361,960,179,ramp(p,0,361,0,540,['#0b0c13','#30252b','#110d16']));
  for(let i=0;i<4400;i++){
    const x=r()*960,y=362+r()*178;
    rect(p,x,y,2+r()*28,1,x>560?'#ff9d4125':'#809cb424');
  }
  for(let x=-60;x<1170;x+=79)stroke(p,[[x,361],[x*1.6-270,540]],'#0c0d14',3);
  for(const y of [370,401,468,522])stroke(p,[[0,y],[960,y]],'#100d1495',2);
}

export function legs(p,{x,y,feet,cane,caneY,gripX,gripY}) {
  p.save();
  oval(p,x,472,94,14,'#0a09127d');
  const r=seed(875);
  for(const [i,foot] of feet.entries()) {
    const hip=x+(i?20:-20),bottom=[foot.x,foot.y-14];
    // Solve the projected knee between hip and ankle. The small lateral offset
    // is the visible fraction of the forward bend from this rear viewing angle.
    const dx=foot.x-hip,dy=bottom[1]-y-109;
    const bend=Math.sqrt(Math.max(0,84**2-(dx*dx+dy*dy)/4))*(i?.43:.57);
    const joint=[hip+dx*.5+bend,y+109+dy*.5-dx*bend/dy];
    oval(p,foot.x+6,foot.floor+1,30+foot.lift*.4,4+foot.lift*.2,'#0d0b1387');
    if(foot.lift<5)oval(p,foot.x+8,foot.floor,27,2.3,'#090a12e0');
    p.lineCap='round';
    for(const [a,b,w] of [[[hip,y+109],joint,41],[joint,bottom,33]]) {
      p.save();p.translate(...a);
      const h=Math.hypot(b[0]-a[0],b[1]-a[1]);
      p.rotate(Math.atan2(a[0]-b[0],b[1]-a[1]));
      stroke(p,[[0,0],[0,h]],'#100f16',w+4);
      stroke(p,[[0,0],[0,h]],ramp(p,-w/2,0,w/2,0,['#354051','#211f2a','#14121a','#50403a']),w);
      for(let j=0;j<210;j++)rect(p,w*(r()-.5),h*r(),1,1+r()*2,j%3?'#130d14ab':'#ac8f7652');
      for(let j=1;j<6;j++){
        const v=j/6*h;
        stroke(p,[[-13,v-3],[6*r(),v+6*r()],[w*.41,v-5]],'#8d6a5449',2);
      }
      p.restore();
    }
    p.save();p.translate(...bottom);p.rotate(foot.roll);
    path(p,'M-17 -39L15 -39 13 -12 16 -5 25 0Q37 0 38 12L-16 14Z',ramp(p,-17,2,29,0,['#49404a','#17131a','#2c2020','#72432d']),'#10101a',2);
    for(let j=0;j<80;j++)rect(p,r()*28-14,r()*34-32,1+r()*3,1,j%3?'#120f13b4':'#c2855e55');
    stroke(p,[[-16,11],[16,11],[37,10]],'#090a0f',5);
    stroke(p,[[-13,-34],[10,-33],[15,-35]],'#976744',2);
    stroke(p,[[-14,-10],[-4,-6],[10,-8],[15,-6]],'#493037',2);
    stroke(p,[[20,-1],[30,2],[33,4]],'#b1794b',1.5);
    p.restore();
  }
  const down=caneY>480;
  oval(p,cane+2,482,down?9:13,down?2.4:4,down?'#080912eb':'#0f0c1980');
  stroke(p,[[gripX,gripY],[cane,caneY-3]],'#1a1015',9);
  stroke(p,[[gripX-1,gripY],[cane-1,caneY-4]],'#925334',5);
  stroke(p,[[gripX-3,gripY+9],[cane-3,caneY-12]],'#d48a4d',1.4);
  rect(p,cane-4,caneY-7,8,7,'#231d22');
  rect(p,cane-3,caneY-7,6,2,'#a97e55');
  p.restore();
}
