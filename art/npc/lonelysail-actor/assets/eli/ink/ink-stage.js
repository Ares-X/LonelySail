import {drawEli,drawEliHead,eliSample,project,room,coat,neckcloth,table,shapedArm,fingers,duration as caseDuration,action as caseAction} from '#eli-v2';
import {sculpt} from '#eli-sculpt';
import {oval,path,poly,ramp,stroke} from '#actor-paint';
import {inkSample,inkReleaseSample,paperAt,paper,well,pen,duration,marks,authorScore} from './ink-pose.mjs';
export {inkSample,duration,marks,authorScore,drawEli,drawEliHead};
export const caseActor={eliSample,drawEli,duration:caseDuration,action:caseAction};
const W=440,H=332;
const p2=p=>project(...p);
const qs=pt=>pt.map(v=>v.toFixed(2)).join(' ');
const clock=(t,a,b)=>{const u=Math.max(0,Math.min(1,(t-a)/(b-a)));return u*u*(3-2*u);};
const makeArc=(r,y,a=0,b=2*Math.PI)=>Array.from({length:25},(_,i)=>{
 const u=a+(b-a)*i/24;return project(well.x+r*Math.cos(u),y,well.z+r*Math.sin(u));});
const fillPath=(points)=>'M'+points.map(qs).join('L')+'Z';
function sheet(p,trace){
 const corners=[[0,0],[paper.width,0],[paper.width,paper.depth],[0,paper.depth]];
 const a=corners.map(([u,v])=>p2(paperAt(u,v))),under=a.map(([x,y])=>[x+.6,y+1]);
 poly(p,under,'#302b25');
 const fa=p2(paperAt(0,10)),fb=p2(paperAt(paper.width,paper.depth));
 path(p,fillPath(a),ramp(p,...fa,...fb,['#c5b89d','#a79c86','#aba18b']),'#68604e',.58);
 const edge=p2(paperAt(paper.width-1.1,paper.depth-1)),fedge=p2(paperAt(2,paper.depth-1));
 stroke(p,[fedge,edge],'#dad0af99',.60);
 if(trace.length){
  p.save();p.clip(new Path2D(fillPath(a)));
  const q=trace.map(p2);
  if(q.length>1){
   stroke(p,q,'#5d4734',1.35);
   stroke(p,q,'#493522',.64);
  }else oval(p,...q[0],.43,.40,'#523c2c');
  p.restore();
 }
}
function bottle(p,inkPresent){
 const base=makeArc(well.foot,0),shoulder=makeArc(8.55,9.8),neck=makeArc(well.neck,well.rim);
 const center=project(well.x,0,well.z);
 oval(p,center[0]+4,center[1]+1,13.4,4.1,'#2a29228f');
 const rr=neck[0],rl=neck[12],sr=shoulder[0],sl=shoulder[12];
 path(p,'M'+qs(rl)+'Q'+qs(sl.map((v,i)=>v+(i===0?-.9:-2)))+' '+qs(sl)+'L'+qs(base[12])+
   'L'+base.slice(0,13).reverse().map(qs).join('L')+'L'+qs(sr)+'Q'+qs(sr.map((v,i)=>v+(i===0?1:-6)))+' '+qs(rr)+'Z',
  ramp(p,rl[0],rl[1],rr[0]+3,rr[1]+8,['#333b39','#55615b','#303c36','#263430']),'#252a27',.75);
 const rail=makeArc(well.neck,well.rim);
 poly(p,rail,'#778278');
 poly(p,makeArc(well.mouth+.3,well.rim),'#292c27');
 if(inkPresent){
  p.save();p.clip(new Path2D(fillPath(makeArc(well.mouth+.3,well.rim))));
  poly(p,makeArc(well.mouth-.33,well.ink),'#3c3021');p.restore();
 }
 stroke(p,[sl,project(well.x-7.7,3.5,well.z+4.0)],'#87938c9d',.77);
 stroke(p,[project(well.x+7.2,6.3,well.z+3.4),project(well.x+5.5,2.7,well.z+5.82)],'#244135',.69);
}
function clipBottleLip(p){
 // Keep the existing lip pixels. Only the part of the nib behind the
 // near half of this same opening is hidden as the pen enters the well.
 const inner=makeArc(well.mouth+.3,well.rim,0,Math.PI),outer=makeArc(well.neck,well.rim,0,Math.PI);
 const visible=new Path2D();visible.rect(0,0,W,H);
 visible.addPath(new Path2D(fillPath([...outer,...inner.reverse()])));
 p.clip(visible,'evenodd');
}
function drawPen(p,s){
 p.save();
 if(s.touch.withinMouth)clipBottleLip(p);
 const u=p2(s.tip),b=p2(s.tail),shaft=[b[0]-u[0],b[1]-u[1]];
 const d=Math.hypot(...shaft),v=shaft.map(x=>x/d),n=[-v[1],v[0]];
 const at=(dist,r=0)=>[u[0]+v[0]*dist+n[0]*r,u[1]+v[1]*dist+n[1]*r];
 const nib=d*pen.tipMetal/pen.length;
 path(p,fillPath([at(nib,.99),at(d,.90),at(d,-.9),at(nib,-.99)]),'#81664a','#484130',.53);
 stroke(p,[at(nib+.65,.56),at(d-1.5,.56)],'#b09775',.57);
 path(p,fillPath([u,at(nib*.63,1.2),at(nib,1.09),at(nib,-1.09),at(nib*.47,-1.05)]),'#a8aba1','#394340',.52);
 if(s.inkLoaded)stroke(p,[u,at(nib*.37)],'#5a422e',.65);
 p.restore();
}
function writingHand(p,grip,baseWrist){
 // Keep the V2 glove-free hand shape and colours. Rotate it to the
 // writing wrist, then close the local thumb/index silhouette across
 // the drawn shaft at the measured grip. Layered 2D, not finger IK.
 p.save();p.translate(...grip);p.rotate(-.26);p.scale(.66,.75);fingers(p,[1.4,-.7],'right',true);p.restore();
 path(p,'M'+qs([grip[0]-4.8,grip[1]+1.8])+'Q'+qs([grip[0]-2.1,grip[1]-1.2])+' '+qs([grip[0]+.1,grip[1]+.4])+
  'Q'+qs([grip[0]+2.2,grip[1]+2.2])+' '+qs([grip[0]+5.8,grip[1]-.2])+'Q'+qs([baseWrist[0]-1,baseWrist[1]+3.5])+' '+qs([grip[0]-2.0,grip[1]+3.3])+'Z',
  '#ad8068','#624c43',.45);
}
export function drawEliInk(canvas,t,{inkPresent=true,...view}={}){
 return paintInk(canvas,inkSample(t,{inkPresent}),view);
}
export function drawEliInkRelease(canvas,stoppedAt,elapsed,{inkPresent=true,...view}={}){
 return paintInk(canvas,inkReleaseSample(stoppedAt,elapsed,{inkPresent}),view);
}
function paintInk(canvas,m,{yaw,scene=true}){
 const focus=clock(m.t,.04,.41)*(1-clock(m.t,3.26,duration));
 const follow=clock(m.t,1.00,1.49),s=eliSample(.28+1.6*focus,{yaw:yaw??(14-19*follow)});
 s.expression.gaze=.50+.92*(1-follow);s.expression.gazeY=.85+.91*focus;
 const c=canvas.getContext('2d'),z=Math.min(canvas.width/W,canvas.height/H),[sx,sy]=s.shoulder;
 const holder=p2(m.brace),grip=p2(m.grip),wrist=p2(m.wrist);
 c.save();c.resetTransform();c.clearRect(0,0,canvas.width,canvas.height);
 c.translate((canvas.width-W*z)/2,(canvas.height-H*z)/2);c.scale(z,z);
 if(scene)room(c);coat(c,s);neckcloth(c,s);
 c.save();c.translate(...s.head);c.scale(.86,.86);sculpt(c,0,0,{...s.expression,lampY:146});c.restore();
 table(c);sheet(c,m.trace);bottle(c,m.inkPresent);
 shapedArm(c,[sx-46,sy+3],[sx-57,215],[holder[0]-3.8,holder[1]-3.5],false);
 shapedArm(c,[sx+46,sy+3],[sx+105-20*follow,192+18*follow],wrist,true);
 fingers(c,holder,'left',true);drawPen(c,m);
 writingHand(c,grip,wrist);
 c.restore();return m;
}
