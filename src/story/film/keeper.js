import {head} from './face.js';
import {stroke,oval,ramp} from './paint.js';
import {overcoat,collar,turnCoat} from './coat.js';
import {bentSleeve} from './sleeve.js';
import {grip} from './hands.js';
import {ease} from './timeline.js';
export {palm} from './hands.js';
const cloth=['#17141e','#3f3232','#63514a','#383038','#191922'];

export function joints(s) {
  const {turn,x,y,facing,hx,hy}=s;
  const side=-Math.cos(Math.PI*facing);
  const stick=s.stick||[x+side*121,257-24*turn];
  const shoulder=[x+side*100,y+52-8*turn],elbow=[x+side*132,y+109-21*turn];
  const working=[x-side*110+8*turn,y+70+7*turn];
  // Hand is constrained by the bowl. Bend the elbow beyond the line
  // between shoulder and wrist, never through the near edge of the cape.
  const high=1-ease(hy,201,304);
  const hinge=[working[0]*.67+hx*.33-side*(21+11*high)+turn*15+s.bend,
    working[1]*.46+hy*.54+22+high*21+27*turn];
  return {stick,shoulder,elbow,working,hinge};
}

function utensil(p,s,fire) {
  const parked=fire?(s.fire?s.open:1):s.pour?ease(s.t,...s.park):1;
  const u=s.hx+(717-s.hx)*parked,v=s.hy+(fire?319-s.hy:189-s.hy)*parked;
  const tx=s.tx+(791-s.tx)*parked,ty=s.ty+((fire?301:216)-s.ty)*parked;
  stroke(p,[[u-23,v-18],[tx,ty]],'#0e0c13',7);
  stroke(p,[[u-23,v-20],[tx,ty-2]],'#ba825f',2);
  if(fire)oval(p,tx,ty,6,3,'#ff903e');
  else {
    oval(p,tx,ty,18,9,'#4a2c27');
    oval(p,tx,ty-4,18,5,'#d87f38');
    oval(p,tx,ty-5,16,4,'#8c4221');
  }
}

// The cane hand passes behind the rib cage. The carrying arm stays nearest.
export function keeper(p,s) {
  const {turn,headX,x,y}=s;
  const {stick,shoulder,elbow,working,hinge}=joints(s);
  const wrist=[s.hx,s.hy];
  function panel(draw) {
    p.save();p.translate(x,y);p.scale(1-.32*turn,1);
    turnCoat(p,draw,s.facing);p.restore();
  }
  if(!s.walk) {
    utensil(p,s,true);
    utensil(p,s,false);
  }
  bentSleeve(p,shoulder,elbow,stick,44,true);
  if(!s.walk) {
    const tip=stick[0]-12-18*Math.sin(s.facing*2*Math.PI);
    const line=[[stick[0]-7,stick[1]],[tip,398]];
    stroke(p,line,'#241617',17);
    stroke(p,line,'#965531',12);
    stroke(p,line.map(([u,v])=>[u-4,v]),'#cf8c4d',2);
  }
  oval(p,stick[0]-8,stick[1]+3,25,10,'#784123');
  grip(p,...stick,s.back?-1:1);
  panel(overcoat);
  bentSleeve(p,working,hinge,wrist,48,false);
  panel(collar);
  // In a tight bend the wrist is in front of the upper sleeve. Trace a
  // separate tapered return fold along the forearm, anchored to the elbow.
  const a=Math.atan2(wrist[1]-hinge[1],wrist[0]-hinge[0]);
  p.save();p.translate(...wrist);p.rotate(a);
  const reach=1-ease(s.hy,230,310);
  if(reach>0) {
    const length=Math.hypot(s.hx-hinge[0],s.hy-hinge[1])*reach;
    p.save();p.translate(-9,0);p.scale((length+4)/70,reach);
    oval(p,-31,0,48,32,ramp(p,0,-33,0,33,['#15141c','#42332c','#775137','#54331d','#201820']));
    for(let k=0;k<8;k++){
      const edge=-62+8*k;
      const fold=[[edge,-26],[edge+4,-17],[edge+6,-14],[edge+10,-4],[edge+7,14],[edge+4,23]];
      stroke(p,fold,k%2?'#1b15208c':'#281e18',k%3===1?5:2);
      for(let i=1;i<18;i++){
        const v=i*2.6-25;
        stroke(p,[[edge+10-v*v*.012,v],[edge+8-v*v*.012,v+1]],i%4?'#ab692791':'#ffc26e99',1.8);
      }
    }
    p.restore();
  }
  oval(p,-12,0,16,26,ramp(p,0,-32,0,32,cloth));
  for(let j=-17;j<1;j+=4)stroke(p,[[j,-27],[j+4,-5],[j-1,24]],'#a78b763d',2);
  p.restore();
  if(s.open<.5) {
    p.save();p.translate(...wrist);p.rotate(-.6*s.open);
    p.scale(1-.13*s.open,1+.7*s.open);
    grip(p,0,0,-1);p.restore();
  }
  head(p,headX,y-10,s);
  return a-Math.PI/2;
}
