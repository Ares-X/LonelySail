import {BufferGeometry,Color,Float32BufferAttribute,Group,Matrix3,Object3D,SphereGeometry,Vector3} from 'three';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import {buildFishSkeleton, sampleFishSection} from './fish-visual-skeleton.js';
import {fishCoat} from './fish-coat.js';
import {retainFishMouth} from './fish-mesh-surface.js';
import {appendFinFilament} from './fish-fin-filament.js';
import {sparidPaint} from './fish-appearance.js';
// Two adult forks and a common continuous-dorsal hull; shared by the catch view and journal.
const blackStations=[
 // z, halfwidth, dorsal radius, ventral radius, axis y.
 [.500,.006,.006,.003,.013],[.486,.019,.022,.010,.012],
 [.462,.035,.048,.026,.012],[.425,.048,.076,.052,.015],
 [.380,.060,.111,.081,.014],[.332,.071,.149,.115,.010],
 [.279,.077,.172,.142,.007],[.225,.080,.187,.163,.004],
 [.167,.078,.192,.175,.000],[.108,.075,.192,.176,-.003],
 [.041,.069,.183,.170,-.002],[-.031,.061,.167,.151,-.001],
 [-.105,.052,.141,.129,0],[-.178,.043,.113,.101,0],
 [-.247,.033,.083,.070,.002],[-.307,.024,.059,.047,.001],
 [-.363,.019,.038,.032,0],[-.412,.016,.032,.027,0],
];

const blackBream=Object.freeze({
 dorsal:[11,11],anal:[3,8],stations:blackStations,paint:sparidPaint.blackBream,hookedMesh:true,flankPattern:true});
// Authoring dimensions based on the A. latus form, not fishing weights.
// Near the adult end this profile loses relative depth while length grows.
// The scale is modelling input, not an age assignment or wild estimate.
const yellowStations=[
 [.500,.006,.007,.004,.013],[.486,.021,.026,.013,.012],
 [.462,.038,.055,.031,.011],[.425,.054,.084,.063,.012],
 [.380,.066,.117,.102,.011],[.332,.076,.158,.132,.006],
 [.279,.080,.181,.160,.003],[.225,.079,.188,.172,.001],
 [.167,.074,.185,.175,-.001],[.108,.069,.178,.174,-.002],
 [.041,.064,.167,.166,-.002],[-.031,.058,.150,.150,-.001],
 [-.105,.049,.130,.127,-.001],[-.178,.039,.106,.102,0],
 [-.247,.031,.081,.074,.001],[-.307,.023,.059,.052,.001],
 [-.363,.018,.039,.036,.001],[-.412,.016,.028,.032,0],
];
const yellowfinBream=Object.freeze({
 dorsal:[11,11],anal:[3,8],stations:yellowStations,relativeDepth:[1.08,.954],
 analSpines:[.026,.154,.105],caudalStretch:[.88,1.09],paint:sparidPaint.yellowfinBream});

// Pagrus major: one continuous XII/10 dorsal, III/8 anal. Sections are
// normalized author proportions (not the game's length/feeding data).
const redBream=Object.freeze({
 dorsal:[12,10],anal:[3,8],caudalStretch:[.98,1.04],analSpines:[.026,.084,.076],
 stations:[
  [.500,.007,.008,.005,.014],[.486,.019,.024,.011,.014],
  [.462,.035,.055,.025,.014],[.425,.051,.089,.047,.015],
  [.380,.065,.124,.077,.014],[.332,.075,.159,.113,.010],
  [.279,.081,.183,.143,.007],[.225,.084,.195,.169,.004],
  [.167,.083,.199,.183,.001],[.108,.080,.196,.187,-.001],
  [.041,.075,.184,.184,-.002],[-.031,.067,.166,.171,-.001],
  [-.105,.055,.142,.148,0],[-.178,.044,.114,.118,.001],
  [-.247,.034,.085,.083,.002],[-.307,.026,.058,.051,.002],
  [-.363,.020,.037,.034,.001],[-.412,.017,.030,.028,0],
 ],
 paint:sparidPaint.redBream,
});

