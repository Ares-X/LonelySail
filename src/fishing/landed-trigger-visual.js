import { BufferAttribute,BufferGeometry,Color } from 'three';
import { lerp,smooth,TAU } from '../core/math.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { fishCoat } from './fish-coat.js';
import { buildFishSkeleton,sampleFishSection } from './fish-visual-skeleton.js';

const lods=[
 {sides:24,spine:7,web:[0,.38,.72,1],tail:16,eye:12,pectoral:14},
 {sides:12,spine:5,web:[0,.54,1],tail:8,eye:8,pectoral:7,keep:(i,n)=>i<4 || i===n-1 || i%2===0},
];
const adult={
 lods,paper:true,sections:[
  [0,.012,.007,.010,-.067],[.018,.021,.018,.016,-.065],[.058,.028,.043,.031,-.055],
  [.111,.039,.078,.050,-.039],[.162,.049,.115,.084,-.014],[.221,.060,.150,.114,-.002],
  [.287,.068,.168,.144,.003],[.354,.074,.176,.171,.003],[.431,.076,.174,.169,.001],
  [.504,.075,.158,.164,-.002],[.582,.066,.137,.147,-.004],[.654,.054,.109,.115,-.006],
  [.725,.043,.077,.082,-.008],[.785,.030,.047,.049,-.009],[.839,.022,.031,.031,-.008],
  [.875,.019,.028,.029,-.008],
 ],
 anchors:{mouth:[0,-.053,.500],jaw:[0,-.069,.435],tail:[0,-.008,-.500]},
 eye:[.202,.64,.024,.021],groove:[.138,.0095],gill:[.347,1.34,.51],snoutLift:.013,
 fins:{
  spines:[[.292,.104,.008,.021],[.316,.062,.0045,.024],[.342,.025,.0041,.015]],
  back:{span:[.476,.806],height:[[0,0],[.10,.084],[.20,.105],[.40,.083],[.62,.051],[.81,.027],[1,0]],rays:24,side:1},
  belly:{span:[.535,.818],height:[[0,0],[.10,.068],[.20,.087],[.41,.071],[.63,.042],[.80,.020],[1,0]],rays:21,side:-1},
  pec:[.383,1.60,.106,.028],scute:[.409,.0148,4,.014,.008],
 },
 tail:{root:[0,-.008,-.349],span:.096,edge:[[0,0],[.33,.011],[.63,.007],[.82,-.012],[1,-.031]]},
 tones:['#777b7a','#47484f','#4d535e','#81878b','#554b47'],coat:{base:[.287,.326,.361],backLoss:[.081,.078,.079],bellyLift:[.174,.171,.154],lineLoss:[.017,.017,.020]},
 mark:[.060,.071],scaleSpecks:{colour:'#b0bcb8',count:12,radius:[.0066,.0098],farMix:.00048},jawWidth:.028,
};
const filefish={
 lods,paper:true,sections:[
  [0,.008,.004,.006,-.082],[.023,.011,.013,.013,-.077],[.057,.016,.032,.025,-.067],
  [.103,.021,.054,.038,-.053],[.155,.027,.079,.054,-.034],[.203,.036,.106,.073,-.017],
  [.254,.045,.130,.107,-.008],[.316,.048,.143,.131,-.003],[.382,.049,.151,.158,0],
  [.444,.0496,.156,.1664,-.005],[.51,.047,.156,.159,-.008],[.566,.040,.131,.137,-.009],
  [.625,.031,.111,.091,-.009],[.685,.024,.086,.061,-.008],[.746,.018,.058,.038,-.008],
  [.800,.014,.033,.0302,-.008],
 ],
 anchors:{mouth:[0,-.082,.500],jaw:[0,-.086,.444],tail:[0,-.008,-.500]},
 eye:[.249,.73,.029,.0288],groove:[.209,.0018],gill:[.258,1.42,.70],snoutLift:0,
 fins:{
  spines:[[.257,.1512,.0052,.023],[.281,.027,.0035,.018]],
  back:{span:[.506,.787],height:[[0,0],[.08,.079],[.16,.123],[.31,.113],[.56,.067],[.81,.028],[1,0]],rays:36,side:1},
  belly:{span:[.512,.748],height:[[0,0],[.09,.072],[.25,.127],[.44,.098],[.66,.048],[.86,.013],[1,0]],rays:34,side:-1},
  pec:[.282,2.05,.0912,.021],scute:[.438,.013,2,.014,.006],
 },
 tail:{root:[0,-.008,-.285],span:.093,edge:[[0,0],[.28,.002],[.54,.008],[.79,.021],[1,.039]]},
 tones:['#89896c','#45554e','#366050','#859186','#625344'],coat:{base:[.306,.343,.363],backLoss:[.098,.099,.086],bellyLift:[.210,.20,.159],lineLoss:[.009,.012,.009]},
 mark:[.076,.20],finFilm:'#b2c0b6',jawWidth:.016,
};

