import { BufferAttribute,BufferGeometry,Color,SphereGeometry,Vector3 } from 'three';
import { lerp,smooth,TAU } from '../core/math.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { fishCoat } from './fish-coat.js';
import { gurnardPectoral } from './fish-appearance.js';
import { buildFishSkeleton,sampleFishSection } from './fish-visual-skeleton.js';

// The red profile follows our R5 Lepidotrigla-inspired model, not a named
// species. Grey keeps Eutrigla's short pectoral and first-dorsal mark.
const lods=[
 {sides:24,web:[.32,.67,1],wing:22,raySides:7,eye:[13,8],tailSteps:16},
 {sides:12,web:[.54,1],wing:12,raySides:5,eye:[8,5],tailSteps:8,
  keep:(i,n)=>i<4 || i===n-1 || i%2===0},
];
const red={
 lods,sections:[
  [.000,.010,.007,.006,-.025],[.016,.026,.025,.009,-.019],[.037,.037,.044,.013,-.015],
  [.069,.054,.064,.022,-.010],[.110,.074,.093,.037,-.004],[.159,.103,.117,.061,.002],
  [.204,.113,.124,.072,.003],[.248,.109,.122,.082,0],[.298,.100,.117,.090,-.005],
  [.358,.095,.109,.085,-.009],[.430,.086,.095,.078,-.008],[.502,.072,.083,.068,-.005],
  [.578,.060,.072,.058,-.002],[.653,.049,.059,.046,0],[.725,.038,.046,.040,.002],
  [.796,.027,.035,.032,.001],[.855,.020,.027,.024,0],[.908,.016,.022,.020,0],
 ],
 anchors:{mouth:[0,-.025,.500],jaw:[0,-.035,.363],tail:[0,0,-.500]},
 eye:[.132,.84,.0086,.022,.024],cheek:[.17,.022,.105],jaw:[.018,.031,.052],
 fins:{
  first:{span:[.250,.519],peaks:[.033,.107,.126,.121,.105,.087,.068,.045,.024],side:1},
  second:{span:[.548,.875],rays:15,height:.069,side:1},
  anal:{span:[.582,.872],rays:14,height:.068,side:-1},
  pectoral:{seat:[.269,1.86],start:.098,sweep:.62,reach:.392,belly:.053},
  pelvic:{seat:[.322,2.62],start:.16,sweep:.57,reach:.108,belly:.024},
  fingers:{seats:[[.285,2.26],[.266,2.50],[.247,2.78]], reach:[.110,.085,.069]},
 },
 tail:{root:[0,0,-.399],edge:[[0,0],[.14,.024],[.47,.038],[.73,.028],[-.14,.022],[-.46,.032],[-.65,.026]],span:[.073,.060]},
 palette:['#815646','#d0a282','#414b40','#82634c','#745551','#282e2b','#4f302f','#aa6d59'],
 paint:{base:[.420,.243,.188],backLoss:[.119,.105,.075],bellyLift:[.275,.255,.198],lineLoss:[.015,.013,.013]},mark:0,
};
const grey={
 lods,sections:[
  [.000,.008,.007,.006,-.015],[.017,.017,.020,.010,-.011],[.041,.029,.038,.015,-.007],
  [.072,.044,.057,.027,-.001],[.115,.059,.078,.043,.003],[.168,.072,.097,.061,.005],
  [.212,.077,.104,.069,.004],[.253,.077,.100,.074,0],[.306,.072,.095,.075,-.004],
  [.367,.067,.087,.071,-.006],[.437,.060,.077,.062,-.006],[.509,.051,.067,.057,-.005],
  [.586,.043,.059,.049,-.004],[.657,.036,.051,.040,-.003],[.731,.028,.043,.034,-.002],
  [.799,.020,.034,.026,-.001],[.856,.016,.026,.020,0],[.908,.014,.020,.018,0],
 ],
 anchors:{mouth:[0,-.015,.500],jaw:[0,-.029,.363],tail:[0,0,-.500]},
 eye:[.141,.82,.008,.020,.021],cheek:[.180,.025,.081],jaw:[.013,.026,.040],
 fins:{
  first:{span:[.263,.497],peaks:[.034,.095,.106,.100,.089,.076,.059,.040,.023],side:1},
  second:{span:[.536,.883],rays:19,height:.060,side:1},
  anal:{span:[.567,.887],rays:18,height:.055,side:-1},
  pectoral:{seat:[.278,1.82],start:.10,sweep:.43,reach:.252,belly:.036},
  pelvic:{seat:[.330,2.59],start:.13,sweep:.55,reach:.092,belly:.024},
  fingers:{seats:[[.284,2.25],[.265,2.49],[.246,2.73]],reach:[.092,.076,.059]},
 },
 // Grey keeps a short, gently bowed trailing edge rather than the red's rounded fan.
 tail:{root:[0,0,-.402],edge:[[0,0],[.15,.003],[.50,.007],[.75,.004],[-.15,.002],[-.50,.006],[-.70,.004]],span:[.064,.055]},
 palette:['#777465','#bab5a2','#515347','#8b8b7a','#707269','#252829','#343e35','#ad9373'],
 paint:{base:[.352,.346,.291],backLoss:[.122,.122,.089],bellyLift:[.295,.282,.253],lineLoss:[.021,.018,.015]},mark:.81,
};

