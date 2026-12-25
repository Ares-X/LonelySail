// Boards, spars and ropes of an old boat. The aged materials (aged-timber.wgsl) read two things from each vertex:
//   cut    metres along the grain, and a board number plus the fraction from one edge to the other;
//   colour the timber's history, not a colour: [what is left of the pitch or paint 0–1,
//          rubbed bare 0–1 (negative: grime in a corner), how new the stock is 0–1].
// Each ship was built of what grew near her yard: grown() names the timber and, on agedPaint, what it was painted with.
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, CircleGeometry, CylinderGeometry, Quaternion, TubeGeometry, Vector3 } from 'three';
import { TAU, clamp, lerp, smooth } from '../../core/math.js';
import { vesselMaterial } from '../materials.js';
import { bevelledBeam } from './timber.js';
import { addGeometry } from './to-mesh.js';

const white=[1,1,1];
/** Timbers and paints as aged-timber.wgsl numbers them. */
export const pine=0, hardwood=1, bamboo=2, charred=3, smoked=4, bleached=5, cinnabar=1, chalk=2, lampblack=3, ochre=4;
/** The third history channel for stock of a given kind: newness 0–1. */
export const grown=(kind,newness)=>2*kind+clamp(newness,0,1);
// A fixed draw per board, so she is the same boat on every visit.
export const chance=n=>{ const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v); };
// Slow wandering of an edge along its length, -1 to 1. Metres in, one draw per unit.
export const wander=(x,seed)=>{
  const i=Math.floor(x),f=smooth(0,1,x-i);
  return 2*lerp(chance(i+seed*17.3),chance(i+1+seed*17.3),f)-1;
};
const inBoard=f=>.08+.84*clamp(f,0,1);

/** Cut of a board: seed names the board, z the metres along it, f runs 0–1 between its edges, deep the depth below its face (it carries the grain round a butt end). */
export const boardCut=(seed,z,f,deep=0)=>[z+deep+7*chance(seed+.5),seed+inBoard(f)];

/** Stations along a board: a close pair at each butted end lets the end sink into its seam. */
export function buttedStations(length,spacing,nip=.005) {
  const n=Math.max(2,Math.ceil(length/spacing));
  return [0,nip/length,...Array.from({length:n-1},(_,i)=>(i+1)/n),1-nip/length,1];
}

/**
 * Give a squared piece of timber its cut and history. Work in the piece's own frame, before it is bent or placed.
 * grain is the axis the wood grows along; wear(x,y,z) adds to the rubbing of a vertex.
 */
export function sawn(source,{seed,grain='z',coat=0,rub=0,stock=.2,wear}) {
  const geometry=source.index?source.toNonIndexed():source;
  const p=geometry.attributes.position, axes=['x','y','z'], g=axes.indexOf(grain);
  geometry.computeBoundingBox();
  const {min,max}=geometry.boundingBox, lo=min.toArray(), size=max.toArray().map((v,i)=>v-lo[i]);
  const colors=new Float32Array(p.count*3), cuts=new Float32Array(p.count*2);
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  for(let i=0;i<p.count;i+=3){
    a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize().toArray(), reach=n.map(Math.abs);
    const face=reach.indexOf(Math.max(...reach)), end=face===g, arris=reach[face]<.93;
    const [u,v]=axes.map((_,k)=>k).filter(k=>k!==face);
    const across=end?(size[u]>size[v]?u:v):(u===g?v:u), along=end?(across===u?v:u):g;
    const boards=end?1:Math.max(1,Math.round(size[across]/.17));
    const number=seed+(end?5:face*boards);
    for(let j=i;j<i+3;j++){
      const point=[p.getX(j),p.getY(j),p.getZ(j)];
      const f=clamp((point[across]-lo[across])/Math.max(size[across],1e-6),0,1)*boards;
      cuts[2*j]=point[along]*(end?.4:1)+7*chance(seed+.5);
      cuts[2*j+1]=number+(boards===1?inBoard(f):clamp(f,.05,boards-.05));
      let worn=rub+(wear?.(...point) ?? 0)+(arris?.34:0);
      if(end)worn-=.38; else if(n[1]<-.6)worn-=.22;
      colors.set([coat*(arris?.45:1),clamp(worn,-1,1),stock],3*j);
    }
  }
  geometry.setAttribute('color',new BufferAttribute(colors,3));
  geometry.setAttribute('cut',new BufferAttribute(cuts,2));
  return geometry;
}

/**
 * A spar worked from a tree: a taper that was never quite true. radius(t) in metres, t from 0 to 1;
 * finish(t) returns the history channels.
 */
