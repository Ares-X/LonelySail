import { M4 } from '../core/math.js';

// Isolated Cape 3D view. Route, door input, shared state and story are owned by
// the diagnostic Cape host. Coordinates are quay-local, not a new island/pier.
// Original profile adapted for the much smaller staffed half-room, not the port shop.
const stone=8.3125, board=46, tableTop=40, iron=26, brass=41, wick=38;
const oak=[.167,.109,.063], soot=[.088,.071,.058], silvered=[.167,.147,.122];
const mortar=[.119,.116,.100], stoneCold=[.187,.179,.155], slate=[.104,.135,.153];
const ironOx=[.137,.123,.103], dryBrass=[.49,.29,.118], glow=[.92,.545,.192];
const tint=(c,q)=>c.map(x=>x*q);
const q=(i)=>((Math.imul(i+31,0x9e3779b1)>>>3)&0xff)/255;
const feetY=-.020,eave=2.205, ridge=2.658;
const sill=.76, windowHead=1.94, windowZ0=.69,windowZ1=1.55;
const hinge=[-.59,0,.04], width=1.18, h=1.92, thickness=.046;
const floorStep=0;
const frameC=[.148,.108,.070];
const latch=[1.04,1.025];
const modeDoor=-1; // +local X rotates toward +local Z (into room)
const clamp=(a,l,r)=>Math.max(l,Math.min(r,a));
const layoutDefault={x:-.58,z:4.53,y:1.78,yaw:0,width:2.64,depth:2.24,doorHalf:.59};
function assertLayout(s){
 if(s.width!==2.64||s.depth!==2.24||s.doorHalf!==.59)throw Error('Cape: review both renderers before changing shared room dimensions.');
}
function slab(b,outer,col,m) {
 const top=outer.map(x=>[x[0],x[1]+.047,x[2]]);
 b.quad(top[0],top[1],top[2],top[3],col,m);
 b.quad(outer[3],outer[2],outer[1],outer[0],tint(col,.72),m);
 for(let k=0;k<4;k++){const j=(k+1)%4;b.quad(outer[k],outer[j],top[j],top[k],tint(col,.76),m);}
}
function caseWindow(b,w,d) {
 // Four solid panes of wall around the real recess. No glass or painted
 // sky card here: standing eye must see the live extinguished tower.
 const x=-w;
 for(const [y0,y1,z0,z1] of [[0,eave,0,windowZ0],[0,eave,windowZ1,d],[0,sill,windowZ0,windowZ1],[windowHead,eave,windowZ0,windowZ1]]){
  b.box(x,y0,z0,x+.12,y1,z1,soot,board);
  const n=Math.max(1,Math.round((z1-z0)/.111));
  for(let i=0;i<n;i++){
   const za=z0+(z1-z0)*i/n,zb=z0+(z1-z0)*(i+1)/n;
   b.box(x,y0+.002,za+.003,x+.022,y1-.002,zb-.003,tint(oak,.72+.27*q(i+Math.round(y0*43))),board);
  }
 }
 for(const z of [windowZ0-.017,windowZ1+.017]){
  b.box(x-.014,sill-.017,z-.018,x+.126,windowHead+.022,z+.018,frameC,board);
  // Open weather shutters fastened at two short pintles outside the aperture.
  b.box(x-.028,sill+.058,z+(z<1?-.169:.019),x-.012,windowHead-.14,z+(z<1?-.020:.168),silvered,board);
  for(const y of [.99,1.65])b.box(x-.036,y-.016,z-.037,x-.030,y+.014,z+.033,ironOx,iron);
 }
 b.box(x-.048,sill-.060,windowZ0-.053,x+.142,sill-.005,windowZ1+.053,stoneCold,stone);
 b.box(x-.021,windowHead+.006,windowZ0-.038,x+.123,windowHead+.059,windowZ1+.038,frameC,board);
}
function frontPort(b,w) {
 for(const [a,c] of [[-w,-width/2],[width/2,w]]) {
  b.box(a,0,-.073,c,eave,.067,soot,board);
  const n=8;
  for(let i=0;i<n;i++){
   const x=lerp(a,c,i/n),y=lerp(a,c,(i+1)/n);
   b.box(x+.003,0,-.091,y-.003,eave,-.070,tint(oak,.76+.24*q(i+8-(a<0?8:0))),board);
  }
  b.box(a,0,-.112,c,.285,-.061,stoneCold,stone);
  // Fracture the exposed cement courses without attaching visual footing
  // to the sea: all four actual support shoes sit on the existing quay.
  for(let r=0;r<2;r++)for(let j=0;j<3;j++){
   const x=lerp(a,c,(j+.045)/3),y=lerp(a,c,(j+.99)/3);
   b.box(x,r*.122+.022,-.132,y,(r+1)*.122+.01,-.11,tint(mortar,.89+.22*q(r*3+j)),stone);
  }
 }
 b.box(-width/2,h,-.088,width/2,eave,.068,oak,board);
 for(const x of [-width/2,width/2]){
  const j=x+Math.sign(x)*.042;
  b.box(j-.042,0,-.121,j+.042,h+.063,.088,frameC,board);
  const sk=x+Math.sign(x)*.059;
  b.box(sk-.059,0,-.135,sk+.059,.126,.114,mortar,stone);
 }
 b.box(-width/2-.055,h+.007,-.119,width/2+.055,h+.116,.083,frameC,board);
 b.box(-width/2+.01,-.018,-.154,width/2-.01,0,.143,silvered,tableTop);
 b.box(-width/2-.07,-.018,-.285,width/2+.07,.005,-.142,stoneCold,stone);
}
const lerp=(a,b,t)=>a+(b-a)*t;
function roof(b,w,d) {
 const w0=w+.15,z0=-.19,z1=d+.182, h0=eave-.012;
 for(const s of [-1,1]){
  const v=[[s*w0,h0,z0],[s*w0,h0,z1],[0,ridge,z1],[0,ridge,z0]];
  slab(b,s<0?v:v.toReversed(),soot,board);
  for(let r=0;r<6;r++){
   const t=r/6,ta=(r+.99)/6, yy=a=>lerp(ridge+.059,h0+.042,a);
   const A=t*w0,B=ta*w0;
   for(let z=z0-(r%2)*.093,i=0;z<z1-.02;z+=.247,i++){
    const a=Math.max(z,z0)+.003,c=Math.min(z+.238,z1);if(c-a<.044)continue;
    const pts=[[s*A,yy(t),a],[s*B,yy(ta),a+.006*q(i+r)],[s*B,yy(ta),c],[s*A,yy(t),c]];
    b.quad(...(s<0?pts:pts.toReversed()),tint(slate,.78+.30*q(i+r*5)),stone);
   }
  }
  b.box(s*w0-.042,h0-.054,z0,s*w0+.042,h0+.015,z1,tint(oak,.84),board);
 }
 // Real gable infill, inner loft ledge and closed sloping roof. Do not let a
 // boat reviewer see day/sky through a door top by treating the roof as props.
 for(const z of [0,d]){
  const a=[-w,eave-.029,z],bb=[0,ridge-.043,z],c=[w,eave-.029,z];
  b.tri(a,bb,c,soot,board);b.tri(c,bb,a,oak,board);
 }
 b.box(-.046,ridge+.043,z0-.009,.048,ridge+.105,z1+.010,tint(slate,.78),stone);
 b.box(-w+.062,eave-.014,.068,w-.064,eave+.051,d-.068,soot,board);
 for(let z=.20;z<d-.17;z+=.37)b.box(-w+.061,eave-.089,z-.024,w-.061,eave-.002,z+.024,tint(oak,.85),board);
}
function cabinInterior(b,w,d) {
 for(let x=-w+.073,j=0;x<w-.065;x+=.116,j++){
  const off=Math.min(x+.109,w-.058);
  if(off-x>.016)b.box(x,0,.075,off,.013,d-.074,tint(silvered,.67+.31*q(j+21)),tableTop);
 }
 // Single real worktable in the east rear quadrant; west light path stays open.
 b.box(.48,.716,1.29,1.15,.76,1.99,oak,tableTop);
 for(const x of [.534,1.091])for(const z of [1.336,1.944])b.box(x-.031,.022,z-.031,x+.029,.718,z+.030,tint(oak,.86),board);
 b.box(.505,.569,1.324,1.121,.624,1.951,soot,tableTop);
 b.box(.549,.759,1.397,.803,.784,1.603,tint(slate,1.17),stone);
 // Thin slate/tally and upright sheet: actual three-dimensional office objects,
 // no invented text or narrative. One locally warm table candle, no tower beam.
 b.box(.587,.784,1.418,.774,.799,1.578,[.53,.459,.341],tableTop);
 b.cyl([.95,.757,1.73],[.95,.800,1.73],.084,.073,9,dryBrass,brass,true);
 b.cyl([.95,.800,1.73],[.95,.867,1.73],.031,.036,7,[.42,.333,.218],tableTop,true);
 b.cyl([.95,.867,1.73],[.95,.918,1.73],.011,.005,6,glow,wick,true);
 // Shallow worn pegs on a single rack, no palette noise on the plain end wall.
 b.box(-.71,1.393,d-.098,.317,1.464,d-.075,soot,board);
 for(let i=0;i<5;i++){
  const x=-.60+.192*i;
  b.cyl([x,1.432,d-.097],[x,1.452,d-.181],.013,.009,6,ironOx,iron,true);
 }
}
function structures(make,layout){
 const b=make(),w=layout.width/2,d=layout.depth;
 b.box(-w,feetY,0,w,.014,d,oak,board);
 for(const x of [-w+.092,w-.094])for(const z of [.111,d-.111])
  b.box(x-.105,feetY,z-.112,x+.104,.118,z+.112,stoneCold,stone);
 frontPort(b,w);caseWindow(b,w,d);
 b.box(w-.08,0,0,w+.08,eave,d,soot,board);
 b.box(-w,0,d-.060,w,eave,d+.075,soot,board);
 for(let z=.025,i=0;z<d-.025;z+=.113,i++){
  if(z+.105<d)b.box(w+.079,.03,z,w+.106,eave,z+.105,tint(oak,.69+.28*q(i+40)),board);
 }
 for(let x=-w+.014,i=0;x<w-.051;x+=.117,i++){
  if(x+.11<w)b.box(x,.03,d+.074,x+.11,eave,d+.102,tint(oak,.74+.20*q(i+19)),board);
 }
 cabinInterior(b,w,d);roof(b,w,d);
 return b;
}
function panel(make) {
 const b=make();
 const leafW=width-.025, top=h-.016,bottom=.018;
 // Thick continuous leaf as submesh natural local axis +X with hinge at origin.
 b.box(.002,bottom,-thickness*.5,leafW,top,thickness*.5,soot,board);
 const n=10;
 for(let i=0;i<n;i++){
  const x=leafW*i/n,y=leafW*(i+1)/n;
  b.box(x+.003,bottom,-.033,y-.003,top,-.021,tint(oak,.78+.24*q(i+12)),board);
 }
 for(const y of [.377,1.50]){
  b.box(.013,y-.039,.020,leafW-.025,y+.037,.052,tint(oak,.84),board);
  b.box(-.035,y-.031,-.041,.141,y+.030,-.028,ironOx,iron);
  b.cyl([.005,y-.057,-.044],[.005,y+.061,-.044],.019,.019,5,ironOx,iron,true);
 }
 b.cyl([latch[0],latch[1],-.063],[latch[0],latch[1],-.026],.039,.025,8,dryBrass,brass,true);
 return b;
}
const outline=[[0,.018,-.033],[width-.025,.018,-.033],[width-.025,h-.016,-.033],[0,h-.016,-.033]];
export function createCapeHalfRoom(make,layout=layoutDefault) {
 assertLayout(layout);
 const shell=structures(make,layout),door=panel(make),local=M4.trs([layout.x,layout.y,layout.z],layout.yaw,0,0);
 return {shell,door,local,layout, aperture:{side:'west', x:-layout.width*.5,z:[windowZ0,windowZ1],y:[sill,windowHead]},
  originalStepsExcluded:true,threshold:layout.y+floorStep, // sill top is exactly the shared threshold
  pose(root,angle=0){
   const factor=modeDoor*clamp(angle,0,Math.PI*.495);
   const room=M4.mul(root,local),leaf=M4.trs(hinge,factor,0,0);
   const doorState=M4.mul(room,leaf);
   return {room,door:doorState,outline:outline.map(p=>M4.xform(doorState,p)), openAngle:-factor};
  },
 };
}
const cabinetKey={},panelKey={};
export function capeHalfRoomCollector(model,assets,readAngle){
 return (port,objects)=>{
  if(port.port.id!=='cape')return;
  const pose=model.pose(port.model,readAngle());
  const y=M4.xform(pose.room,[.95,.90,1.73]);
  const illumination={colour:[.87,.55,.26],lamp:y,intensity:.34,secondLamp:[0,0,0,0]};
  objects.push({key:cabinetKey,name:'灯岬栈台半室',mesh:assets.shell,model:pose.room,light:illumination},
   {key:panelKey,name:'灯岬半室木门',mesh:assets.door,model:pose.door,light:illumination});
 };
}
