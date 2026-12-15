import { BufferAttribute,BufferGeometry,Color } from 'three';
import { clamp,lerp,smooth,TAU } from '../core/math.js';
import { retainFishMouth } from './fish-mesh-surface.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { buildFishSkeleton,sampleFishSection } from './fish-visual-skeleton.js';

// Flatfish use the existing catch draw. +Y is the ocular face, -Y is blind;
// the anatomical dorsal/anal edges lie across X. Mirror X and winding for
// the left-eyed species, never the eye-side chart or the support axis.
const lods=[
 {halfBody:12,bump:[9,2],eye:[16,5],rayStep:1,tail:16,paired:[11,8]},
 {halfBody:6,bump:[6,1],eye:[10,3],rayStep:3,tail:8,paired:[6,5],
  keep:i=>i===0 || i===1 || i===3 || i===5 || i===7 || i===9 || i===10 || i===12 || i===14 || i===16},
];
const pairedFins={
 // Each true seat is emitted as the first triangle vertex of its own blade.
 pectoral:[{seat:[-.010,.039,.249],width:.041,span:.145,crown:.0038,side:1},
           {seat:[-.010,-.012,.249],width:.034,span:.120,crown:-.0038,side:-1}],
 pelvic:[{seat:[.100,.010,.245],width:.014,span:.073,crown:.002,side:1},
         {seat:[.100,-.010,.245],width:.012,span:.064,crown:-.002,side:-1}],
};

const rightRows=[
 // fraction back from nose, dorsal width, anal width, ocular/blind heights, offset
 [0,.012,.015,.013,.012,.005],[.024,.024,.025,.018,.014,.004],[.054,.032,.039,.025,.016,.005],
 [.090,.049,.059,.035,.017,.004],[.123,.069,.079,.046,.019,.004],
 [.171,.103,.119,.055,.020,.002],[.212,.145,.154,.054,.022,0],
 [.270,.178,.182,.051,.023,-.001],[.335,.207,.198,.048,.022,0],
 [.401,.216,.212,.045,.021,.001],[.478,.222,.211,.040,.020,.002],
 [.555,.216,.196,.034,.017,.001],[.633,.184,.170,.029,.014,-.002],
 [.698,.137,.127,.025,.012,-.003],[.762,.085,.078,.017,.010,-.002],
 [.805,.045,.042,.010,.009,-.002],[.856,.026,.025,.008,.008,-.001],
];

const plaice={
 hand:1,discStroke:.38,skinLane:11,rays:[72,54],sections:rightRows,lods,
 anchors:{mouth:[.005,.004,.5],tail:[0,0,-.5]},
 jaw:[[-.014,-.006,.490],[.009,-.011,.500],[.026,-.013,.483],[.033,-.015,.459],
  [.039,-.008,.427],[.012,-.009,.426],[-.018,-.009,.460],[-.022,-.008,.475]],
 innerJaw:[[.012,-.003,.465],[.009,-.027,.457]],
 bumps:[[-.019,.153,.019,.009],[-.035,.175,.014,.009],[-.049,.193,.011,.007],[-.057,.211,.010,.005],[-.064,.224,.008,.004]],
 eyes:[[-.028,.105,.018],[.021,.133,.017]],
 fins:{...pairedFins,dorsal:[.088,.798],anal:[.244,.801]},
 tail:{root:[0,0,-.330],inset:.024,width:1},
};
// Paralichthys visual proportions, with a long oblique mouth and a separate wedge tail.
// The same author coordinates are drawn with handedness reversed in X, not a Y flip.
const leftRows=[
 [0,.019,.023,.011,.012,.003],[.024,.029,.035,.019,.015,.003],[.054,.040,.049,.024,.016,.005],
 [.090,.052,.063,.031,.017,.004],[.123,.059,.073,.038,.019,.004],
 [.171,.079,.091,.044,.020,.003],[.212,.103,.115,.043,.022,.001],
 [.270,.128,.139,.045,.023,.000],[.335,.153,.153,.042,.022,0],
 [.401,.167,.157,.039,.021,.001],[.478,.169,.157,.035,.020,.001],
 [.555,.156,.147,.031,.017,.001],[.633,.139,.132,.027,.014,-.001],
 [.698,.108,.101,.023,.012,-.002],[.762,.071,.066,.018,.010,-.003],
 [.805,.040,.035,.010,.009,-.002],[.856,.024,.024,.008,.008,-.001],
];
const flounder={
 hand:-1,discStroke:.46,skinLane:12,rays:[78,57],sections:leftRows,lods,
 anchors:{mouth:[.007,.004,.5],tail:[0,0,-.5]},
 jaw:[[-.020,-.006,.488],[.011,-.011,.500],[.030,-.013,.481],[.045,-.015,.427],
  [.048,-.010,.365],[.008,-.008,.346],[-.025,-.009,.401],[-.030,-.008,.463]],
 innerJaw:[[.016,-.003,.431],[.013,-.029,.426]],
 bumps:[[-.004,.130,.015,.008]],eyes:[[-.026,.095,.020],[.023,.133,.019]],
 fins:{...pairedFins,dorsal:[.074,.809],anal:[.264,.816]},
 tail:{root:[0,0,-.330],inset:.048,width:.85,rimPower:1},
};