export const landedGurnardProfiles=Object.freeze({gurnard:red,'grey-gurnard':grey});

export function buildLandedGurnard(id,near){
 const recipe=landedGurnardProfiles[id],{sections,anchors,fins,tail,lod}=buildFishSkeleton(recipe,near);
 const [base,pale,wing,web,rayDark,mark,patch,iris]=recipe.palette.map(x=>new Color(x));
 const bodyColor=fishCoat.coastalSilver(recipe.paint),drawTint=new Color();
 const pectoralCoat=fishCoat.triglidFan(gurnardPectoral[id]);
 const p=[],c=[],m=[],index=[];
 let lane=8;
 function add(point,color){
  const i=m.length;p.push(...point);c.push(color.r,color.g,color.b);m.push(lane);return i;
 }
 const tri=(a,b,d,flip)=>index.push(a,flip?d:b,flip?b:d);
 const connect=(a,b,flip)=>{
  for(let j=1;j<b.length;j++){tri(a[j-1],b[j-1],b[j],flip);tri(a[j-1],b[j],a[j],flip);}
 };
 const mix=(a,b,t)=>a.map((v,j)=>lerp(v,b[j],t));
 function point(u,t){
  const [,w,h,d,y]=sampleFishSection(sections,u),up=Math.cos(t),s=Math.sin(t);
  const skull=smooth(.025,.136,u)*(1-smooth(.185,.276,u)),corner=recipe.cheek[2]*skull*Math.cos(4*t);
  const jawPlane=.0085*skull*(1-smooth(.045,.26,Math.abs(up-.33)));
  return [s*(w*(1+corner)+jawPlane),y+up*(up<0?d:h)*(1+.61*corner),.5-u];
 }
 // Evaluate the native triangle at the socket, not the smooth form between
 // stations: the coarse polygon can lie inside the analytical flank.
 function bodySeat(u,t){
  let hi=1;while(u>sections[hi][0])hi++;
  const a=sections[hi-1][0],b=sections[hi][0],z=(u-a)/(b-a);
  const v=((t+TAU)%TAU)*lod.sides/TAU,lo=Math.floor(v),q=v-lo;
  const l=lo/lod.sides*TAU,r=(lo+1)/lod.sides*TAU,A=point(a,l),B=point(b,r);
  const C=q<=z?point(b,l):point(a,r),w=Math.abs(q-z);
  const wa=1-Math.max(q,z),wb=Math.min(q,z);
  return A.map((p,k)=>p*wa+B[k]*wb+C[k]*w);
 }
 function skin(u,t){
  const up=Math.cos(t),b=smooth(-.38,.75,Math.sin(26*u+7*up)*Math.sin(20*u-9*up));
  return drawTint.copy(bodyColor(u,up)).lerp(patch,.23*b*smooth(-.45,.68,up));
 }
 let previous=null,first=null;
 for(const [u] of sections){
  const row=Array.from({length:lod.sides},(_,j)=>{
   const t=TAU*j/lod.sides;
   return add(point(u,t),skin(u,t));
  });
  row.push(row[0]);if(previous)connect(previous,row,true);
  first??=row;previous=row;
 }
 const end=sections.at(-1);
 for(const [ring,cap,front] of [[first,anchors.mouth,true],[previous,[0,end[4],.5-end[0]],false]]){
  const i=add(cap,base);
  for(let j=1;j<ring.length;j++)tri(i,ring[j-1],ring[j],front);
 }
 // The lower jaw ends behind the actual cap lip. Keep the hard planes and
 // operculum as geometry, not as outlines painted over a round head.
 const [ja,jb,jc]=recipe.jaw,[,jy,jz]=anchors.jaw;
 const roof=add([0,jy-.003,.397],base),floor=add([0,jy-.019,.393],pale);
 const jawRim=[[0,anchors.mouth[1]-.007,.497],[ja,jy-.005,.482],[jb,jy-.013,.435],
  [jc,jy-.014,jz],[0,jy-.016,jz-.012],[-jc,jy-.014,jz],[-jb,jy-.013,.435],[-ja,jy-.005,.482]].map(v=>add(v,base));
 for(let i=0;i<jawRim.length;i++){const j=(i+1)%jawRim.length;tri(roof,jawRim[i],jawRim[j]);tri(floor,jawRim[j],jawRim[i]);}
 for(const side of [-1,1]){
  const [front,sweep]=recipe.cheek,n=near?10:5;let last=null;
  for(let j=0;j<=n;j++){
   const x=j/n,u=front+sweep*Math.sin(Math.PI*.88*x),a=side*(.55+1.53*x);
   const edge=point(u,a),root=point(u-.007,a);
   edge[0]+=side*.0031*Math.sin(Math.PI*x);
   const row=[add(root,base),add(edge,skin(u,a).lerp(patch,.22))];
   if(last)connect(last,row,side<0);
   last=row;
  }
 }
 lane=2;
 for(const f of [fins.first,fins.second,fins.anal]){
  const n=f.peaks?f.peaks.length+1:(near?f.rays:Math.ceil(f.rays/2))+1;
  let prev=null;
  for(let j=0;j<=(f.peaks?2*n:n);j++){
   const k=f.peaks?j/2:j,t=k/n,u=lerp(...f.span,t),q=Math.sin(Math.PI*t),half=f.peaks&&j%2===1;
   const peaks=f.peaks,peak=peaks?(k<1?lerp(0,peaks[0],k):k>n-1?lerp(peaks.at(-1),0,k-n+1):
     lerp(peaks[Math.floor(k)-1],peaks[Math.min(peaks.length-1,Math.floor(k))],k%1)):f.height*q**.66;
   const root=point(u,f.side>0?0:Math.PI);root[1]-=f.side*.006;
   const edge=[0,root[1]+f.side*(.0064+peak*(half?.54:1)),root[2]-(f.peaks?.028:.019)*q];
   const row=[0,...lod.web].map(v=>{
    const blend=f===fins.first?recipe.mark*smooth(.26,.42,t)*(1-smooth(.53,.67,t))*smooth(.54,.82,v):0;
    return add(mix(root,edge,v),drawTint.copy(rayDark).lerp(web,.48*v).lerp(mark,blend));
   });
   if(prev)connect(prev,row,f.side<0);
   prev=row;
  }
 }
 // Keep the measured lobes in both detail levels, as well as the true
 // centre-ray endpoint (FL). Tail length is not the bounding-box length.
 const tailEdges=[-1,1].map(k=>tail.edge.filter(([x])=>x===0 || Math.sign(x)===k).map(([x,z])=>[Math.abs(x),z]).concat([[1,0]]));
 const tailSamples=[...new Set([...Array.from({length:lod.tailSteps+1},(_,j)=>2*j/lod.tailSteps-1),...tail.edge.map(([u])=>u)])].sort((a,b)=>a-b);
 const tailRow=s=>tailSamples.map(u=>{
  const i=+(u>=0),extra=sampleFishSection(tailEdges[i],Math.abs(u))[1],span=tail.span[1-i];
  const v=[.002*u*Math.sin(Math.PI*s),u*lerp(.016,span,s),lerp(tail.root[2],anchors.tail[2],s)-extra*s*s];
  return add(s===1&&u===0?anchors.tail:v,drawTint.copy(rayDark).lerp(web,.43*s));
 });
 let tailLast=tailRow(0);
 for(const s of [.38,.73,1]){const row=tailRow(s);connect(tailLast,row,true);tailLast=row;}

 for(const side of [-1,1]){
  for(const [f,count] of [[fins.pectoral,lod.wing],[fins.pelvic,near?8:5]]){
   const root=bodySeat(f.seat[0],side*f.seat[1]);root[0]-=side*.0065;
   const fan=f===fins.pectoral?pectoralCoat:null;
   const seat=add(root,fan?fan(0,0):wing);let prev=null;
   for(let j=0;j<=count;j++){
    const u=j/count,a=f.start+f.sweep*u,len=f.reach*(.18+.82*Math.sin(Math.PI*(.12+.80*u))**.79);
    const edge=[root[0]+side*len*Math.sin(a),root[1]-f.belly*(.51+.49*u),root[2]-len*Math.cos(a)];
    const row=lod.web.map(v=>{
     const q=mix(root,edge,v);
     // Curved radiating ridges are the folded membrane; the tactile rays
     // have their own geometry below and are never welded to this fan.
     q[1]+=.020*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)-.004*v*v + (j%2===0?.0019:0)*Math.sin(Math.PI*v);
     return add(q,fan?fan(u,v):drawTint.copy(wing).lerp(web,.23*v+.11*Math.sin(Math.PI*u)));
    });
    if(prev){tri(seat,prev[0],row[0],side<0);connect(prev,row,side>0);}
    prev=row;
   }
  }
  for(let j=0;j<fins.fingers.seats.length;j++){
   const [u,a]=fins.fingers.seats[j],start=bodySeat(u,side*a),reach=fins.fingers.reach[j];
   start[0]-=side*.0048;
   const end=[start[0]+side*(.059-.007*j),start[1]-.066-.004*j,start[2]-reach];
   const mid=mix(start,end,.55);mid[0]+=side*.013;mid[1]-=.005;
   const axis=new Vector3(...end).sub(new Vector3(...start)).normalize();
   const radial=new Vector3(0,1,0).cross(axis).normalize(),vertical=axis.clone().cross(radial);
   let prev=null;
   for(const [v,r] of [[start,.0067],[mid,.0041],[end,.0014]]){
    const row=Array.from({length:lod.raySides},(_,k)=>{
     const t=TAU*k/lod.raySides;
     const q=new Vector3(...v).addScaledVector(radial,Math.cos(t)*r).addScaledVector(vertical,Math.sin(t)*r);
     return add(q.toArray(),drawTint.copy(rayDark).lerp(pale,.40));
    });
    row.push(row[0]);
    if(prev)connect(prev,row,true);
    prev=row;
   }
   const tip=add(end,pale);for(let k=1;k<prev.length;k++)tri(tip,prev[k-1],prev[k]);
  }
 }
 lane=3;
 const [u,a,rw,rh,rl]=recipe.eye,eye=new SphereGeometry(1,...lod.eye);
 const ep=eye.getAttribute('position');
 for(const side of [-1,1]){
  const [x,y,z]=point(u,side*a),mapped=new Map();
  for(const j of eye.index.array){
   if(!mapped.has(j)){
    const ex=ep.getX(j),ey=ep.getY(j),ez=ep.getZ(j),out=side*ex,r=Math.hypot(ey,ez);
    mapped.set(j,add([x+ex*rw,y+ey*rh,z+ez*rl],drawTint.copy(mark).lerp(iris,.72*smooth(.43,.70,r)*smooth(.1,.54,out))));
   }
   index.push(mapped.get(j));
  }
 }
 eye.dispose();
 const positions=new Float32Array(p),idx=new Uint16Array(index),g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(positions,3));
 g.setIndex(new BufferAttribute(idx,1));g.computeVertexNormals();
 const result=vesselMesh([positions,g.getAttribute('normal').array,new Float32Array(c),new Float32Array(m)]
  .map((data,loc)=>({loc,size:loc===3?1:3,data})),idx);
 g.dispose();
 return result;
}