// Evynnis cardinalis reuses the sparid cross-section strategy. The third
// and fourth hard rays extend independently; the soft dorsal remains joined.
const threadfinPorgy=Object.freeze({
 ...redBream,relativeDepth:[.84,.92],dorsal:[12,10],anal:[3,9],analSpines:[.020,.079,.072],
 caudalStretch:[.95,.96],dorsalFilaments:[
  {ray:3,radius:.0028,curve:[[.057,-.010],[.115,-.038]]},
  {ray:4,radius:.0034,curve:[[.082,-.012],[.171,-.058]]},
 ],
 paint:{palette:['#8f514b','#bb7467','#e8c7b9','#935e54','#674642','#975c55','#ab6d63']},
});

function makeBreamFamily(PROFILE){
const C=x=>new Color(x);
const V=(x,y,z)=>new Vector3(x,y,z);
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)), lerp=(a,b,t)=>a+(b-a)*t;
const smooth=(l,h,x)=>{const q=clamp((x-l)/(h-l));return q*q*(3-2*q);};
const tau=Math.PI*2;
const fork=[0,0,-.5],jawHinge=[0,-.022,.384];
const lods=[
 {sides:44,jawSides:24},
 {sides:12,jawSides:8,keep:(i,n)=>i<5||i===7||i===9||i===n-1||i%2===0},
];
const [dark,flank,belly,gill,rayDark,dullFin,warmFin]=PROFILE.paint.palette.map(C);
const bodyCoat=fishCoat.sparid(dark,flank,belly);

