import { TAU, add3, clamp, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { gather, mottle } from '../vessels/parts/sculpt.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';

/* The angler's hands: a fingerless deck glove with bare fingertips. Each pose is a set of
   rounded bones closed round an object that lies along local z. The skin is the surface of
   one blended field, so knuckles, webbing and the heel of the thumb run into each other. */
const leather=[.040,.037,.032], worn=[.118,.100,.078], hem=[.105,.075,.046], skin=[.42,.215,.130], nail=[.56,.35,.26];
const LEATHER=16, SKIN=17, CLOTH=18;

const blend=(a,b,k)=>{ const h=Math.max(k-Math.abs(a-b),0)/k; return Math.min(a,b)-h*h*k*.25; };
function boneDistance([a,b,r0,r1],x,y,z) {
  const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],px=x-a[0],py=y-a[1],pz=z-a[2];
  const t=clamp((px*dx+py*dy+pz*dz)/(dx*dx+dy*dy+dz*dz),0,1);
  return Math.hypot(px-t*dx,py-t*dy,pz-t*dz)-lerp(r0,r1,t);
}

// grip: radius of the held object. wrap: where each finger ends, in turns past the palm.
function handBones(grip,{wrap=1,under=false}) {
  const at=(angle,r,z)=>[r*Math.cos(angle),r*Math.sin(angle),z];
  const fingers=[[.034,.0098,1],[.0125,.0102,1.05],[-.0095,.0098,1.02],[-.0300,.0084,.92]].map(([z,r,long],i)=>{
    // A finger is about eight centimetres long. Round a thin rod that is most of a turn,
    // round the body of a fish it only reaches part of the way.
    const lie=grip+r+.0008, reach=Math.min(3.75,.079*long/lie)*wrap;
    const start=Math.PI+.20, bones=[];
    let last=at(start-.16,lie+.004,z);
    for(let k=1;k<=6;k++){
      const u=k/6, angle=start+reach*u;
      // Joints stand proud of the straight run between them.
      const joint=.0012*Math.cos(3*TAU*u), next=at(angle,lie+joint,z-(i-1.5)*.0016*u);
      const width=r*lerp(1.04,.80,u);
      bones.push([last,next,bones.length?bones.at(-1)[3]:r*1.06,width]);
      last=next;
    }
    return bones;
  });
  // Round a pole the wrist folds in under the fingers. Under a fish it comes back towards the thumb.
  const base=-(grip+.0155), lean=under?.8:-1, heel=.022+.3*grip;
  const wrist=under ? [base-.060,.092+.3*grip,.004] : [base-.075,-.055-.4*grip,-.090];
  const palm=[[.030,.0125],[.0115,.0135],[-.010,.0130],[-.0295,.0118]].map(([z,r])=>
    [[base-(under?.018:.038),lean*heel,(under?-.002:-.040)+.28*z],[base-.002,-.004,z],.0165,r]);
  palm.push([[base-(under?.016:.032),lean*(heel-.002),under?-.006:-.052],[base-.010,.012,-.018],.0170,.0150]);
  palm.push([[base-(under?.022:.040),lean*(heel+.006),under?-.004:-.050],wrist,.0235,.0260]);
  const lie=grip+.0112, tip=Math.min(1.75,.062/lie);
  const thumbLine=[[base+.002,.013,-.020],at(Math.PI-.42*tip,lie+.004,.010),at(Math.PI-.78*tip,lie,.028),at(Math.PI-1.18*tip,lie-.001,.043)];
  const thumbBones=thumbLine.slice(1).map((p,i)=>[thumbLine[i],p,[.0148,.0125,.0108][i],[.0125,.0108,.0086][i]]);
  return {fingers,palm,thumb:thumbBones,wrist,forearm:norm3(add3(wrist,scale3(palm.at(-1)[0],-1)))};
}