const C=s=>new Color(s);
const white=C('#ece4ce'),paleFin=C('#a59d83'),darkFin=C('#625c43'),pupil=C('#141717');

class FlatGeometry{
 constructor({hand,skinLane}){
  this.hand=hand;this.skinLane=skinLane;this.lane=skinLane;
  this.p=[];this.c=[];this.m=[];this.i=[];
 }
 v(p,c,uv){
  const i=this.m.length;
  this.p.push(this.hand*p[0],p[1],p[2]);
  if(uv){
   // Local lateral and longitudinal chart coordinates never follow world roll.
   this.c.push(uv[0],uv[1],c.r/white.r);
  }else this.c.push(c.r,c.g,c.b);
  this.m.push(uv?this.skinLane:this.lane);
  return i;
 }
 t(a,b,c,flip=false){const swap=flip!==(this.hand<0);this.i.push(a,swap?c:b,swap?b:c);}
 q(a,b,c,d,flip=false){this.t(a,b,c,flip);this.t(a,c,d,flip);}
 attributes(){
  const p=new Float32Array(this.p),c=new Float32Array(this.c),m=new Float32Array(this.m),index=new Uint16Array(this.i);
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(p,3));
  geometry.setIndex(new BufferAttribute(index,1));geometry.computeVertexNormals();
  const n=geometry.attributes.normal.array;
  geometry.dispose();
  return {p,n,c,m,index,mouthVertex:this.mouthVertex};
 }
}

