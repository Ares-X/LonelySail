import {BufferGeometry, Color, Float32BufferAttribute, Group, Matrix3, Object3D, Vector3} from 'three';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { buildFishSkeleton } from './fish-visual-skeleton.js';

const PI=Math.PI,TAU=2*PI;
const lerp=(a,b,t)=>a+(b-a)*t;
const sstep=(a,b,u)=>{const t=Math.max(0,Math.min(1,(u-a)/(b-a)));return t*t*(3-2*t);};
const eye={u:.097,y:.012,ru:.0137,ry:.0127};
// u is a fraction of the tip-to-tip length. These are editable silhouette samples,
// not species-wide measured depth/width values. Values after u are half-width, back and belly.
const stations=[
  [.004,.001,.001,-.002],[.012,.0032,.006,-.004],[.030,.0054,.009,-.007],
  [.052,.0076,.014,-.011],[.077,.0096,.026,-.017],[.106,.0108,.033,-.027],
  [.142,.0122,.037,-.038],[.172,.0135,.041,-.042],[.232,.0142,.044,-.044],
  [.322,.0132,.041,-.041],[.405,.0116,.036,-.035],[.52,.0096,.029,-.028],
  [.64,.0068,.019,-.019],[.75,.0046,.012,-.013],[.86,.0028,.0064,-.007],
  [.938,.00115,.003,-.0035],[.981,.00051,.0015,-.0015],[1,0,0,0],
];
// A ribbon uses a continuous dorsal membrane and one true tip. Its recipe
// has the same semantic anchors and fins as the axial families, but not a
// fork or a rigid caudal fin. No extra renderer path owns it.
const cutlassfish={
  sections:stations,
  lods:[{rings:108,sides:28,dorsal:136,radial:16},{rings:48,sides:12,dorsal:44,radial:8}],
  anchors:{mouth:[0,0,.475],jaw:[0,-.017,.475-.092],tail:[0,0,-.525]},
  fins:{dorsal:{range:[.121,.956]},pectoral:{seat:[.167,1.69]}},
  tail:{midlineSteps:96},
};
export const landedRibbonProfiles=Object.freeze({cutlassfish});