function buildField({fingers,palm,thumb}) {
  const chain=(bones,x,y,z,cuff)=>{
    let d=Infinity,along=0;
    for(let i=0;i<bones.length;i++){
      const gap=boneDistance(bones[i],x,y,z);
      if(gap<d){d=gap;along=i/bones.length;}
    }
    // The glove leather stands a millimetre off the finger it covers.
    return d-.0017*(1-smooth(cuff-.05,cuff+.03,along))-.0008*Math.exp(-(((along-cuff+.07)/.035)**2));
  };
  return (x,y,z)=>{
    let body=Infinity;
    for(const bone of palm)body=blend(body,boneDistance(bone,x,y,z),.017);
    let d=blend(body,chain(thumb,x,y,z,.34),.013);
    for(const finger of fingers)d=Math.min(d,blend(body,chain(finger,x,y,z,.5),.008));
    return d;
  };
}

// Naive surface nets over one box of samples. Normals come from the field itself.
function meshField(field,lo,hi,cell) {
  const n=lo.map((v,i)=>Math.ceil((hi[i]-v)/cell)+1), [nx,ny,nz]=n;
  const grid=new Float32Array(nx*ny*nz), at=(i,j,k)=>i+nx*(j+ny*k);
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)
    grid[at(i,j,k)]=field(lo[0]+i*cell,lo[1]+j*cell,lo[2]+k*cell);
  const slot=new Int32Array(nx*ny*nz).fill(-1), p=[], normals=[], index=[];
  const corners=[];
  for(let c=0;c<8;c++)corners.push([c&1,c>>1&1,c>>2]);
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const v=corners.map(([a,b,c])=>grid[at(i+a,j+b,k+c)]);
    if(v.every(d=>d>0) || v.every(d=>d<=0))continue;
    const sum=[0,0,0]; let count=0;
    for(let a=0;a<8;a++)for(const bit of [1,2,4]){
      const b=a|bit;
      if(b===a || v[a]>0===v[b]>0)continue;
      const t=v[a]/(v[a]-v[b]);
      for(let d=0;d<3;d++)sum[d]+=lerp(corners[a][d],corners[b][d],t);
      count++;
    }
    slot[at(i,j,k)]=p.length/3;
    const point=[i,j,k].map((q,d)=>lo[d]+(q+sum[d]/count)*cell), h=.0012, [x,y,z]=point;
    p.push(...point);
    normals.push(...norm3([field(x+h,y,z)-field(x-h,y,z),field(x,y+h,z)-field(x,y-h,z),field(x,y,z+h)-field(x,y,z-h)]));
  }
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){
    const here=grid[at(i,j,k)]>0;
    for(const [d,u,v] of [[[1,0,0],[0,1,0],[0,0,1]],[[0,1,0],[0,0,1],[1,0,0]],[[0,0,1],[1,0,0],[0,1,0]]]){
      if(grid[at(i+d[0],j+d[1],k+d[2])]>0===here)continue;
      const q=[[0,0],[1,0],[1,1],[0,1]].map(([a,b])=>slot[at(i-a*u[0]-b*v[0],j-a*u[1]-b*v[1],k-a*u[2]-b*v[2])]);
      if(here)index.push(q[0],q[2],q[1],q[0],q[3],q[2]); else index.push(q[0],q[1],q[2],q[0],q[2],q[3]);
    }
  }
  return {p,n:normals,index};
}

