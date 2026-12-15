import {sculpt,stats} from '#ruth-head';
import {oval,path,poly,rect,ramp,seed,stroke} from '../amos/film/paint.js';
import {lantern as paintStockLantern} from '../amos/film/table.js';
import {lamp,lightAt} from '../amos/film/light.js';
import {grip} from '../amos/film/hands.js';
import {samplePose,contactCues,duration} from './pose.mjs';
import {identity} from './likeness.mjs';

export {identity,samplePose,contactCues,duration,stats};
const coat={
 shade:'#29323b',deep:'#1b252f',weathered:'#4e5c61',light:'#71807c',lip:'#848780',
 navy:['#182431','#303f52','#39495d','#273848','#1c293e'],
 shell:['#65716b','#778078','#454f54','#29333f','#242e3b'],
};
const width=288,height=320,deg=Math.PI/180;
const foot=[[-9,-14],[-7,-25],[7,-27],[11,-16],[10,-7],[17,-3],[19,2],[15,7],[-9,7],[-12,3]];
function boot(p,[x,y],flip){
 p.save();p.translate(x,y-7);p.scale(flip,1);
 poly(p,foot,ramp(p,-12,-22,10,6,['#494038','#705c48','#463a39','#242630']));
 stroke(p,[[-9,5],[15,5],[19,2]],'#111b27',2);
 stroke(p,[[-5,-16],[6,-20],[9,-15]],'#a09475',1);
 stroke(p,[[-6,-13],[8,-16]],'#54483d',1);rect(p,-2,-17,1,3,'#ad9f81');
 stroke(p,[[10,-6],[15,-4],[17,-2]],'#76644f',.9);
 p.restore();
}
function legs(p,s) {
 p.save();
 oval(p,143,282,34,6,'#10152262');
 for(const [i,[x,y]] of s.feet.entries()){
  const a=i?3:-7;
  poly(p,[[s.hip[0]+a-13,180],[s.hip[0]+a+19,180],[x+11,y-27],[x-10,y-26]],
   ramp(p,x-10,203,x+12,241,i?['#414951','#384148','#262e39']:['#38424d','#53606a','#303b48']));
  stroke(p,[[x-6,216],[x-5,240],[x-2,254]],'#747b76',1.4);
  stroke(p,[[x-8,232],[x+1,238],[x+6,236]],'#17212f',1.4);
  boot(p,[x,y],i?1:-1);
 }
 p.restore();
}
const jacket='M112 104Q119 96 130 95L153 98Q173 96 177 118L183 161 185 179Q185 197 180 206L165 202 156 198 143 205 130 201 112 203 104 198 102 180 106 158 106 131Z';
function wool(p){
 p.save();p.clip(new Path2D(jacket));const r=seed(7431);
 for(let i=0;i<670;i++){
  const x=104+81*r(),y=96+111*r();
  rect(p,x,y,1+r()*2,1,(i%5===0?'#aca48c40':i%3?'#1b222d38':'#8087823e'));
 }
 p.restore();
}
function coatBody(p,s){
 const x=s.head[0]-139;
 p.save();p.translate(x*.51,s.breath*.42);
 path(p,jacket,ramp(p,104,111,178,160,coat.shell),'#202a35',1.4);
 const facets=[
  [[[105,128],[115,110],[125,120],[120,146],[124,165],[114,178],[111,161]],'#475458'],
  [[[122,193],[126,164],[128,152],[126,132],[139,120],[149,123],[143,160],[147,189],[140,200]],'#556361'],
  [[[157,123],[178,116],[180,157],[184,181],[176,196],[166,192],[164,154]],'#2d3b47'],
  [[[113,184],[124,174],[131,181],[131,195],[116,197]],'#4d5a59'],
 ];
 for(const [a,c] of facets)poly(p,a,c);
 wool(p);
 stroke(p,[[151,116],[147,138],[148,167],[146,191],[143,198]],'#25313b',2.4);
 stroke(p,[[152,119],[149,139],[150,167],[148,188]],'#8c8e7b',.9);
 path(p,'M111 170L126 167 130 172 129 189 112 191Z','#46535a','#283743',1.1);
 stroke(p,[[113,172],[126,169],[127,175]],'#9a987c',.9);
 for(const y of [132,151,171,190]){oval(p,148,y,2,2,'#242c37');rect(p,147,y-1,1,1,'#c2a881');}
 stroke(p,[[105,198],[130,199],[141,203],[156,196],[165,201],[179,203]],'#776f60',1.1);
 p.restore();
}
function sleeve(p,shoulder,elbow,wrist,side){
 const [ax,ay]=shoulder,[bx,by]=elbow,[cx,cy]=wrist;
 const spread=side<0?8:7;
 const tone=(side<0?['#576a73','#334452','#263546','#66716a']:['#929282','#5d6d68','#465b5f','#303e4a']);
 const sidepath=`M${ax-9} ${ay-2} Q${ax-11} ${ay+11} ${bx-spread} ${by} L${cx-5} ${cy+4} Q${cx} ${cy+8} ${cx+6} ${cy+4} L${bx+spread} ${by-3} Q${ax+13} ${ay+8} ${ax+8} ${ay-9}Z`;
 path(p,sidepath,ramp(p,bx-14,by-12,bx+13,by-8,tone),'#232e39',1.35);
 stroke(p,[[ax-4,ay+9],[bx-4,by-5],[cx-4,cy]],'#969784',1);
 stroke(p,[[bx-4,by],[bx+3,by+1],[bx+5,by-5]],'#293947',1.1);
 stroke(p,[[cx-5,cy+3],[cx-1,cy+5],[cx+5,cy+2]],'#d0bda2',1.55);
 rect(p,bx+2,by-3,1,1,'#a7a38f');
}
function neckToCollar(p,s){
 const {jaw:[a,b],collar:[c,d],jawHalfWidth:k,collarHalfWidth:w}=s.neck;
 const lampPower=Math.max(0,lightAt(s.t).power);
 const exposed=`rgb(${164+24*lampPower},${109+15*lampPower},${84+7*lampPower})`;
 // Anterior plane toward the flame; cool side and occluded arc under the
 // mandible. The lower curve is physically covered by the scarf layer.
 const throat=`M${a-k} ${b} Q${a-6.05} ${b+8.4} ${c-w} ${d-2.9} Q${c} ${d+3.1} ${c+w} ${d-2.8} Q${a+5.1} ${b+8.1} ${a+k} ${b}Z`;
 path(p,throat,ramp(p,a-k,b+7,a+k,b+12,['#55404a','#a66a59',exposed,'#81564b']));
 path(p,`M${a-k} ${b}L${a+k} ${b}L${a+k-.4} ${b+6.7} Q${a+1} ${b+10.6} ${a-k-.12} ${b+8.5}Z`,
  ramp(p,a,b+2,a,b+10,['#5e3b358c','#75514610']));
 stroke(p,[[a+3.8,b+7.5],[a+2.3,b+11.3],[c+2.15,d-4.5]],'#dd9f792a',.83);
}
function scarf(p,s){
 const [x,y]=s.head;
 p.save();p.translate(x,y);
 // Chin stays forward of collar, two stitched flaps end on the coat.
 path(p,'M-20 24Q-19 34 -8 30L18 28 28 34 18 47 3 54 -23 46 -30 35Z',
  ramp(p,-27,29,23,47,coat.navy),'#233241',1);
 for(const a of [-15,-8,1,8,14])stroke(p,[[a,37],[a-3,43],[a-2,47+a*.07]],'#667282',.8);
 path(p,'M-17 38L-24 50 -28 62 -10 69 -4 56 -3 47Z','#2b4158','#213146',1);
 stroke(p,[[-24,54],[-23,59],[-25,65]],'#83918c',.9);
 for(let i=0;i<6;i++)stroke(p,[[-24+2*i,63+i*.61],[-25+2*i,68+i*.59]],'#6b7480',.74);
 p.restore();
}
function hand(p,[x,y],side,slight=.0){
 p.save();p.translate(x,y);p.rotate(slight);p.scale(.22,.22);
 grip(p,0,0,side,false);p.restore();
}
// The supporting hand is split at the stock pipe: the existing palm stays
// behind the lamp and these two folded fingertips return over its near rim.
// Units are stock lantern coordinates; the tangent follows the straight
// flank of table.js (45,-63) -> (53,14), mirrored on the left.
function supportFingertips(p,s){
 const {rotation,scale}=s.lantern;
 const warmth=Math.max(0,lightAt(s.t).power);
 p.save();p.translate(...s.second);p.rotate(rotation+Math.atan2(8,77));p.scale(scale,scale);
 for(const [y,tip,half] of [[-4.4,3.25,2.55],[2.1,1.75,2.1]]){
  const n=tip-1.2;
  const contact=`M-11.8 ${y+.95} Q-8.9 ${y-half} -5.3 ${y-half} L${n} ${y-half+.32} Q${tip+1} ${y-half+.56} ${tip} ${y+.48} Q${tip-.7} ${y+half} ${tip-2.75} ${y+half} L-9.7 ${y+half*.73}Z`;
  const pad=`rgb(${177+18*warmth},${107+12*warmth},${78+6*warmth})`;
  path(p,contact,ramp(p,-10,y-1,tip,y+1,['#895143',pad,'#713f33']),'#552c284d',.64);
  stroke(p,[[-6.8,y-.88],[-3.7,y-1.16],[n-.32,y-1.04]],'#e4ab805c',.76);
  stroke(p,[[tip-2.1,y-1.03],[tip-1.25,y-.31],[tip-1.7,y+.85]],'#e7ab846b',.62);
 }
 p.restore();
}
function heldLantern(p,s){
 const {anchor,rotation,bail,scale}=s.lantern;
 p.save();p.translate(...anchor);p.rotate(rotation);p.scale(scale,scale);p.translate(-bail[0],-bail[1]);
 paintStockLantern(p,seed(1978),true);
 lamp(p,lightAt(s.t),true);
 p.restore();
}
export function drawRuthHead(canvas,yaw,{seconds=1.7,clay=false}={}){
 const s=samplePose(seconds,{yaw});
 const p=canvas.getContext('2d');
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate(canvas.width*.50,canvas.height*.56);const z=Math.min(canvas.width,canvas.height)/125;p.scale(z,z);
 sculpt(p,0,0,{...s,lampY:clay?145:115,clay});
 p.restore();
}
export function drawRuthMemory(canvas,seconds,{yaw,showProp=true}={}){
 const s=samplePose(seconds,{yaw});
 const p=canvas.getContext('2d');
 const z=Math.min(canvas.width/width,canvas.height/height);
 p.save();p.resetTransform();p.clearRect(0,0,canvas.width,canvas.height);
 p.translate((canvas.width-width*z)/2,(canvas.height-height*z)/2);p.scale(z,z);
 legs(p,s);coatBody(p,s);
 // Supporting palm sits behind the pipe; its folded tips curl in front.
 // The other hand carries the original bail. One transform handles glass, wick,
 // bail and both contact anchors. Foot soles remain on the original marks.
 sleeve(p,[115,115],[110,173],s.second,-1);
 hand(p,s.second,1,.37);
 neckToCollar(p,s);
 p.save();p.translate(...s.head);p.scale(.56,.56);
 sculpt(p,0,0,{...s,lampY:119});p.restore();
 scarf(p,s);
 sleeve(p,[172,112],[181,156],[s.palm[0]+1,s.palm[1]-6],1);
 if(showProp){heldLantern(p,s);supportFingertips(p,s);}
 hand(p,s.palm,-1,-.25+s.lantern.rotation);
 p.restore();
 return s;
}