export function agedSpar({from,to,radius,seed,finish,sides=14,steps=12,crook=.004}) {
  const start=new Vector3(...from),end=new Vector3(...to),axis=end.clone().sub(start),length=axis.length();
  const spar=new CylinderGeometry(1,1,1,sides,steps).toNonIndexed();
  const {position:p,normal:n,uv}=spar.attributes;
  const colors=new Float32Array(p.count*3), cuts=new Float32Array(p.count*2);
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5, cap=Math.abs(n.getY(i))>.9, a=cap?Math.atan2(p.getX(i),p.getZ(i)):TAU*uv.getX(i);
    const flat=1+.022*wander(t*length*2.2,seed+Math.round(3*Math.cos(a)))+.014*Math.cos(2*a+seed);
    const r=radius(t)*flat, bow=crook*Math.sin(Math.PI*t);
    const x=p.getX(i),z=p.getZ(i);
    p.setXYZ(i,x*r+bow*Math.sin(seed*2+4*t),(t-.5)*length,z*r+bow*Math.cos(seed*3+5*t));
    const [coat,rub,stock]=finish(t,a);
    colors.set([coat,cap?-.35:rub,stock],3*i);
    cuts.set(cap?[x*radius(t)+seed,4*seed+.5+.45*z]:[t*length+3*chance(seed),4*seed+3.999*uv.getX(i)],2*i);
  }
  spar.setAttribute('color',new BufferAttribute(colors,3));
  spar.setAttribute('cut',new BufferAttribute(cuts,2));
  return spar.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,1,0),axis.normalize()))
    .translate(...start.lerp(end,.5).toArray());
}
export const addSpar=(mesh,shape,material=vesselMaterial.agedSpar)=>addGeometry(mesh,agedSpar(shape),white,material);

/** A grown timber on the centre line, swept through [height, z, radius] rows. */
export function sweptTimber({rows,seed,history,sides=14,steps=20}) {
  const path=new CatmullRomCurve3(rows.map(([y,z])=>new Vector3(0,y,z))), bend=rows.length-1;
  const timber=new CylinderGeometry(1,1,1,sides,steps).toNonIndexed(), {position:p,normal:n,uv}=timber.attributes;
  const colors=new Float32Array(p.count*3), cuts=new Float32Array(p.count*2), length=path.getLength();
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5, k=Math.min(bend-1,Math.floor(t*bend)), cap=Math.abs(n.getY(i))>.9;
    const r=lerp(rows[k][2],rows[k+1][2],smooth(0,1,t*bend-k)), centre=path.getPoint(t), along=path.getTangent(t);
    const x=p.getX(i),z=p.getZ(i), nx=n.getX(i),nz=n.getZ(i);
    p.setXYZ(i,x*r,centre.y-z*r*along.z,centre.z+z*r*along.y);
    if(cap)n.setXYZ(i,0,Math.sign(n.getY(i))*along.y,Math.sign(n.getY(i))*along.z);
    else n.setXYZ(i,nx,-nz*along.z,nz*along.y);
    colors.set(history,3*i);
    cuts.set(cap?[x*r+seed,4*seed+.5+.4*z]:[t*length+3*chance(seed),4*seed+3.999*uv.getX(i)],2*i);
  }
  timber.setAttribute('color',new BufferAttribute(colors,3));
  timber.setAttribute('cut',new BufferAttribute(cuts,2));
  return timber;
}

/**
 * A thin pole bent through the given points. bend is the axis square to the plane it bends in. A culm of bamboo swells
 * at its nodes, one every `nodes` metres of its cut, which is where the shader draws them.
 */