export const landedFlatfishProfiles=Object.freeze({'european-plaice':plaice,'japanese-flounder':flounder});
export function buildFlatfishSurface(id,near){
 const profile=landedFlatfishProfiles[id],{sections,anchors,fins,tail,lod}=buildFishSkeleton(profile,near);
 const row=u=>sampleFishSection(profile.sections,u);
 const chart=(x,u,ocular)=>[x,ocular?u:2+u];
 function side(u,t){
  const [,l,r,h,b,dx]=row(u),a=Math.sin(t),n=Math.cos(t);
  return [dx+(a<0?l:r)*a,(n>=0?h:b)*Math.sign(n)*Math.abs(n)**.78,.5-u];
 }
 function hood(u,x){
  const [,l,r,h,,dx]=row(u),n=clamp((x-dx)/(x<dx?l:r),-.98,.98);
  return h*(1-n*n)**.39;
 }
 function body(s){
  const course=sections,n=lod.halfBody;
  // UV charts meet only along the two edges of the compressed profile;
  // orange spots on the right flank cannot interpolate into the blind side.
  for(const ocular of [true,false]){
   const ring=[];
   for(const [u] of course){
    const bands=[];
    for(let j=0;j<=n;j++){
     const t=(ocular?-.5:.5)*Math.PI+j*Math.PI/n,p=side(u,t);
     const shade=.90+.10*Math.abs(Math.cos(t));
     bands.push(s.v(p,white.clone().multiplyScalar(shade),chart(p[0],u,ocular)));
    }
    ring.push(bands);
   }
   for(let i=1;i<ring.length;i++)for(let j=0;j<n;j++){
    s.q(ring[i-1][j],ring[i][j],ring[i][j+1],ring[i-1][j+1],true);
   }
   for(const [q,end] of [[0,false],[ring.length-1,true]]){
    const u=course[q][0],tip=end?[0,0,.5-u]:anchors.mouth;
    const axis=s.v(tip,white,chart(tip[0],u,ocular));
    if(!end && ocular)s.mouthVertex=axis;
    for(let j=0;j<n;j++)s.t(axis,ring[q][j],ring[q][j+1],!end);
   }
  }
 }
 function lensSurface(s,center,rr,mat,col,n,rings){
  const ax=s.v([center[0],center[1]+rr[1],center[2]],col(0),mat);
  let a=null;
  for(let k=1;k<=rings;k++){
   const v=k/rings;
   const b=[];
   for(let j=0;j<n;j++){
    const t=TAU*j/n,radius=Math.sin(v*Math.PI*.5);
    b.push(s.v([center[0]+rr[0]*radius*Math.cos(t),center[1]+rr[1]*Math.cos(v*Math.PI*.5),center[2]+rr[2]*radius*Math.sin(t)],col(v,t),mat));
   }
   for(let j=0;j<n;j++){
    const q=(j+1)%n;
    if(!a)s.t(ax,b[q],b[j]);else s.q(a[j],a[q],b[q],b[j]);
   }
   a=b;
  }
 }
 function jawAndCheek(s){
  // The closed lower jaw's tinted inner surfaces remain ordinary RGB.
  const blind=(tint,x,u)=>{
   const m=.31*Math.sin(36*x+8*Math.sin(11*u))+.35*Math.sin(27*u+13*x)+.24*Math.sin(85*x+67*u);
   const fine=Math.sin(540*x+50*u)*Math.sin(359*u+10.5*Math.sin(280*x));
   const fleck=Math.sin(128*x+14*Math.sin(22*u))*Math.sin(94*u+25*x);
   const t=.57+.32*m+.07*fine+.10*fleck;
   return tint.multiply(new Color().setRGB(.86+.064*t,.81+.073*t,.71+.09*t,'srgb'));
  };
  s.lane=0;
  const low=profile.jaw;
  const crown=s.v(profile.innerJaw[0],blind(C('#e9dabe'),0,.035));
  const sole=s.v(profile.innerJaw[1],blind(C('#d8cdb7'),0,.044));
  const pos=low.map(p=>s.v(p,blind(white.clone().multiplyScalar(.88),p[0],.5-p[2])));
  for(let j=0;j<pos.length;j++){const k=(j+1)%pos.length;s.t(crown,pos[j],pos[k]);s.t(sole,pos[k],pos[j]);}
  for(const [x,u,w,h] of profile.bumps){
   lensSurface(s,[x,hood(u,x)-.0035,.5-u],[w,h,w*.77],chart(x,u,true),v=>white.clone().multiplyScalar(1.035-.058*v),lod.bump[0],lod.bump[1]);
  }
  s.lane=3;
  for(const [x,u,size] of profile.eyes){
   const y=hood(u,x);
   const iris=C('#605233'),crease=C('#423e2d'),surround=C('#65604a');
   lensSurface(s,[x,y-.0015,.5-u],[size*1.26,.010,size*1.05],null,
    (v,t=0)=>pupil.clone().lerp(iris,smooth(.37,.58,v)).lerp(crease,smooth(.71,.83,v)).lerp(surround,.8*smooth(.88,1,v)).multiplyScalar(.91+.09*Math.sin(t*2+1.24)),lod.eye[0],lod.eye[1]);
  }
 }
 function longFin(s,sg){
  const dorsal=sg<0,[begin,end]=dorsal?fins.dorsal:fins.anal;
  const rays=profile.rays[dorsal?0:1],steps=Math.ceil(rays/lod.rayStep);
  const band=[];
  for(let j=0;j<=steps;j++){
   const f=j/steps,u=lerp(begin,end,f),[,l,r,,,c]=row(u),root= c+sg*(dorsal?l:r);
   const a=.007+(dorsal?.049:.046)*smooth(0,.54,f)*(1-.91*smooth(.77,1,f));
   const waves=.91+.09*Math.sin(3.6*f+1)+.055*Math.sin(f*45.5);
   const pts=[];
   for(const [frac,y] of [[0,.0009],[.61,.002],[1,0],[.60,-.002],[0,-.0009]]){
    const p=[root+sg*(frac*a*waves-.006),y,.5-u-frac*(.014+.012*f)];
    const ray=near?Math.sin(Math.PI*(j*.81+.09))**2:.48;
    const tint=darkFin.clone().lerp(paleFin,(y<0?.68:.29)+(1-frac)*.19)
      .multiplyScalar(.91+.12*ray+.052*Math.sin(j*.43));
    pts.push(s.v(p,tint));
   }
   if(j)for(let k=0;k<pts.length-1;k++){
    const b=band[j-1];s.q(b[k],pts[k],pts[k+1],b[k+1],sg>0);
   }
   band.push(pts);
  }
 }
 function leaf(s,pivot,width,span,count,culm,skin,restAngle){
  const cos=Math.cos(restAngle),sin=Math.sin(restAngle),rest=p=>{
   const y=p[1]-pivot[1],z=p[2]-pivot[2];
   return [p[0],pivot[1]+y*cos-z*sin,pivot[2]+y*sin+z*cos];
  };
  const tip=j=>{
   const a=-1+2*j/count,q=Math.abs(a),taper=Math.sqrt(Math.max(0,1-q*q));
   return [pivot[0]+width*a,pivot[1]+skin*.008*taper,pivot[2]-span*(.49+.51*taper)];
  };
  const inx=s.v(pivot,darkFin);
  let last=null;
  for(let j=0;j<=count;j++){
   const p=tip(j),a=(j/count-.5)*2;
   // The blind pectoral/pelvic fins are present, but pale translucence is
   // represented with light vertex reflectance, not dark discs or an alpha hole.
   const tint=skin===-1?white.clone().lerp(paleFin,.58+.18*a*a):paleFin.clone().lerp(darkFin,.53+.19*a*a);
   tint.multiplyScalar(.91+(j%3===0?.14:.066));
   const b=s.v(rest(p),tint),c=s.v(rest(p.map((q,k)=>lerp(pivot[k],q,.54)+(k===1?culm*(1-a*a):0))),tint.clone().multiplyScalar(1.16));
   if(last){s.t(inx,last[1],c);s.q(last[1],last[0],b,c);}
   last=[b,c];
  }
 }
 function caudalFin(s){
  const n=lod.tail,peduncle=C('#77704f');
  let row=null;
  // The entire front edge is seated inside the peduncle: the rounded plate
  // is not attached at just one point.
  for(const [v,breadth] of [[0,.021],[.155,.024],[.34,.035],[.60,.059],[1,.060]]){
   const next=[];
   for(let j=0;j<=n;j++){
    const u=j/n,q=2*u-1,ray=.095*Math.cos(q*Math.PI*5),rim=tail.inset*v**2*Math.abs(q)**(tail.rimPower??1.8);
    const pos=[anchors.tail[0]+breadth*q*tail.width,.006*Math.sin(Math.PI*v)*(1-q*q)*(1+ray),lerp(tail.root[2],anchors.tail[2],v)+rim];
    const tone=peduncle.clone().lerp(paleFin,(.41+.20*(1-Math.abs(q)))*smooth(0,.57,v)).multiplyScalar(.98+ray*(near?1:.69)*smooth(.15,.62,v)-.14*v**3);
    next.push(s.v(pos,tone));
   }
   if(row)for(let j=0;j<n;j++)s.q(row[j],next[j],next[j+1],row[j+1]);
   row=next;
  }
 }
 const surface=new FlatGeometry(profile);
 body(surface);jawAndCheek(surface);
 surface.lane=2;
 longFin(surface,-1);longFin(surface,1);caudalFin(surface);
 for(const [finName,count] of [['pectoral',lod.paired[0]],['pelvic',lod.paired[1]]]){
  for(const {seat,width,span,crown,side} of fins[finName])leaf(surface,seat,width,span,count,crown,side,side*.17*(finName==='pelvic'?.59:1));
 }
 return surface.attributes();
}

