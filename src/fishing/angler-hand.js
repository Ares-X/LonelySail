import { TAU, add3, clamp, lerp, mix3, norm3, scale3, smooth } from '../core/math.js';
import { MeshBuilder } from '../vessels/geometry.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';

/* The angler's hands: a fingerless deck glove with bare fingertips. Each pose is a set of
   rounded bones closed round an object that lies along local z. The skin is the surface of
   one blended field, so knuckles, webbing and the heel of the thumb run into each other. */
const leather=[.040,.037,.032], worn=[.118,.100,.078], hem=[.105,.075,.046], skin=[.42,.215,.130], nail=[.56,.35,.26];
export const LEATHER=16, SKIN=17, CLOTH=18;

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
  return {fingers,palm,thumb:thumbBones,wrist};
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
  return {p,n,c,m,index,wrist:bones.wrist};
}

const poses=new Map();
/** A right hand closed round a cylinder of the given radius on local z. `wrist` is where the sleeve begins. */
export function handMesh(grip,shape={}) {
  const key=[grip,shape.wrap??1,shape.under??false].join('/');
  let mesh=poses.get(key);
  if(!mesh){
    const {p,n,c,m,index,wrist}=handSurface(grip,shape);
    mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data:Float32Array.from(data)})),new Uint16Array(index));
    mesh.wrist=wrist;
    poses.set(key,mesh);
  }
  return mesh;
}

// A sleeve runs along the seventeen nodes of the rod's bending shader, one unit from shoulder to cuff.
export const SLEEVE_START=.271, SLEEVE_END=1.27;
export function buildSleeve() {
  const b=new MeshBuilder(), rows=[], colors=[], coat=[.052,.083,.079], pale=[.098,.140,.130];
  for(let i=0;i<=76;i++){
    const u=i/76, row=[], tint=[];
    const cuff=smooth(.905,.925,u), size=lerp(.066,.037,smooth(0,.90,u))+.0055*cuff;
    for(let j=0;j<=28;j++){
      const a=TAU*j/28;
      // Cloth gathers inside the elbow and rides up in rings above the cuff.
      const gather=Math.exp(-(((u-.53)/.11)**2)), above=smooth(.58,.88,u)*(1-cuff);
      const fold=.0062*gather*Math.sin(74*u+1.7*Math.sin(a+.6))*(.45+.55*Math.cos(a-1.2))
        +.0040*above*Math.sin(96*u+2.1*Math.sin(a)+Math.sin(2*a))+.0016*Math.sin(23*u+3*a);
      const r=size+fold;
      row.push([r*Math.cos(a),r*Math.sin(a),lerp(SLEEVE_START,SLEEVE_END,u)]);
      tint.push(cuff>.5 ? scale3(pale,.82) : mix3(coat,pale,clamp(.32+85*fold,0,1)));
    }
    rows.push(row); colors.push(tint);
  }
  // The cuff turns in to the wrist, so the glove goes into a sleeve and not a pipe.
  for(const [r,z] of [[.036,1],[.028,.985]]){
    rows.push(Array.from({length:29},(_,j)=>{const a=TAU*j/28;return [r*Math.cos(a),r*Math.sin(a),lerp(SLEEVE_START,SLEEVE_END,z)];}));
    colors.push(Array(29).fill(scale3(coat,r>.030?.8:.25)));
  }
  b.grid(rows,colors,CLOTH);
  return b.build();
}

/** Nodes of a relaxed arm. The elbow is a bend in one piece of cloth, not a joint between two pipes. */
export function armNodes(shoulder,elbow,wrist,nodes=new Float32Array(51)) {
  const a=mix3(shoulder,elbow,.78), b=mix3(wrist,elbow,.62);
  for(let i=0;i<=16;i++){
    const t=i/16,s=1-t;
    for(let d=0;d<3;d++)nodes[i*3+d]=s*s*s*shoulder[d]+3*s*s*t*a[d]+3*s*t*t*b[d]+t*t*t*wrist[d];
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
