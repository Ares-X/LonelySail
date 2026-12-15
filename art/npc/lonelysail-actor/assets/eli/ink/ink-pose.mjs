// Independent local time study. XYZ is the V2 desk's project() space:
// X across the desk, Y upward from its top, Z toward the observer.
export const duration=3.96;
export const marks=Object.freeze({overWell:.34,atRim:.56,firstInk:.68,inkHold:.83,
 clearRim:1.04,overPaper:1.52,hover:1.82,firstPaper:2.06,draw:2.16,endDraw:2.91,clearPaper:3.28,settled:duration});
// Each prop uses a single local support plane, for both contact and paint.
export const paper=Object.freeze({origin:Object.freeze([-63,1.2,14]),
 u:Object.freeze([1,0,-.105]),v:Object.freeze([.14,0,1]),width:67,depth:51});
export const well=Object.freeze({x:58,z:24,bottom:0,rim:19.2,ink:17.2,
 mouth:4.4,neck:6.0,foot:10.3});
export const pen=Object.freeze({gripDistance:14.2,tipMetal:5.9,length:42,radius:.72});
export const paperAt=(u,v,h=0)=>paper.origin.map((x,i)=>i===1?x+h:x+u*paper.u[i]+v*paper.v[i]);
const paperCenter=p=>{const x=p[0]-paper.origin[0],z=p[2]-paper.origin[2];
 const det=1-paper.u[2]*paper.v[0];
 return [(x-z*paper.v[0])/det,(-x*paper.u[2]+z)/det];};
const finite=t=>{if(!Number.isFinite(t))throw Error('Ink-study time must be finite');return t;};
const unit=t=>Math.max(0,Math.min(1,t));
const smooth=(t,a,b)=>{const u=unit((t-a)/(b-a));return u*u*u*(10-15*u+6*u*u);};
const mix=(a,b,v)=>v===0?a.slice():v===1?b.slice():a.map((x,i)=>x+(b[i]-x)*v);
const wp=(y)=>[well.x,y,well.z];
const paperStart=paperAt(27,30.8),up=paperAt(27,30.8,18.8),hover=paperAt(27,30.8,5.65);
const inkLevels=Object.freeze([0,marks.overWell,marks.atRim,marks.firstInk,marks.inkHold,marks.clearRim,1.22]);
const dipY=Object.freeze([36,34.2,well.rim,well.ink,well.ink,27.2,34.3]);
const elbowLeft=[-115,216,-3];
function track(t,times,values){
 for(let i=1;i<times.length;i++)if(t<=times[i])return values[i-1]+(values[i]-values[i-1])*smooth(t,times[i-1],times[i]);
 return values.at(-1);
}
// One nonlinguistic sweep, authored in paper coordinates, not letters.
function nibPath(t){
 const v=smooth(t,marks.draw,marks.endDraw);
 return paperAt(27+15.8*v,30.8+3.5*v+.6*Math.sin(v*Math.PI));
}
export function nibTip(t){
 if(t<=marks.overWell){
  const s=smooth(t,0,marks.overWell);
  return mix([49,36,20],wp(34.2),s);
 }
 if(t<=1.22)return wp(track(t,inkLevels,dipY));
 if(t<=marks.overPaper)return mix(wp(34.3),up,smooth(t,1.22,marks.overPaper));
 if(t<=marks.hover)return mix(up,hover,smooth(t,marks.overPaper,marks.hover));
 if(t<=marks.firstPaper)return mix(hover,paperStart,smooth(t,marks.hover,marks.firstPaper));
 if(t<=marks.endDraw)return nibPath(t);
 const end=nibPath(marks.endDraw),out=paperAt(47,28.4,19.8);
 if(t<=marks.clearPaper)return mix(end,out,smooth(t,marks.endDraw,marks.clearPaper));
 return mix(out,paperAt(52,27.5,23),smooth(t,marks.clearPaper,marks.settled));
}
function gripAxis(t){
 // Nearly upright inside the narrow throat. After drying above the
 // bottle, roll to a common right-hand writing angle.
 const writing=smooth(t,1.05,1.52),poised=1-smooth(t,0,marks.overWell);
 const v=[.055+.54*writing+.17*poised,1,-.034-.137*writing+.052*poised];
 const n=Math.hypot(...v);return v.map(x=>x/n);
}
const atDist=(p,v,d)=>p.map((x,i)=>x+d*v[i]);
function contact(t,tip,axis,inkPresent){
 const [u,v]=paperCenter(tip);
 // Time guard prevents an arbitrary epsilon from wetting while airborne.
 // It is not sufficient: the actual tip must be on the support and in bounds.
 const onPaper=t>=marks.firstPaper&&t<=marks.endDraw&&tip[1]===paper.origin[1]&&u>=0&&u<=paper.width&&v>=0&&v<=paper.depth;
 const rim=(well.rim-tip[1])/axis[1],cross=atDist(tip,axis,rim);
 const radial=p=>Math.hypot(p[0]-well.x,p[2]-well.z);
 const withinMouth=tip[1]<=well.rim&&radial(tip)+pen.radius<well.mouth&&radial(cross)+pen.radius<well.mouth;
 const inInk=inkPresent&&withinMouth&&t>=marks.firstInk&&t<=marks.inkHold&&tip[1]===well.ink;
 return {onPaper,inInk,withinMouth,rimClearance:well.mouth-radial(cross)-pen.radius,inkGap:tip[1]-well.ink,
  paperGap:tip[1]-paper.origin[1],paperUV:[u,v]};
}
const drawsInk=(t,inkPresent)=>{
 const nib=nibTip(t);
 return contact(t,nib,gripAxis(t),inkPresent).onPaper;
};
export function inkTrace(seconds,{inkPresent=true}={}){
 const t=finite(seconds),a=marks.firstPaper,c=Math.min(t,marks.endDraw);
 // Derive loaded state from the real completed dip, not a separate event
 // passed by the editor. The negative control is an empty bottle.
 if(c<a||!contact(marks.firstInk,nibTip(marks.firstInk),gripAxis(marks.firstInk),inkPresent).inInk)return [];
 const trace=[];
 const add=t=>{
  if(!drawsInk(t,inkPresent))return;
  const p=nibTip(t),last=trace.at(-1);
  if(!last||Math.hypot(p[0]-last[0],p[2]-last[2])>.035)trace.push(p);
 };
 for(let i=0;t>=a+i*.014&&a+i*.014<c;i++)add(a+i*.014);
 add(c);return trace;
}