export const landedTriggerProfiles=Object.freeze({'oceanic-triggerfish':adult,filefish});

// Indexed paint samples lie in the parent face, with its original colour at
// the rim. There is no second surface, texture, or change to the outline.
function saltScaleSpecks(p,n,c,m,idx,bodyEnd,{count,radius},colour){
 const rand=x=>{x=Math.imul(x^(x>>>16),0x45d9f3b);x=Math.imul(x^(x>>>16),0x45d9f3b);return ((x^(x>>>16))>>>0)/4294967296;};
 const blend=(array,v,w)=>[0,1,2].map(k=>v.reduce((sum,i,j)=>sum+array[3*i+k]*w[j],0));
 const groups=[[],[]];
 for(let face=0;face<bodyEnd;face+=3){
  const v=idx.slice(face,face+3),[x,y,z]=blend(p,v,[1/3,1/3,1/3]);
  if(Math.abs(x)>.025 && Math.abs(y)<.138 && z<.335 && z>-.269)
   groups[+(x>0)].push({face,v,order:rand(face*29+713)});
 }
 const selected=new Map(groups.flatMap(g=>g.sort((a,b)=>a.order-b.order).slice(0,count)).map(x=>[x.face,x.v]));
 const outline=[[2/3,1/3,0],[1/3,2/3,0],[0,2/3,1/3],[0,1/3,2/3],[1/3,0,2/3],[2/3,0,1/3]];
 const output=[];
 const add=(v,w,mix)=>{
  const i=m.length;p.push(...blend(p,v,w));n.push(...blend(n,v,w));m.push(8);
  c.push(...blend(c,v,w).map((x,k)=>lerp(x,colour[k],mix)));
  return i;
 };
 for(let face=0;face<bodyEnd;face+=3){
  const v=selected.get(face);
  if(!v){output.push(idx[face],idx[face+1],idx[face+2]);continue;}
  const a=lerp(.28,.37,rand(face*37+975)),b=lerp(.27,.38,rand(face*13+101));
  const w=[a,b,1-a-b],center=blend(p,v,w),scale=lerp(...radius,rand(face*17+592));
  const reach=Math.max(...outline.map(edge=>Math.hypot(...blend(p,v,edge).map((x,k)=>x-center[k]))));
  const f=Math.min(.39,scale/reach);
  const rim=outline.map(edge=>add(v,w.map((x,k)=>lerp(x,edge[k],f)),0));
  const tip=add(v,w,lerp(.030,.058,rand(face*41+43)));
  for(let j=0;j<3;j++){
   const A=v[j],B=v[(j+1)%3],i=2*j;
   output.push(A,B,rim[i+1], A,rim[i+1],rim[i], A,rim[i],rim[(i+5)%6]);
  }
  for(let j=0;j<6;j++)output.push(tip,rim[j],rim[(j+1)%6]);
 }
 for(let i=bodyEnd;i<idx.length;i++)output.push(idx[i]);
 return output;
}