export function buildLandedRibbon(id,near){
const {sections:rows,lod,anchors,fins,tail}=buildFishSkeleton(landedRibbonProfiles[id],near);
const NOSE=anchors.mouth[2],[FIN0,FIN1]=fins.dorsal.range;
// Ribbon stations use smooth monotone interpolation to preserve the long
// taper, on the same section and LOD inputs the other strategies consume.
function slope(i,j){
  if(!i||i===rows.length-1)return 0;
  const a=rows[i-1],b=rows[i],c=rows[i+1],p=(b[j]-a[j])/(b[0]-a[0]),q=(c[j]-b[j])/(c[0]-b[0]);
  return p*q<=0?0:2*p*q/(p+q);
}
function profile(u){
  let i=0;
  while(i<rows.length-2 && rows[i+1][0]<u)i++;
  const a=rows[i],b=rows[i+1],du=b[0]-a[0],t=Math.max(0,Math.min(1,(u-a[0])/du)),q=t*t,r=q*t;
  const v=j=>a[j]*(2*r-3*q+1)+b[j]*(-2*r+3*q)+du*(slope(i,j)*(r-2*q+t)+slope(i+1,j)*(r-q));
  return [v(1),v(2),v(3)];
}
const insideEye=(u,y)=>Math.hypot((u-eye.u)/eye.ru,(y-eye.y)/eye.ry);
function section(u,angle){
  const [w,top,base]=profile(u),q=Math.cos(angle),y=lerp(base,top,(1+q)/2),s=Math.sin(angle);
  // Add an orbital recess on the lateral face, not an oversized spherical eye.
  const depression=.0022*(1-sstep(.59,1.12,insideEye(u,y)))*sstep(.67,.96,Math.abs(s));
  return [Math.sign(s)*Math.max(0,Math.abs(s)*w-depression),y,NOSE-u];
}
function skin(u,angle,y){
  const q=Math.cos(angle), side=Math.abs(Math.sin(angle));
  const pearl=new Color('#82949b'), steel=new Color('#2c4658'), exposed=new Color('#587887');
  pearl.lerp(exposed,.75*sstep(-.91,-.13,q)).lerp(steel,.78*sstep(.21,.79,q));
  // A narrow lateral gradient, kept secondary to the longitudinal specular response.
  // It is present in linear vertex colour even if the native preview cannot use anisotropy.
  const roll=q+.12+.035*Math.sin(5.6*u);
  const coat=side*side*(1-sstep(.022,.193,Math.abs(roll)));
  pearl.lerp(new Color('#b4c1c6'),.28*coat*sstep(.07,.20,u)*(1-.58*sstep(.75,.99,u)));
  // This line starts above the gill, then turns down before running close to the belly.
  const line=lerp(.49,-.70,sstep(.14,.272,u));
  pearl.multiplyScalar(1-.16*side*(1-sstep(.022,.093,Math.abs(q-line)))*sstep(.126,.145,u)*(1-sstep(.92,.99,u)));
  // Concave lower operculum, not a painted bright arc around the whole eye.
  const gill=.154-.028*sstep(.14,-.79,q);
  pearl.multiplyScalar(1-.31*side*(1-sstep(.0013,.0043,Math.abs(u-gill)))*sstep(-.9,-.62,q)*(1-sstep(.55,.80,q)));
  if(u<.135) pearl.multiplyScalar(lerp(.75,1,sstep(.81,1.21,insideEye(u,y))));
  return pearl;
}
// The author surface is kept indexed and folded into one native tackle
// draw. No preview material, UV texture, or second Three render pass.
class Surface{
  xyz=[];rgb=[];indices=[];
  add(p,c){this.xyz.push(...p);this.rgb.push(c.r,c.g,c.b);return this.xyz.length/3-1;}
  tri(a,b,c){this.indices.push(a,b,c);}
  quad(a,b,c,d){this.tri(a,b,c);this.tri(a,c,d);}
  part(name,material){
    const g=new BufferGeometry(),part=new Object3D();
    g.setAttribute('position',new Float32BufferAttribute(this.xyz,3));
    g.setAttribute('color',new Float32BufferAttribute(this.rgb,3));
    g.setIndex(this.indices);g.computeVertexNormals();
    part.name=name;part.geometry=g;part.lane=material;return part;
  }
}
function body({rings,sides},place){
  const s=new Surface(),p=rows[0][0];
  for(let i=0;i<rings;i++){
    // Extra stations around eye and mouth via nonuniform head sampling.
    const t=i/rings,u=lerp(p,1,t<.36?.58*t:.2088+(t-.36)*(.7912/.64));
    for(let j=0;j<sides;j++){
      const theta=j*TAU/sides,xyz=section(u,theta);
      s.add(place(NOSE-xyz[2],xyz[0],xyz[1]),skin(u,theta,xyz[1]));
    }
  }
  // Close onto the real upper lip and the single pointed tail. Neither is
  // an empty marker, a generic tail fan, or a vertex added to fake contact.
  const head=s.add(place(0,anchors.mouth[0],anchors.mouth[1]),new Color('#5f6e77'));
  const tip=anchors.tail,tail=s.add(place(NOSE-tip[2],tip[0],tip[1]),new Color('#768891'));
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    s.tri(head,k,j);
    for(let i=0;i<rings-1;i++){
      const a=i*sides+j,b=i*sides+k,c=(i+1)*sides+k,d=(i+1)*sides+j;
      s.quad(a,b,c,d);
    }
    s.tri((rings-1)*sides+j,(rings-1)*sides+k,tail);
  }
  return s.part('body-and-pointed-tail',8);
}
function dorsal({dorsal:n},place){
  const s=new Surface(),root=new Color('#4b5d64'),web=new Color('#687773'),ridge=new Color('#a0aa9b');
  const fine=n===136,rows=fine?n*3+1:n+1;
  for(let i=0;i<rows;i++){
    // Each skinny ridge is real curved cross geometry rather than an opaque smooth paint stripe.
    const phase=i/3, cell=Math.floor(phase),mark=i%3;
    const f=fine?(cell+[0,.115,.245][mark])/n:i/n,u=lerp(FIN0,FIN1,f);
    const y=profile(u)[1]-.00018;
    const height=(.0207*(1-f)**.60+.00210)*(.035+.965*sstep(0,.061,f))*(1-.965*sstep(.872,1,f));
    for(let j=0;j<3;j++){
      const q=j/2, highlight=fine&&mark===1?.30:.015;
      const tint=root.clone().lerp(web,sstep(0,.60,q)).lerp(ridge,highlight*sstep(0,.70,q));
      const z=NOSE-u-.008*q*Math.sin(PI*f);
      const corrugation=fine&&mark===1?.00026*Math.sin(PI*.82*q)*(1-.64*f)*sstep(0,.08,f):0;
      const rest=.62*Math.sin(27*u),span=height*q;
      s.add(place(u,span*Math.sin(rest)+corrugation,y+span*Math.cos(rest),z-(NOSE-u)),tint);
    }
    if(i>0)for(let j=0;j<2;j++){const a=(i-1)*3+j;s.quad(a,a+1,a+4,a+3);}
  }
  return s.part('continuous-dorsal-nape-to-tail',2);
}
function pectoral(side,{radial}){
  const pivot=new Group();
  pivot.name=side===1?'pectoral-port-pivot':'pectoral-starboard-pivot';
  const [station,around]=fins.pectoral.seat;
  pivot.position.set(...section(station,side*around));
  const blade=new Surface(),lead=new Color('#3e535b'),web=new Color('#566a6b'),ribTint=new Color('#647373');
  const r=blade.add([0,0,0],lead),tips=[];
  for(let i=0;i<7;i++){
    const q=i/6,bulge=Math.sin(PI*q),p=[side*(.003+.018*bulge),.006+.017*bulge-.009*q,-.014-.060*bulge-.022*q];
    tips.push(p);blade.add(p,web.clone().lerp(lead,.60*bulge));
  }
  for(let i=0;i<6;i++){
    if(radial<=8){blade.tri(r,i+2,i+1);continue;}
    // Preserve the ray fan's exact outline. Interior thin raised strips run from the pivot
    // toward its existing web valleys; neutral look must not rely on transparency.
    const p=tips[i],q=tips[i+1],l=p.map((n,k)=>lerp(n,q[k],.23)),m=p.map((n,k)=>lerp(n,q[k],.31));
    const ni=blade.add(m.map(n=>n*.66).map((n,k)=>k===1?n+.00029:n),ribTint);
    const left=blade.add(l,web),right=blade.add(m,web);
    blade.tri(r,ni,i+1);blade.tri(ni,left,i+1);blade.tri(ni,right,left);
    blade.tri(r,i+2,ni);blade.tri(ni,i+2,right);
  }
  pivot.add(blade.part('short-upward-pectoral-fin',2));
  return pivot;
}
function eyes({radial}){
  const g=new Surface(),orbit=new Color('#4a6675'), iris=new Color('#485d60'), pupil=new Color('#142026');
  for(const side of [-1,1]){
    const [w,upper,lower]=profile(eye.u), base=g.xyz.length/3;
    const cosine=2*(eye.y-lower)/(upper-lower)-1;
    g.add([side*(w*Math.sqrt(1-cosine*cosine)-.00067),eye.y,NOSE-eye.u],pupil);
    for(const r of [.51,.78,1]) for(let i=0;i<radial;i++){
      const t=i*TAU/radial,y=eye.y+r*eye.ry*Math.cos(t),u=eye.u-r*eye.ru*Math.sin(t);
      const [,top,bottom]=profile(u), q=Math.max(-1,Math.min(1,2*(y-bottom)/(top-bottom)-1));
      const surface=section(u,side*Math.acos(q));
      // Recess pigment into the actual cheek instead of a raised uniform badge.
      // Only the inner cornea is convex; the outside blends toward neighbouring pigment.
      const lift=lerp(.00142,.00017,sstep(.49,1,r));
      const tint=r===.51?pupil.clone():iris.clone().lerp(orbit,.47*sstep(.72,1,r))
        .multiplyScalar(.82+.16*Math.sin(t+.5)+.10*Math.cos(2*t-.2));
      g.add([surface[0]+side*lift,y,surface[2]],tint);
    }
    for(let i=0;i<radial;i++){
      const a=base+i+1,b=base+((i+1)%radial)+1;
      if(side<0){g.tri(base,b,a);g.quad(a,b,b+radial,a+radial);g.quad(a+radial,b+radial,b+2*radial,a+2*radial);}
      else{g.tri(base,a,b);g.quad(a,a+radial,b+radial,b);g.quad(a+radial,a+2*radial,b+2*radial,b+radial);}
    }
  }
  // Two enlarged pairs on the upper jaw; far combines them out before a tooth
  // turns into a misleading bright subpixel. Same mesh as the static eye material.
  if(radial>8)for(const side of [-1,1])for(const [u,size] of [[.020,.00310],[.043,.00272]]){
    const [w,,bottom]=profile(u);
    // Set the root on the inside of the upper lip, with the cutting edge angled back into the mouth.
    fang(g,[side*w*.28,bottom+.00105,NOSE-u],size,-1);
  }
  return g.part('paired-flush-eyes',3);
}
const enamel=new Color('#8c8f83');
function fang(s,at,span,direction){
  const b=s.xyz.length/3,n=5;
  for(let k=0;k<3;k++){
    const t=k/2,r=(.0014-.0013*t)*Math.min(1,span/.005), bend=t*t*.002;
    for(let i=0;i<n;i++){
      const q=i*TAU/n;
      s.add([at[0]+r*Math.cos(q),at[1]+direction*t*span,at[2]-bend+r*Math.sin(q)],enamel);
    }
  }
  const base=s.add(at,enamel),top=s.add([at[0],at[1]+direction*span,at[2]-.002],enamel);
  for(let i=0;i<n;i++){
    const j=(i+1)%n, a=b+i, c=b+j;
    if(direction===1){s.tri(base,a,c);s.tri(top,c+2*n,a+2*n);}
    else{s.tri(base,c,a);s.tri(top,a+2*n,c+2*n);}
    for(let k=0;k<2;k++){
      const p=a+k*n,q=c+k*n;
      if(direction===1)s.quad(p,p+n,q+n,q);
      else s.quad(p,q,q+n,p+n);
    }
  }
}
function jaw({sides}){
  const pivot=new Group(), s=new Surface(), gray=new Color('#526673'),inside=new Color('#253943');
  const h=anchors.jaw; pivot.position.set(...h); pivot.name='lower-jaw-hinge';
  const rows=(sides>12?[0,.010,.020,.032,.044,.065,.080,.094]:[0,.020,.044,.065,.094]).map(u=>{
    const [w,,bottom]=profile(u);
    const taper=sstep(0,.024,u),end=sstep(.068,.094,u);
    // The lower lip meets the actual upper section at rest and still projects at the tip.
    // Thickness leaves room for the opposing teeth to nest in the inner edge.
    return [u,.91*w*(.41+.59*taper),bottom-.00054+.00138*end,.00165+.00137*taper];
  });
  for(const [u,w,y,d] of rows)for(let i=0;i<sides;i++){
    const theta=i*TAU/sides,k=Math.cos(theta);
    s.add([Math.sin(theta)*Math.max(.0003,w),y+d*k-h[1],NOSE-u-h[2]],gray.clone().lerp(inside,sstep(.1,.85,k)));
  }
  for(let r=0;r<rows.length-1;r++)for(let i=0;i<sides;i++){
    const j=(i+1)%sides,a=r*sides+i,b=r*sides+j;s.quad(a,b,b+sides,a+sides);
  }
  const start=s.add([0,.015,.092],inside),end=s.add([0,-.001,-.002],gray),k=(rows.length-1)*sides;
  for(let i=0;i<sides;i++){
    const j=(i+1)%sides;s.tri(start,j,i);s.tri(end,k+i,k+j);
  }
  if(sides>12)for(const side of [-1,1]){
    const u=.028,[w,,bottom]=profile(u);
    fang(s,[side*w*.29,bottom-.00042-h[1],NOSE-u-h[2]],.00311,1);
  }
  pivot.add(s.part('protruding-lower-jaw',8));return pivot;
}