export function bentPole(mesh,{points,radius,seed,history,sides=9,spacing=.3,nodes=0,bend=[1,0,0]},material=vesselMaterial.agedSpar) {
  const path=new CatmullRomCurve3(points.map(v=>new Vector3(...v))), length=path.getLength(), from=nodes?nodes*Math.floor(9*chance(seed))+.4*nodes:3*chance(seed);
  const stations=[0,length], ribs=[];
  if(nodes)for(let s=nodes-from%nodes;s<length;s+=nodes)if(s>.03&&s<length-.03){ ribs.push(s);stations.push(s-.013,s,s+.013); }
  for(let s=spacing;s<length-.05;s+=spacing)if(!ribs.some(r=>Math.abs(r-s)<.08))stations.push(s);
  stations.sort((a,b)=>a-b);
  const axis=new Vector3(...bend), at=new Vector3(), along=new Vector3(), p=[],n=[],cut=[],index=[];
  const ring=(s,scale=1,cap=0)=>{
    path.getPointAt(clamp(s/length,0,1),at);path.getTangentAt(clamp(s/length,0,1),along);
    const over=axis.clone().cross(along).normalize(), out=along.clone().cross(over);
    const r=scale*radius(s/length)*(ribs.includes(s)?1.13:1)*(1+.03*wander(s*1.7,seed));
    for(let k=0;k<=sides;k++){
      const a=TAU*k/sides, d=out.clone().multiplyScalar(Math.cos(a)).addScaledVector(over,Math.sin(a));
      p.push(at.x+r*d.x,at.y+r*d.y,at.z+r*d.z);
      n.push(...(cap?along.clone().multiplyScalar(cap):d).toArray());
      cut.push(...(cap?[r*Math.cos(a)+seed,4*seed+.5+.45*scale*Math.sin(a)]:[from+s,4*seed+3.999*k/sides]));
    }
  };
  const skin=(row,flip)=>{ for(let k=0;k<sides;k++){ const a=row+k,b=a+1,c=b+sides+1,d=a+sides+1; index.push(...(flip?[a,b,c,a,c,d]:[a,c,b,a,d,c])); } };
  stations.forEach((s,i)=>{ if(i)skin((i-1)*(sides+1)); ring(s); });
  for(const [s,cap] of [[0,-1],[length,1]]){ const row=p.length/3; ring(s,1,cap); ring(s,.02,cap); skin(row,cap<0); }
  const pole=new BufferGeometry();
  pole.setIndex(index);
  pole.setAttribute('position',new BufferAttribute(new Float32Array(p),3));
  pole.setAttribute('normal',new BufferAttribute(new Float32Array(n),3));
  pole.setAttribute('cut',new BufferAttribute(new Float32Array(cut),2));
  const solid=pole.toNonIndexed(), colors=new Float32Array(solid.attributes.position.count*3);
  for(let i=0;i<colors.length;i+=3)colors.set(history,i);
  solid.setAttribute('color',new BufferAttribute(colors,3));
  addGeometry(mesh,solid,white,material);
}

/** A squared board between two corners, laid by a hand that did not measure twice. skew turns it, in radians, about `about`. */
export function addBoard(mesh,lo,hi,{bevel=.006,skew=0,about='z',...finish},material=vesselMaterial.agedTimber) {
  const size=hi.map((v,i)=>v-lo[i]);
  const board=sawn(bevelledBeam({width:size[0],height:size[1],length:size[2],bevel:Math.min(bevel,.3*Math.min(...size))}),finish);
  if(skew)board[about==='x'?'rotateX':about==='y'?'rotateY':'rotateZ'](skew);
  addGeometry(mesh,board.translate(...lo.map((v,i)=>v+size[i]/2)),white,material);
}

/** Old rope through the given centres, in metres. tint is the hemp's linear albedo. */
// cutEnds: both ends lie in sight, so the sawn faces close them.
export function agedCord(mesh,{points,radius,segments,sides=6,tint,closed=false,cutEnds=false},material=vesselMaterial.agedCord) {
  const path=new CatmullRomCurve3(points.map(v=>v.isVector3?v:new Vector3(...v)),closed);
  const line=new TubeGeometry(path,segments,radius,sides,closed), cut=new Float32Array((segments+1)*(sides+1)*2);
  const turns=path.getLength()/(4.5*radius);
  for(let i=0,k=0;i<=segments;i++)for(let j=0;j<=sides;j++){ cut[k++]=j/sides; cut[k++]=turns*i/segments; }
  line.setAttribute('cut',new BufferAttribute(cut,2));
  addGeometry(mesh,line,tint,material);
  if(cutEnds)for(const end of [0,1]){
    const face=new CircleGeometry(radius,sides), way=path.getTangentAt(end).multiplyScalar(end*2-1), {x,y,z}=path.getPointAt(end);
    face.setAttribute('cut',new BufferAttribute(new Float32Array(face.attributes.position.count*2).fill(.5),2));
    addGeometry(mesh,face.applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0,0,1),way)).translate(x,y,z),tint,material);
  }
}

/** Turns of a lashing round a spar: axis along `along`, one turn per rope thickness, each drawn with `round` chords. */
export function lashing(mesh,{at,along,radius,turns,rope,tint,sides=5,round=14}) {
  const axis=new Vector3(...along).normalize(), side=new Vector3(0,0,1).cross(axis);
  if(side.lengthSq()<1e-4)side.set(1,0,0);
  side.normalize();
  const over=axis.clone().cross(side), steps=turns*round;
  const points=Array.from({length:steps+1},(_,i)=>{
    const a=TAU*i*turns/steps, d=(i/steps-.5)*turns*rope*2.02, r=radius+rope*(.86+.09*wander(i*.22,turns));
    return new Vector3(...at).addScaledVector(axis,d).addScaledVector(side,r*Math.cos(a)).addScaledVector(over,r*Math.sin(a));
  });
  agedCord(mesh,{points,radius:rope,segments:steps,sides,tint});
}