function handSurface(grip,shape) {
  const bones=handBones(grip,shape), field=buildField(bones);
  const all=[...bones.palm,...bones.thumb,...bones.fingers.flat()];
  const lo=[0,1,2].map(d=>Math.min(...all.flatMap(([a,b,r,s])=>[a[d]-r,b[d]-s]))-.006);
  const hi=[0,1,2].map(d=>Math.max(...all.flatMap(([a,b,r,s])=>[a[d]+r,b[d]+s]))+.006);
  const {p,n,index}=meshField(field,lo,hi,.0032), c=[], m=[];
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2];
    let digit=null,nearest=Infinity,along=0;
    for(const [k,chain] of [...bones.fingers,bones.thumb].entries())for(const [j,bone] of chain.entries()){
      const gap=boneDistance(bone,x,y,z);
      if(gap<nearest){nearest=gap;digit=k;
        const [a,b]=bone,d=b.map((v,q)=>v-a[q]);
        along=(j+clamp(((x-a[0])*d[0]+(y-a[1])*d[1]+(z-a[2])*d[2])/(d[0]**2+d[1]**2+d[2]**2),0,1))/chain.length;}
    }
    const cuff=digit===4?.34:.5, bare=nearest<.0055 && along>cuff;
    if(bare){
      // The nail lies on the outer face of the last joint.
      const [a,b]=(digit===4?bones.thumb:bones.fingers[digit]).at(-1), d=b.map((v,q)=>v-a[q]), run=Math.hypot(...d);
      const from=[x-a[0],y-a[1],z-a[2]], t=(from[0]*d[0]+from[1]*d[1]+from[2]*d[2])/(run*run);
      const off=from.map((v,q)=>v-t*d[q]), outward=norm3([lerp(a[0],b[0],t),lerp(a[1],b[1],t),0]), size=Math.hypot(...off)||1;
      const facing=(off[0]*outward[0]+off[1]*outward[1])/size;
      const onNail=smooth(.60,.80,facing)*smooth(.38,.56,t)*(1-smooth(1.18,1.32,t));
      c.push(...mix3(hem,mix3(scale3(skin,lerp(.80,1.08,smooth(cuff,1,along))),nail,onNail),smooth(cuff-.01,cuff+.07,along))); m.push(SKIN);
    }else{
      const knuckle=nearest<.004 && digit<4 ? 1-smooth(.02,.17,along) : 0;
      const edge=nearest<.0055 ? smooth(cuff-.095,cuff-.070,along) : 0;
      c.push(...mix3(mix3(leather,worn,.75*knuckle),hem,edge)); m.push(LEATHER);
    }
  }
  return {p,n,c,m,index,wrist:bones.wrist,forearm:bones.forearm};
}

const poses=new Map();
/** A right hand closed round a cylinder of the given radius on local z. `wrist` is where the sleeve begins, `forearm` the way it runs from there. */
export function handMesh(grip,shape={}) {
  const key=[grip,shape.wrap??1,shape.under??false].join('/');
  let mesh=poses.get(key);
  if(!mesh){
    const {p,n,c,m,index,wrist,forearm}=handSurface(grip,shape);
    mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data:Float32Array.from(data)})),new Uint16Array(index));
    Object.assign(mesh,{wrist,forearm});
    poses.set(key,mesh);
  }
  return mesh;
}