// The author’s closed, unloaded pose at t=0. This is generated once per
// tier; ordinary net motion remains in the existing renderer. A later swim
// or fight may evolve the same arc, but cannot use the old generic eel wave.
function restSpine(){
  const n=tail.midlineSteps,x=new Float64Array(n+1),z=new Float64Array(n+1),angle=new Float64Array(n+1);
  const theta=u=>.037*sstep(.17,1,u)*Math.sin(u*8.7);
  z[0]=NOSE;
  for(let i=0;i<=n;i++){
    angle[i]=theta(i/n);
    if(i){
      const mid=theta((i-.5)/n);
      x[i]=x[i-1]+Math.sin(mid)/n;
      z[i]=z[i-1]-Math.cos(mid)/n;
    }
  }
  return (u,lateral,y,drift=0)=>{
    const t=u*n,j=Math.min(n-1,Math.floor(t)),k=t-j,rot=lerp(angle[j],angle[j+1],k);
    return [lerp(x[j],x[j+1],k)+lateral*Math.cos(rot),y,lerp(z[j],z[j+1],k)+lateral*Math.sin(rot)+drift];
  };
}

  const q=lod,root=new Group(),place=restSpine();
  const hull=body(q,place),sheet=dorsal(q,place),left=pectoral(1,q),right=pectoral(-1,q);
  right.rotation.z=-.18*Math.sin(.36);
  root.add(hull,sheet,left,right,jaw(q),eyes(q));root.updateMatrixWorld(true);

  let count=0,triIndexCount=0;
  const surfaces=[];
  root.traverse(part=>{
    if(!part.geometry)return;
    surfaces.push(part);count+=part.geometry.attributes.position.count;triIndexCount+=part.geometry.index.count;
  });
  const p=new Float32Array(count*3),n=new Float32Array(count*3),c=new Float32Array(count*3);
  const m=new Float32Array(count),index=new Uint16Array(triIndexCount);
  const vertex=new Vector3(),normal=new Vector3(),normalMatrix=new Matrix3();
  let base=0,to=0;
  for(const part of surfaces){
    const g=part.geometry,{position,normal:direction,color}=g.attributes;
    normalMatrix.getNormalMatrix(part.matrixWorld);
    for(let i=0;i<position.count;i++){
      const q=(base+i)*3;
      vertex.fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld).toArray(p,q);
      normal.fromBufferAttribute(direction,i).applyNormalMatrix(normalMatrix).toArray(n,q);
      c[q]=color.getX(i);c[q+1]=color.getY(i);c[q+2]=color.getZ(i);m[base+i]=part.lane;
    }
    for(const v of g.index.array)index[to++]=base+v;
    base+=position.count;g.dispose();
  }
  return vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
}