export function buildTriggerSurface(id,near){
 const recipe=landedTriggerProfiles[id],{sections,anchors,fins,tail,lod}=buildFishSkeleton(recipe,near);
 const [leather,dark,fin,edge,iris]=recipe.tones.map(x=>new Color(x)),shade=new Color(),coat=fishCoat.coastalSilver(recipe.coat);
 const specks=recipe.scaleSpecks,speckTint=specks&&new Color(specks.colour);
 const finFilm=recipe.finFilm&&fishCoat.rayedMembrane(fin,recipe.finFilm,near);
 const p=[],index=[],c=[],m=[];
 let lane=8;
 const put=(v,rgb)=>{const i=m.length;p.push(...v);c.push(rgb.r,rgb.g,rgb.b);m.push(lane);return i;};
 const tri=(a,b,d,flip)=>index.push(a,flip?d:b,flip?b:d);
 const strip=(a,b,flip)=>{for(let j=1;j<b.length;j++){tri(a[j-1],b[j-1],b[j],flip);tri(a[j-1],b[j],a[j],flip);}};
 const join=(a,b,t)=>a.map((v,j)=>lerp(v,b[j],t));
 function body(u,t){
  const [,w,h,b,y]=sampleFishSection(sections,u),s=Math.cos(t),[focus,amt]=recipe.groove;
  const groove=amt*Math.exp(-((u-focus-.052*(.75-s))**2/.00138+(s-.59)**2/.030));
  return [Math.sin(t)*(w*(1-.13*s*s)-groove),y+s*(s<0?b:h)+recipe.snoutLift*(1-smooth(0,.20,u)),.5-u];
 }
 function skin(u,t){
  const up=Math.cos(t),[amt,scale]=recipe.mark,b=smooth(.15,.91,.5+.5*(Math.sin(25*u+5*up)*Math.cos(11*up+17*u)));
  const base=shade.copy(coat(u,up)).lerp(leather,amt*b*smooth(.086,.208,u)*(1-smooth(.72,.93,u)))
   .lerp(dark,scale*b*smooth(.12,.54,up)*smooth(.08,.26,u));
  // Keep only the low-contrast mean at low detail, not isolated pale points.
  if(specks&&!near)base.lerp(speckTint,specks.farMix*smooth(.13,.25,u)*(1-smooth(.68,.84,u)));
  return base;
 }
 function bodySeat(u,t){
  let j=1;
  while(u>sections[j][0])j++;
  const a=sections[j-1][0],b=sections[j][0],v=(u-a)/(b-a),ang=((t+TAU)%TAU)*lod.sides/TAU,i=Math.floor(ang),f=ang-i;
  const t0=i/lod.sides*TAU,t1=(i+1)/lod.sides*TAU,L=body(a,t0),R=body(b,t1),X=f<=v?body(b,t0):body(a,t1);
  return L.map((x,k)=>x*(1-Math.max(f,v))+R[k]*Math.min(f,v)+X[k]*Math.abs(f-v));
 }
 const rings=sections.map(([u])=>{
  const row=Array.from({length:lod.sides},(_,j)=>{const t=j/lod.sides*TAU;return put(body(u,t),skin(u,t));});
  row.push(row[0]);
  return row;
 });
 for(let j=1;j<rings.length;j++)strip(rings[j-1],rings[j],true);
 const bodyEnd=index.length;
 const [endU,,,,by]=sections.at(-1),tailZ=.5-endU;
 for(const [q,r,front] of [[anchors.mouth,rings[0],true],[[0,by,tailZ],rings.at(-1),false]]){
  const i=put(q,leather);for(let j=1;j<r.length;j++)tri(i,r[j-1],r[j],front);
 }
 const [x,jy,jz]=anchors.jaw,ww=recipe.jawWidth,my=anchors.mouth[1];
 const top=put([x,jy+.002,.457],leather),base=put([x,jy-.023,.455],dark);
 const jaw=[[0,my-.009,.498],[.42*ww,my-.012,.487],[ww,jy-.013,.455],[.76*ww,jy-.017,jz],
  [-.76*ww,jy-.017,jz],[-ww,jy-.013,.455],[-.42*ww,my-.012,.487]].map(q=>put(q,leather));
 for(let j=0;j<jaw.length;j++){const k=(j+1)%jaw.length;tri(top,jaw[j],jaw[k]);tri(base,jaw[k],jaw[j]);}
 for(const side of [-1,1]){
  const [u,a,span]=recipe.gill,n=near?8:4;
  let prev=null;
  for(let j=0;j<=n;j++){
   const t=j/n,s=side*(a+span*t),z=u+.011*Math.sin(Math.PI*.74*t);
   const rim=bodySeat(z,s),heel=bodySeat(z-.0032-.0036*Math.sin(Math.PI*t),s);
   rim[0]+=.002*side;
   const r=[put(rim,dark),put(heel,skin(z,s))];if(prev)strip(prev,r,side<0);prev=r;
  }
  const [s,g,count,sy,sw]=fins.scute;
  for(let j=0;j<count;j++){
   const q=bodySeat(s+j*g,side*3.055),[xx,y,z]=q,r=put([xx,y-sy*(.28-.047*j),z],dark);
   const plate=[[-sw,0,.007],[sw,0,.006],[sw*.72,.002,-.006],[-sw*.67,.001,-.006]]
    .map(([dx,dy,dz])=>put([xx+side*dx,y+dy,z+dz],leather));
   for(let k=0;k<4;k++)tri(r,plate[k],plate[(k+1)%4],side<0);
  }
 }
 lane=2;
 for(const [u,height,width,lean] of fins.spines){
  const root=bodySeat(u,0);root[1]-=.0033;
  let prev=null;
  for(const [h,r] of [[0,1],[.47,.62],[.84,.24]]){
   const q=Array.from({length:lod.spine},(_,j)=>{
    const t=j/lod.spine*TAU;
    return put([width*r*Math.sin(t)*.71,root[1]+height*h,root[2]-h*h*lean+width*r*Math.cos(t)],shade.copy(fin).lerp(edge,.28+.26*h));
   });
   q.push(q[0]);if(prev)strip(prev,q,true);
   prev=q;
  }
  const apex=put([0,root[1]+height,root[2]-lean],edge);
  for(let j=1;j<prev.length;j++)tri(apex,prev[j-1],prev[j]);
 }
 for(const f of [fins.back,fins.belly]){
  const n=near?f.rays:Math.ceil(f.rays/2),s=f.side;
  const xs=[...new Set([...Array.from({length:n+1},(_,j)=>j/n),...f.height.map(q=>q[0])])].sort((a,b)=>a-b)
   .filter((v,j,a)=>j===0 || v-a[j-1]>1e-6);
  let prev=null;
  for(const q of xs){
   const u=lerp(...f.span,q),v=bodySeat(u,s>0?0:Math.PI),bend=Math.sin(Math.PI*q),height=.005+sampleFishSection(f.height,q)[1];
   v[1]-=.0067*s;
   const row=lod.web.map(r=>put([.005*Math.sin(Math.PI*r)*bend,v[1]+height*r*s,v[2]-.027*r*bend],
     shade.copy(fin).lerp(edge,.41*r+.10*Math.sin(q*TAU*11)**2*Math.sin(Math.PI*r))));
   if(prev)strip(prev,row,s>0);
   prev=row;
  }
 }
 const tailSamples=[...new Set([...Array.from({length:lod.tail+1},(_,j)=>2*j/lod.tail-1),...tail.edge.flatMap(([u])=>u===0?[0]:[-u,u])])]
  .sort((a,b)=>a-b).filter((v,j,a)=>j===0 || v-a[j-1]>1e-6);
 let last=null;
 for(const s of [0,.22,.51,.76,1]){
  const row=tailSamples.map(u=>{
   const e=sampleFishSection(tail.edge,Math.abs(u))[1];
   return put([.003*u*Math.sin(Math.PI*s),tail.root[1]+u*lerp(.020,tail.span,s),
    lerp(tail.root[2],anchors.tail[2],s)+e*s*s],finFilm?finFilm((u+1)*.5,s):shade.copy(fin).lerp(edge,.30*s+.12*(1-u*u)));
  });
  if(last)strip(last,row,true);last=row;
 }
 for(const side of [-1,1]){
  const [u,t,reach,spread]=fins.pec,root=bodySeat(u,side*t);root[0]-=side*.0058;
  const start=put(root,fin);let prev=null;
  for(let j=0;j<=lod.pectoral;j++){
   const k=j/lod.pectoral,a=lerp(-.16,1.18,k),r=reach*(.83+.17*Math.sin(Math.PI*k));
   const tip=[root[0]+spread*side,root[1]-r*Math.sin(a),root[2]-r*Math.cos(a)];
   const row=lod.web.slice(1).map(f=>put(join(root,tip,f),finFilm?finFilm(k,f):shade.copy(fin).lerp(edge,.48*f)));
   if(prev){tri(start,prev[0],row[0],side<0);strip(prev,row,side>0);}prev=row;
  }
 }
 lane=3;
 for(const side of [-1,1]){
  const [u,t,w,h]=recipe.eye,[xx,y,z]=body(u,side*t),center=put([xx+side*.007,y,z],dark);
  let prev=null;
  for(const [r,x,col] of [[.47,.006,dark],[.68,.004,iris],[.85,.001,iris],[1,-.004,leather]]){
   const row=Array.from({length:lod.eye},(_,j)=>{
    const a=j/lod.eye*TAU;
    return put([xx+side*x,y+r*h*Math.sin(a),z+r*w*Math.cos(a)],col);
   });
   row.push(row[0]);if(prev)strip(prev,row,side>0);
   else for(let j=1;j<row.length;j++)tri(center,row[j-1],row[j],side>0);
   prev=row;
  }
 }

 let positions=new Float32Array(p),idx=new Uint16Array(index);const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(positions,3));
 g.setIndex(new BufferAttribute(idx,1));g.computeVertexNormals();
 let n=g.getAttribute('normal').array;g.dispose();
 if(specks&&near){
  // Keep the original normals; interpolate them at additional paint samples.
  const paint=Array.from(n);
  idx=new Uint16Array(saltScaleSpecks(p,paint,c,m,index,bodyEnd,specks,speckTint.toArray()));
  positions=new Float32Array(p);n=new Float32Array(paint);
 }
 return {p:positions,n,c:new Float32Array(c),m:new Float32Array(m),index:idx};
}

export function buildLandedTrigger(id,near){
 const {p,n,c,m,index}=buildTriggerSurface(id,near);
 return vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
}