export function buildLandedFlatfish(id,near){
 const {p,n,c,m,index,mouthVertex}=buildFlatfishSurface(id,near);
 const mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
 mesh.mouth=retainFishMouth(p,[mouthVertex]);
 return mesh;
}


// Paper projection uses the same ocular chart as the tackle shader.
// Interpolate chart coordinates before shading, since they are not RGB.
export function flatfishInk(x,page,pixel,plaice,out) {
  const ocular=page<1.5, u=ocular?page:page-2;
  const m=.31*Math.sin(36*x+8*Math.sin(11*u))+.35*Math.sin(27*u+13*x)+.24*Math.sin(85*x+67*u);
  const fine=Math.sin(540*x+50*u)*Math.sin(359*u+10.5*Math.sin(280*x));
  const fleck=Math.sin(128*x+14*Math.sin(22*u))*Math.sin(94*u+25*x);
  const t=.57+.32*m+.07*fine*(1-smooth(.001,.005,pixel))+.1*fleck*(1-smooth(.005,.016,pixel));
  let r=.86+.064*t,g=.81+.073*t,b=.71+.09*t;
  if(ocular){
    const gx=x*15, gu=u*14, ix=Math.floor(gx), iu=Math.floor(gu);
    const key=(7*ix+11*iu+3*ix*iu)*.173, hash=key-Math.floor(key);
    const spin=hash*17+.37, phase=spin-Math.floor(spin);
    const distance=Math.hypot(gx-ix-.5-.43*(hash-.5),.87*(gu-iu-.5-.43*(phase-.5)));
    const radius=.1+.11*phase, softness=.04+Math.min(.18,7*pixel);
    const face=smooth(.1,.20,u)*(1-smooth(.75,.86,u));
    const spot=(1-smooth(radius-softness,radius+softness,distance))*smooth(.16,.44,hash)*face*(1-smooth(.024,.063,pixel));
    r=lerp(plaice?.386+.22*t:.358+.19*t,plaice?.67+.202*phase:.23+.16*phase,.95*spot);
    g=lerp(plaice?.366+.21*t:.347+.19*t,plaice?.256+.14*phase:.212+.14*phase,.91*spot);
    b=lerp(plaice?.25+.222*t:.28+.173*t,plaice?.11+.069*phase:.16+.12*phase,.89*spot);
  }
  out[0]=((r+.055)/1.055)**2.4*white.r;
  out[1]=((g+.055)/1.055)**2.4*white.g;
  out[2]=((b+.055)/1.055)**2.4*white.b;
}