// A sleeve runs along the seventeen nodes of the rod's bending shader, one unit from shoulder to wrist.
const SLEEVE_START=.271, ARM=.62;
export const SLEEVE_END=1.27;
const wool=[.054,.054,.056], rubbed=[.135,.128,.118], knit=[.034,.052,.064];
/** The skipper's coat sleeve and the knitted cuff under it: the same cloth he wears at the helm. */
export function buildSleeve() {
  const b=new MeshBuilder(), sides=60;
  // [place along the arm, radius, what it is: coat, turned hem, dark lining, knit]
  const rows=[];
  for(let i=0;i<=96;i++){ const u=.875*i/96; rows.push([u,lerp(.068,.046,smooth(0,.95,u)),0]); }
  rows.push([.879,.0472,1],[.886,.0475,1],[.889,.0455,1],[.886,.0425,2],[.850,.0370,2]);
  for(let i=0;i<=22;i++)rows.push([lerp(.850,.996,i/22),lerp(.0365,.0375,i/22)+.0016*Math.sin(Math.PI*i/22),3]);
  rows.push([1,.0350,3],[.995,.0270,2]);
  const points=[],colors=[];
  for(const [u,size,part] of rows){
    const row=[],tint=[],s=u*ARM;
    for(let j=0;j<=sides;j++){
      const a=TAU*(j%sides)/sides, x=Math.cos(a), y=Math.sin(a);
      if(part===3){
        const rib=[1,0,-1,0][j%4], stitch=.5+.5*Math.sin(s*1150);
        row.push([(size+.0011*rib)*x,(size+.0011*rib)*y,lerp(SLEEVE_START,SLEEVE_END,u)]);
        tint.push(scale3(knit,.78+.30*rib+.22*stitch)); continue;
      }
      // The elbow hangs, so the crook of the arm faces up. Cloth crowds together there and pulls smooth below it.
      const bend=Math.exp(-(((u-.52)/.13)**2)), inside=smooth(-.05,.85,y), wander=1.7*Math.sin(a+1)+.8*Math.sin(2*a+2.1);
      const slide=mottle(s*9+1,1.3*x+4,1.3*y+4), free=1-smooth(.79,.87,u);
      const fold=part===0 ? .0110*bend*inside*gather(s*150+wander)-.0060*bend*smooth(.1,.9,y)
        +free*((.0120*slide*gather(s*62+1.6*wander+6*slide)+.0075*gather(s*34-2*a+1+4*slide))*(1-.45*bend))
        +.0030*smooth(.74,.85,u)*gather(3*a+s*30) : .0030*gather(3*a+s*30);
      const r=size+fold, soil=.80+.36*mottle(3*x+3,3*y,s*11);
      row.push([1.05*r*x,.95*r*y,lerp(SLEEVE_START,SLEEVE_END,u)]);
      // The nap wears off the crests and off the point of the elbow; salt dries above the hem.
      const worn=clamp(.55*Math.exp(-(((u-.56)/.09)**2))*smooth(.2,.9,-y)*(.5+mottle(9*x,9*y,s*60))+24*Math.max(0,fold),0,.7);
      const salt=part===0 ? .30*Math.exp(-(((.862-u+.03*(mottle(4*x,4*y,2)-.5))/.012)**2)) : 0;
      const cloth=mix3(mix3(scale3(wool,soil),rubbed,part===1?.35:worn),[.300,.285,.250],salt);
      tint.push(scale3(cloth,part===2?.22:1-.45*smooth(.002,-.007,fold)));
    }
    points.push(row); colors.push(tint);
  }
  b.grid(points,colors,CLOTH);
  return b.build();
}

/** Nodes of a relaxed arm. The elbow is a bend in one piece of cloth, not a joint between two pipes, and the forearm runs on in the line of the wrist. */
export function armNodes(shoulder,elbow,{wrist,forearm},nodes=new Float32Array(51)) {
  const a=mix3(shoulder,elbow,.78), toElbow=add3(elbow,scale3(wrist,-1)), reach=Math.hypot(...toElbow);
  const along=norm3(add3(scale3(toElbow,.4/reach),scale3(forearm,.9)));
  const b=add3(wrist,scale3(along,.62*reach)), end=add3(wrist,scale3(forearm,-.024));
  for(let i=0;i<=16;i++){
    const t=i/16,s=1-t;
    for(let d=0;d<3;d++)nodes[i*3+d]=s*s*s*shoulder[d]+3*s*s*t*a[d]+3*s*t*t*b[d]+t*t*t*end[d];
  }
  return nodes;
}

/** Basis with local z along `axis` and the palm (local -x) facing `palm`. A left hand mirrors local y. */
export function handFrame(at,axis,palm,left=false) {
  const z=norm3(axis), out=scale3(palm,-1), d=out[0]*z[0]+out[1]*z[1]+out[2]*z[2];
  const x=norm3(add3(out,scale3(z,-d)));
  const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]].map(v=>left?-v:v);
  return Float32Array.from([...x,0,...y,0,...z,0,...at,1]);
}