function skin(rows,z,t,out=0){
 const [,w,h,v,y]=sampleFishSection(rows,z), a=Math.sin(t),b=Math.cos(t);
 const crest=smooth(.335,.395,z)*(1-smooth(.459,.492,z)); // Firm interorbital crest.
 const contour=1-.16*b*b+.10*crest*Math.cos(4*t);
 return [a*(w*contour+out),y+b*((b>=0?h:v)+out),z];
}
// Sample the rendered tessellated flank, not the smooth station interpolation.
// Seats remain on the coarse triangle plane when the far model loses sections.
function flankOnBody(rows,n,z,t,offset=0){
 const a=((t%tau)+tau)%tau*n/tau,j=Math.floor(a),jr=a-j;
 let k=0;while(k<rows.length-2&&z<rows[k+1][0])k++;
 const q=clamp((rows[k][0]-z)/(rows[k][0]-rows[k+1][0]));
 const t0=j*tau/n,t1=(j+1)*tau/n,z0=rows[k][0],z1=rows[k+1][0];
 const top=jr+q<=1;
 const p0=skin(rows,top?z0:z1,top?t0:t1),p1=skin(rows,z0,t1),p2=skin(rows,z1,t0);
 const w1=top?jr:1-q,w2=top?q:1-jr,w0=1-w1-w2;
 return [p0[0]*w0+p1[0]*w1+p2[0]*w2+offset*Math.sin(t),
  p0[1]*w0+p1[1]*w1+p2[1]*w2+offset*Math.cos(t),z];
}
// Import the actual body triangle, not the smooth analytic skin at its centre.
// The interpolation is re-evaluated from the same pose's Float32 positions and
// normals. The socket enters the body, while the existing fin mesh and angles
// remain unchanged. No world-space scaling, synthetic vertices, or per-pose ray cast.
function bindPelvicSocket(rows,nBody,g,z,phase){
 const col=((phase%tau)+tau)%tau*nBody/tau, j=Math.floor(col), across=col-j;
 let k=0;while(k<rows.length-2&&z<rows[k+1][0])k++;
 const along=(rows[k][0]-z)/(rows[k][0]-rows[k+1][0]);
 const first=across+along<=1, at=(k*nBody+j)*6+(first?0:3);
 const indices=Array.from(g.index.array.subarray(at,at+3));
 const bary=first?[1-across-along,across,along]:[1-along,across+along-1,1-across];
 const p=g.getAttribute('position'),n=g.getAttribute('normal'),normal=V(0,0,0),temp=V(0,0,0);
 const socketDepth=.0015;
 return target=>{
  target.set(0,0,0);normal.set(0,0,0);
  for(let i=0;i<3;i++){
   target.addScaledVector(temp.fromBufferAttribute(p,indices[i]),bary[i]);
   normal.addScaledVector(temp.fromBufferAttribute(n,indices[i]),bary[i]);
  }
  target.addScaledVector(normal.normalize(),-socketDepth);
 };
}
function geom(p,i,c,uv,name){
 const g=new BufferGeometry();g.name=name;g.setAttribute('position',new Float32BufferAttribute(p,3));
 g.setAttribute('color',new Float32BufferAttribute(c,3));if(uv)g.setAttribute('uv',new Float32BufferAttribute(uv,2));
 g.setIndex(i);g.computeVertexNormals();return g;
}
function body(rows,n,name,mouth=null){
 const p=[],c=[],uv=[],i=[];
 for(const [z] of rows)for(let j=0;j<n;j++){
  const t=j/n*tau;
  const up=Math.cos(t);
  p.push(...skin(rows,z,t));c.push(...bodyCoat(z,up).toArray());uv.push((z+.412)/.912,.5+.5*up);
 }
 for(let r=0;r<rows.length-1;r++)for(let j=0;j<n;j++){
  const a=r*n+j,b=r*n+(j+1)%n;i.push(a,b,a+n,b,b+n,a+n);
 }
 for(const [isBack,k] of [0,rows.length-1].entries()){
  const j=p.length/3,z=rows[k][0];
  p.push(...(!isBack && mouth ? mouth : [0,rows[k][4],z]));
  c.push(...gill.toArray());uv.push((z+.412)/.912,.5);
  for(let t=0;t<n;t++){const q=k*n+t,r=k*n+(t+1)%n;i.push(...(isBack?[j,q,r]:[j,r,q]));}
 }
 return geom(p,i,c,uv,name);
}
function makeMembrane(pairs,name,attached,near){
 const p=[],i=[],c=[],uv=[];
 for(let k=0;k<pairs.length;k++){
  const [a,b,crest]=pairs[k],u=k/(pairs.length-1);p.push(...a,...b);uv.push(u,0,u,1);
  c.push(...rayDark.toArray(),...dullFin.clone().lerp(rayDark,.38+.23*(crest?1:0)).toArray());
  if(k){const j=(k-1)*2;i.push(j,j+1,j+2,j+2,j+1,j+3);}
 }
 for(const {root,point,filament} of attached){
  appendFinFilament(root,point,filament,near,(v,u)=>{
   const idx=p.length/3;p.push(...v);uv.push(.5,1);
   c.push(...dullFin.clone().lerp(rayDark,.27+.26*u).toArray());return idx;
  },(a,b,d)=>i.push(a,b,d));
 }
 return geom(p,i,c,uv,name);
}
function medianFin({upper,counts:[first,second],span:zz,spines,filaments},rows,near){
 const N=first+second,sg=upper?1:-1;
 const pairs=[], rays=[],attached=[];
 function pair(f,k,peak=true,anchor=false){
  const z=lerp(...zz,f), top=skin(anchor?stations:rows,z,upper?0:Math.PI)[1], hard=k<first;
  const amp=upper?(hard?(.060+.031*Math.sin(clamp(f*2.2)*Math.PI)):(.062-.012*clamp((f-.5)*2))):
    (hard?spines[k]:.057*(1-f*.36));
  const envelope=smooth(0,.079,f)*(1-smooth(.83,1,f));
  const h=.003+amp*envelope*(peak?1:hard?.78:.88), swept=upper?(hard?.012:.032):.032;
  return [[0,top-.009*sg,z],[0,top+sg*h,z-swept*Math.sin(Math.PI*f)],hard];
 }
 for(let j=0;j<=N;j++){
  const f=j/N,filament=filaments?.find(ray=>ray.ray===j+1),row=pair(f,j,true,!!filament);
  if(filament)attached.push({root:2*pairs.length+1,point:row[1],filament});
  pairs.push(row);
  if(j<N)rays.push(pair(f,j));
  if(j<N&&(near||j<first)&&j<first)pairs.push(pair(f+.49/N,j,false));
 }
 return {mesh:makeMembrane(pairs,upper?(filaments?'continuous dorsal with filaments':'continuous dorsal 11/11'):'anal spines and soft edge',attached,near),rays};
}
function fan(root,rim,palette,name){
 const p=root.concat(rim.flat()),n=rim.length,i=[],c=palette(0).toArray(),uv=[.5,0];
 for(let j=0;j<n;j++){if(j)i.push(0,j,j+1);c.push(...palette((j+1)/n).toArray());uv.push(j/(n-1),1);}
 return geom(p,i,c,uv,name);
}
// Monotone cubic tangents round the fin outline, with no overshoot beyond
// anatomical control points. In particular, the actual fork seat stays exact.
function rimAt(controls,k,f){
 const a=controls[k],b=controls[k+1];
 const tangent=(x,y)=>x*y<=0?0:2*x*y/(x+y);
 const f2=f*f,f3=f2*f;
 return a.map((v,i)=>{
  const d=b[i]-v;
  const l=k?tangent(v-controls[k-1][i],d):d;
  const rr=k+2<controls.length?tangent(d,controls[k+2][i]-b[i]):d;
  return v+(3*f2-2*f3)*d+(f3-2*f2+f)*l+(f3-f2)*rr;
 });
}
// One editable closed fin mesh. Two cambered faces grow together at the
// thin rim; fine rays are relief, not a dark line drawn through the polygon.
function thinFin({name,root,rim,near,normal=1,pectoral=false}){
 const subdiv=near?2:1,n=(rim.length-1)*subdiv,bands=near?3:2;
 const p=[],i=[],c=[],uv=[],shared=new Map();
 const vertex=(xyz,col,u,v)=>{const j=p.length/3;p.push(...xyz);c.push(...col.toArray());uv.push(u,v);return j;};
 const ct=vertex(root,pectoral?dullFin:rayDark,.5,0);
 const shape=[];
 for(let j=0;j<=n;j++){
  const k=Math.min(rim.length-2,Math.floor(j/subdiv));
  shape.push(rimAt(rim,k,j/subdiv-k));
 }
 const palette=(u,v,rib)=>{
  const base=pectoral?dullFin.clone().lerp(warmFin,.24*u):rayDark.clone().lerp(dullFin,.34*Math.sin(Math.PI*u));
  return base.multiplyScalar((pectoral?.98:1)+.12*Math.sin(Math.PI*v)+.07*rib-.05*smooth(.79,1,v));
 };
 for(const side of [1,-1]){
  const rings=[];
  for(let b=1;b<=bands;b++){
   const v=b/bands, ring=[];
   for(let j=0;j<=n;j++){
    const u=j/n,key=b+':'+j,edge=b===bands||j===0||j===n;
    if(edge&&shared.has(key)){ring.push(shared.get(key));continue;}
    const xyz=root.map((w,q)=>lerp(w,shape[j][q],v));
    const envelope=Math.sin(Math.PI*v)*Math.sin(Math.PI*u);
    const rays=Math.max(0,Math.cos(tau*(pectoral?9:15)*u))**8;
    const thick=(pectoral?.0019:.00155)*(.42+.58*(1-v))+(near?.00065:.00015)*rays;
    xyz[0]+=normal*envelope*((pectoral?.0085:.0042)+side*thick);
    if(pectoral)xyz[1]+=.0035*envelope;
    const idx=vertex(xyz,palette(u,v,near?rays:0),u,v);ring.push(idx);
    if(edge)shared.set(key,idx);
   }
   rings.push(ring);
   const face=(a,b,c)=>{if(normal*side>0)i.push(a,b,c);else i.push(a,c,b);};
   for(let j=0;j<n;j++){
    if(b===1){face(ct,ring[j],ring[j+1]);continue;}
    const inn=rings[b-2];
    // Keep one face-specific vertex in each corner triangle so the joined
    // thin rim does not contain duplicate triangles or a four-sided edge.
    if(j===0&&b===bands){face(inn[j],ring[j],inn[j+1]);face(inn[j+1],ring[j],ring[j+1]);}
    else{face(inn[j],ring[j],ring[j+1]);face(inn[j],ring[j+1],inn[j+1]);}
   }
  }
 }
 return geom(p,i,c,uv,name);
}
function cutBones(list,near){
 const g=[],k=[],col=[];
 for(const [root,end,hard] of list){
  // Fixed tented cross-section roots and needle tip. Compacted into one structural mesh.
  if(!hard&&!near)continue;
  const n=g.length/3, r=hard?(near?.0032:.0028):.0018,
    base=V(...root).lerp(V(...end),.2), mid=V(...root).lerp(V(...end),.68);
  g.push(base.x-r,base.y,base.z+r*.65,base.x+r,base.y,base.z+r*.65,
    mid.x-r*.53,mid.y,mid.z+r*.29,mid.x+r*.53,mid.y,mid.z+r*.29,...end);
  const gray=(hard?rayDark:dullFin).clone().multiplyScalar(1.07);
  for(let j=0;j<5;j++)col.push(...gray.toArray());
  k.push(n,n+1,n+2,n+2,n+1,n+3,n+2,n+3,n+4);
 }
 return geom(g,k,col,null,'shared dorsal and anal rays');
}
function add(parent,geometry,lane,pos=[0,0,0]){
 const part=new Object3D();
 part.geometry=geometry;part.lane=lane;part.position.set(...pos);parent.add(part);
 return part;
}
// Model a single mean proportional recipe per tier. The native draw
// applies the actual player's fork length, never the cache.
const depth=PROFILE.relativeDepth ? lerp(...PROFILE.relativeDepth,.5) : 1;
const stations=PROFILE.relativeDepth ? PROFILE.stations.map(([z,w,h,v,y])=>[z,w,h*depth,v*depth,y]) : PROFILE.stations;
 const tailRim=[
  [0,.030,-.409],[.001,.073,-.452],[.0021,.105,-.518],[.003,.113,-.546],[.002,.104,-.554],
  [.001,.084,-.547],[0,.053,-.529],[0,.025,-.509],fork,
  [-.0003,-.026,-.506],[-.001,-.05,-.524],[-.0014,-.075,-.543],[-.002,-.098,-.552],
  [-.002,-.109,-.544],[-.001,-.102,-.519],[0,-.077,-.46],[0,-.024,-.408],
 ];
 const caudal=PROFILE.caudalStretch ? tailRim.map(([x,y,z])=>[x,y,z<=-.5?-.5+(z+.5)*PROFILE.caudalStretch[y>=0?0:1]:z]) : tailRim;