export function inkSample(seconds,{inkPresent=true}={}){
 const t=Math.max(0,Math.min(duration,finite(seconds)));
 const tip=nibTip(t),axis=gripAxis(t),touch=contact(t,tip,axis,inkPresent);
 const inkLoaded=inkPresent&&t>=marks.firstInk&&contact(marks.firstInk,nibTip(marks.firstInk),gripAxis(marks.firstInk),true).inInk;
 // The hand anchor is 14.2 units up the real shaft. Painter fingers are
 // layered around this point, not a full 3D finger or fluid solver.
 const grip=atDist(tip,axis,pen.gripDistance),tail=atDist(tip,axis,pen.length);
 const brace=paperAt(6,35,.20),penHandHeight=grip[1],wrist=[grip[0]+4.3,penHandHeight+.85,grip[2]+1.7];
 const phase=t<marks.overWell?'approach-well':t<marks.firstInk?'lower-to-ink':t<=marks.inkHold?'dip':
  t<marks.overPaper?'carry':t<marks.firstPaper?'approach-paper':t<=marks.endDraw?'contact':'remove';
 return {t,phase,tip,axis,grip,tail,brace,wrist,elbowLeft,touch,inkPresent,inkLoaded,trace:inkTrace(t,{inkPresent})};
}
export const inkReleaseDuration=.28;
// The author stops at the actual pose, not a later point in the writing beat.
export function inkReleaseSample(stoppedAt,elapsed,{inkPresent=true}={}){
 const time=finite(elapsed),start=inkSample(stoppedAt,{inkPresent});
 const safeY=start.touch.withinMouth?well.rim+8:paper.origin[1]+12;
 if(time<=0||start.tip[1]>=safeY)return start;
 const dy=(safeY-start.tip[1])*smooth(time,0,inkReleaseDuration);
 const up=([x,y,z])=>[x,y+dy,z],tip=up(start.tip);
 return {...start,phase:'release',tip,grip:up(start.grip),tail:up(start.tail),wrist:up(start.wrist),
  touch:contact(start.t,tip,start.axis,inkPresent)};
}
export const authorScore=Object.freeze({eli_dip_touch_lift:Object.freeze({length:duration,beats:Object.freeze([])})});
