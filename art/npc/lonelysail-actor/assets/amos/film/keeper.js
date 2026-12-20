import {sculpt} from './sculpt.js';
import {stroke,oval,ramp,path,seed,rect} from './paint.js';
import {overcoat,collar,turnCoat} from './coat.js';
import {bentSleeve} from './sleeve.js';
import {grip,carryHand} from './hands.js';
import {ease} from './timeline.js';
export {palm} from './hands.js';
const cloth=['#17141e','#3f3232','#63514a','#383038','#191922'];

export function joints(s) {
  const {turn,x,y,facing,hx,hy}=s;
  const side=-Math.cos(Math.PI*facing);
  const stick=s.stick||[x+side*121,257-24*turn];
  const shoulder=[x+side*100,y+52-8*turn],elbow=[x+side*132,y+109-21*turn];
  if(s.lift)return {stick,shoulder,elbow,working:s.lift.shoulder,hinge:s.lift.hinge};
  const working=[x-side*110+8*turn,y+70+7*turn];
  // Hand is constrained by the bowl. Bend the elbow beyond the line
  // between shoulder and wrist, never through the near edge of the cape.
  const high=1-ease(hy,201,304);
  const hinge=[working[0]*.67+hx*.33-side*(21+11*high)+turn*15+s.bend,
    working[1]*.46+hy*.54+22+high*21+27*turn];
  return {stick,shoulder,elbow,working,hinge};
}

function utensil(p,s,fire) {
  if(s.lift){
    if(!fire)return;
    const {x,y,angle}=s.iron??{x:684,y:242,angle:.307};
    stroke(p,[[721,290],[714,257],[703,252],[699,245]],'#100e15',8);
    stroke(p,[[720,290],[713,257],[702,252],[698,245]],'#87513c',1.7);
    p.save();p.translate(x,y);p.rotate(angle);
    stroke(p,[[-29,0],[110,0]],'#0f0b10',6);
    stroke(p,[[-26,-1],[110,-1]],'#c07b43',1.5);
    stroke(p,[[99,-1],[110,-1],[111,5]],'#ff9c40',3);
    stroke(p,[[-30,0],[18,0]],'#27171a',12);
    stroke(p,[[-30,-3],[18,-3]],'#8d4d2e',3);
    for(const i of [-29,16])stroke(p,[[i,-6],[i,6]],'#c48b52',2);
    p.restore();
    stroke(p,[[700,251],[711,257],[720,245]],'#130f15',4);
    stroke(p,[[704,253],[711,254],[720,244]],'#e4964d',1.4);
    return;
  }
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
    p.save();p.translate(x,y);p.scale(1-(s.lift?.24:.32)*turn,1);
    turnCoat(p,draw,s.facing,!!s.lift);p.restore();
  }
  if(!s.walk) {
    utensil(p,s,true);
    utensil(p,s,false);
  }
  bentSleeve(p,shoulder,elbow,stick,44,true);
  if(!s.walk) {
    const tip=s.stickTip??stick[0]-12-18*Math.sin(s.facing*2*Math.PI);
    const line=[[stick[0]-7,stick[1]],[tip,398]];
    stroke(p,line,'#241617',17);
    stroke(p,line,'#965531',12);
    stroke(p,line.map(([u,v])=>[u-4,v]),'#cf8c4d',2);
  }
  oval(p,stick[0]-8,stick[1]+3,25,10,'#784123');
  grip(p,...stick,s.back?-1:1);
  panel(overcoat);
  bentSleeve(p,working,hinge,wrist,48-6*(s.lookRight||0),false);
  panel(collar);
  // In a tight bend the wrist is in front of the upper sleeve. Trace a
  // separate tapered return fold along the forearm, anchored to the elbow.
  const a=Math.atan2(wrist[1]-hinge[1],wrist[0]-hinge[0]);
  p.save();p.translate(...wrist);p.rotate(a);
  const reach=(1-ease(s.hy,230,310))*(1-ease(s.lift?.weight||0,.03,.27));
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
  if(s.lift&&s.lift.weight>.2)carryHand(p,s);
  if(s.open<.5&&!s.lift) {
    p.save();p.translate(...wrist);p.rotate(-.6*s.open);
    p.scale(1-.13*s.open,1+.7*s.open);
    grip(p,0,0,-1);p.restore();
  }
  if(s.lookRight){
    p.save();p.translate(headX,y);p.globalAlpha=s.lookRight;
    path(p,'M-50 -45Q-30 -10 -73 8L-36 34 2 41 26 13 17 -23Z',ramp(p,-46,0,10,-8,['#211720','#53332c','#91492f','#321b1d']));
    // The outer wool roll lies over the mid-cowl, not the full shoulder.
    // Project that sewn span against the same rigid turn as the 3D neck.
    const yaw=s.modelYaw??(s.yaw<0?s.yaw*1.36:s.yaw*1.28);
    const turning=ease(yaw,.80,1.24);
    if(turning>0){
      const pitch=s.pitch??(.12*(1-s.snap)+.07*s.lookRight);
      const cy=Math.cos(yaw),sy=Math.sin(yaw),ca=Math.cos(s.tilt),sa=Math.sin(s.tilt);
      const sp=Math.sin(pitch),cp=Math.cos(pitch);
      const lateral=cy*ca+sy*sp*sa,depth=sy*ca-cy*sp*sa;
      // y=54 is the middle roll: follow the r/depth profile from sculpt.cjs.
      const rise=(54-38)/27,r=26+14*rise,d=24+12*rise;
      const rear=9*depth+54*cp*sa+Math.hypot(r*lateral,d*depth)+4;
      const stitch=6,flat=stitch+83;
      const width=Math.min(1,(stitch+rear)/flat);
      // Hold the neck-side stitch; all five worn stripes and their clip move together.
      p.translate(stitch,0);p.scale(1-(1-width)*turning,1);p.translate(-stitch,0);
    }
    path(p,'M-83 6Q-44 19 10 11L6 50Q-43 56 -83 6Z',ramp(p,-30,6,-25,52,['#1b1520','#36292a','#1c1822','#533c2c']));
    const rand=seed(611);
    p.clip(new Path2D('M-83 6Q-44 19 10 11L6 50Q-43 56 -83 6Z'));
    for(let j=0;j<5;j++) {
      const yy=10+j*5;
      path(p,'M-76 '+yy+' Q-40 '+(yy+13)+' 12 '+(yy-5),null,j%2?'#82614c85':'#0e0e15b5',3);
    }
    for(let i=0;i<740;i++){
      const x=rand()*94-80,y=rand()*39+11;
      rect(p,x,y,1+2*rand(),1+2*rand(),i%3?'#0e0c153d':'#b08c614b');
    }
    p.restore();
  }
  sculpt(p,headX,y-10-(s.neck||0),s);
  return a-Math.PI/2;
}