const recipe={
 sections:stations,lods,
 anchors:{mouth:[0,stations[0][4],stations[0][0]],jaw:jawHinge,tail:fork},
 fins:{
  dorsal:{upper:true,counts:PROFILE.dorsal,span:[.268,-.310],filaments:PROFILE.dorsalFilaments},
  anal:{upper:false,counts:PROFILE.anal,span:[-.042,-.324],spines:PROFILE.analSpines??[.027,.078,.067]},
  pectoral:{seat:[.226,1.71,-.008]},pelvic:{seat:[.170,2.66]},
 },
 tail:{root:[0,0,-.403],rim:caudal},
};

return function build(near){
 const {sections:rows,anchors,fins,tail:tailShape,lod}=buildFishSkeleton(recipe,near);
 const root=new Group(),skinMaterial=1,finMaterial=2,eyeMaterial=3;
 const core=add(root,body(rows,lod.sides,'cast ellipsoidal hull',anchors.mouth),skinMaterial);
 const mouthVertex=rows.length*lod.sides; // The front cap centre is the first vertex after the body rings.
 const d=medianFin(fins.dorsal,rows,near),a=medianFin(fins.anal,rows,near);
 add(root,d.mesh,finMaterial);const anal=add(root,a.mesh,finMaterial);
 add(root,cutBones([...d.rays,...a.rays],near),finMaterial);

 const rim=tailShape.rim.map((v,i)=>i===(tailShape.rim.length-1)/2?anchors.tail:v);
 const tail=add(root,thinFin({name:'curved caudal membrane and actual fork',near,root:tailShape.root,rim}),finMaterial);
 const margin=PROFILE.paint.caudalMargin;
 if(margin){
  const {color:c,uv}=tail.geometry.attributes;
  const rimTint=C(margin.colour),rgb=C(0),segments=tailShape.rim.length-1;
  for(let i=0;i<c.count;i++){
   // u moves toward the ventral edge of the caudal rim; v starts
   // at the peduncle. Do not bleach the lower membrane or the fork itself.
   const column=uv.getX(i)*segments,k=Math.floor(column);
   const edge=lerp(smooth(.765,.995,k/segments),smooth(.765,.995,(k+1)/segments),column-k);
   const mix=margin.strength*edge*clamp(2*uv.getY(i)-1);
   if(!mix)continue;
   rgb.fromBufferAttribute(c,i).lerp(rimTint,mix);
   c.setXYZ(i,rgb.r,rgb.g,rgb.b);
  }
 }
 const jr=[[.498,.012,.002,.010,.005],[.480,.021,.003,.014,.002],[.448,.031,.007,.019,-.006],[.416,.040,.017,.025,-.019],[.381,.043,.016,.021,-.025]];
 const jg=body(jr,lod.jawSides,'articulated lower jaw');jg.translate(...anchors.jaw.map(q=>-q));
 const jaw=add(root,jg,skinMaterial,anchors.jaw);jaw.rotation.x=-.065;
 const fins2=[];
 for(const side of [-1,1]){
  const eyeG=new SphereGeometry(1,near?18:9,near?12:6),p=eyeG.attributes.position, Cs=[];
  for(let i=0;i<p.count;i++){
   const rad=Math.hypot(p.getY(i)+.07,p.getZ(i)-.036), pupil=C('#121919'),iris=C('#bc9b55'), edge=C('#333a38');
   Cs.push(...pupil.lerp(iris,.92*smooth(.42,.59,rad)).lerp(edge,.83*smooth(.85,1,rad)).toArray());
  }
  eyeG.setAttribute('color',new Float32BufferAttribute(Cs,3));
  const eye=add(root,eyeG,eyeMaterial,skin(rows,.373,side*.985,.0035));eye.scale.set(.0088,.022,.024);
  const ps=[],cl=[],is=[],nBody=lod.sides,N=near?72:12;
  for(let j=0;j<=N;j++){
   const f=j/N,t=side*(.47+1.99*f),z=.315-.047*Math.sin(Math.PI*.97*f);
   const wave=Math.sin(Math.PI*f), relief=.0006+.0016*wave**1.35;
   // The plate lies in the skin along its front, stands off it behind and drops into a dark slit.
   // It tapers into the cheek at both ends.
   for(const [d,h,shade] of [[.002+.022*wave,-.0004,1],[.002+.010*wave,relief*.8,1],[.001,relief,1.03],[-.0012*wave,.0004,.34]]){
    ps.push(...flankOnBody(rows,nBody,z+d,t,h));
    cl.push(...bodyCoat(z+d,Math.cos(t)).multiplyScalar(lerp(1,shade,Math.min(1,2.5*wave))).toArray());
   }
   if(j)for(let k=0;k<3;k++){const i=(j-1)*4+k;if(side>0)is.push(i,i+1,i+4,i+1,i+5,i+4);else is.push(i,i+4,i+1,i+1,i+4,i+5);}
  }
  add(root,geom(ps,is,cl,null,'gill cover'),skinMaterial);
  const [px,pt,inset]=fins.pectoral.seat,[vx,vt]=fins.pelvic.seat;
  const pc=flankOnBody(rows,nBody,px,side*pt,inset),pel=bindPelvicSocket(rows,nBody,core.geometry,vx,side*vt);
  const wing=add(root,thinFin({name:'paired rooted blade and curved membrane',near,normal:side,
   pectoral:true,root:[0,0,.009],rim:[
    [side*.008,.017,.010],[side*.024,.022,-.036],[side*.055,.015,-.089],[side*.079,.003,-.156],
    [side*.096,-.016,-.217],[side*.098,-.027,-.244],[side*.082,-.053,-.222],
    [side*.058,-.072,-.176],[side*.032,-.068,-.102],[side*.013,-.045,-.036],[side*.006,-.024,.003],
   ]}),finMaterial,pc);
  const low=add(root,fan([0,0,0],[[side*.010,-.02,-.041],[side*.024,-.052,-.137],
    [side*.017,-.039,-.105],[side*.006,-.017,-.040]],u=>rayDark.clone().lerp(dullFin,.44*u),'pelvic fin'),finMaterial);
  // The rest pose already needs the pelvic anchor embedded in the actual
  // tessellated body (different triangle planes for the two quality levels).
  pel(low.position);
  wing.rotation.set(.065,-side*.12,side*.082);
  fins2.push(wing,low);
 }
 const lower=PROFILE.paint.lowerFin;
 if(lower){
  const gold=C(lower.colour);
  for(const part of [tail,...fins2,...(lower.anal ? [anal] : [])]){
   const {position:p,color:c,uv}=part.geometry.attributes;
   for(let i=0;i<p.count;i++){
    // Match the established material: roots, dorsal and upper tail stay
    // neutral; only the lower tail and paired-fin membranes take gold.
    const tint=part===tail ? lower.tail*smooth(.005,.071,-p.getY(i)) : (part===anal ? lower.anal : lower.paired)*smooth(.08,.57,uv.getY(i));
    const rgb=C(0).fromArray(c.array,3*i).lerp(gold,tint);
    c.setXYZ(i,rgb.r,rgb.g,rgb.b);
   }
  }
 }
 root.updateMatrixWorld(true);
 const vCount=root.children.reduce((n,x)=>n+x.geometry.attributes.position.count,0);
 const iCount=root.children.reduce((n,x)=>n+x.geometry.index.count,0);
 const p=new Float32Array(vCount*3),n=new Float32Array(vCount*3),c=new Float32Array(vCount*3);
 const m=new Float32Array(vCount),indices=new Uint16Array(iCount);
 const vertex=new Vector3(),normal=new Vector3(),normalMatrix=new Matrix3();
 let base=0,next=0;
 // Author objects preserve the parts and smooth normals; the runtime
 // submits one indexed tackle draw, not fourteen material draws.
 for(const part of root.children){
  const g=part.geometry,{position,normal:direction,color}=g.attributes,size=position.count;
  normalMatrix.getNormalMatrix(part.matrixWorld);
  for(let v=0;v<size;v++){
   const q=(base+v)*3;
   vertex.fromBufferAttribute(position,v).applyMatrix4(part.matrixWorld).toArray(p,q);
   normal.fromBufferAttribute(direction,v).applyNormalMatrix(normalMatrix).toArray(n,q);
   c[q]=color.getX(v);c[q+1]=color.getY(v);c[q+2]=color.getZ(v);m[base+v]=part.lane;
  }
  for(const i of g.index.array)indices[next++]=base+i;
  base+=size;
  g.dispose();
 }
 return {p,n,c,m,index:indices,mouthVertex};
};
}

export const landedSparidProfiles=Object.freeze({'black-bream':blackBream,'yellowfin-seabream':yellowfinBream,'red-bream':redBream,'threadfin-porgy':threadfinPorgy});
const landedSparids=new Map(Object.entries(landedSparidProfiles).map(([id,data])=>[id,makeBreamFamily(data)]));
export const buildSparidSurface=(id,near)=>landedSparids.get(id)(near);

export function buildLandedSparid(id,near){
 const {p,n,c,m,index,mouthVertex}=buildSparidSurface(id,near);
 const mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
 if(landedSparidProfiles[id].hookedMesh)mesh.mouth=retainFishMouth(p,[mouthVertex]);
 return mesh;
}
