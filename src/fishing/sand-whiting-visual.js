import {BufferAttribute,BufferGeometry,Color} from 'three';

// Camera-visible landed fish only. Positions are normalized; FishingVisual
// applies the actual individual length and its existing GPU tail motion.
import {coastalSilverProfiles} from './coastal-silver-profiles.js';
import {needleLandedProfiles} from './needle-landed-profiles.js';
import {buildFishSkeleton, sampleFishSection} from './fish-visual-skeleton.js';
import {fishCoat} from './fish-coat.js';
import {fishAppearance} from './fish-appearance.js';
import {smooth as stockSmooth} from '../core/math.js';
import {fishHead} from './fish-mesh-surface.js';
import {appendFinFilament} from './fish-fin-filament.js';

export const landedSilverProfiles=Object.freeze({
 ...coastalSilverProfiles,...needleLandedProfiles,
 // The short upper lip agrees with the existing lure projection; other needle fish stay landed-only.
 halfbeak:{...needleLandedProfiles.halfbeak,activeAxial:'lure',indexedFar:true},
});

const silverLods=[
 {sides:20},
 {sides:10,keep:i=>[0,1,3,5,7,8,9,11,13,15,16,17,18].includes(i)},
];
function silverRecipe(profile){
 const {rows,farAccentStation}=profile,coarse=silverLods[1];
 // A narrow opercular pigment needs an actual coarse skin station, not a wider painted blotch.
 const lods=farAccentStation===undefined?silverLods:[silverLods[0],{
  ...coarse,keep:i=>coarse.keep(i)||rows[i][0]===farAccentStation,
 }];
 return {
  sections:rows,lods,sectionOriginZ:.5,
  anchors:{mouth:profile.origin,snout:profile.snout,beakSeat:profile.beakSeat,jaw:profile.jawPivot,tail:profile.tailRim[5]},
  fins:{median:profile.slots,pectoral:{seat:profile.pectoralSeat,rim:profile.pectoral},pelvic:profile.pelvic&&{seat:profile.pelvicSeat,rim:profile.pelvic}},
  tail:{name:profile.tailName,root:profile.caudalPivot,rim:profile.tailRim},
 };
}


function stockSilverPaint(species){
 const appearance=fishAppearance(species.shape);
 const rgb=hex=>{
  const n=parseInt(hex.slice(1),16);
  return new Color(...[n>>16,(n>>8)&255,n&255].map(v=>Math.pow(v/255,2.2)));
 };
 const back=rgb(species.color).multiplyScalar(appearance.backGain);
 const belly=rgb(species.belly).multiplyScalar(appearance.bellyGain);
 const flank=back.clone().lerp(belly,.22),fin=back.clone().lerp(belly,appearance.webBellyMix);
 const edge=new Color(),tint=new Color();
 return {neutral:new Color(1,1,1),fin,rays:fin.clone().lerp(belly,appearance.rayBellyMix),
  tail:species.tailTint ? rgb(species.tailTint) : null,
  // Preserve the stock countershade at the new ring angles; this is still a landed mesh.
  coat:(_station,up)=>tint.copy(belly).lerp(edge.copy(flank).lerp(back,stockSmooth(.01,.66,up)),stockSmooth(-.62,-.08,up))
   .lerp(belly,.32*(1-stockSmooth(.01,.105,Math.abs(up+.11)))),
 };
}

function makeSilverBatches(profile,recipe=silverRecipe(profile)){
const {sections:rows,sectionOriginZ}=recipe;
const C=h=>new Color(h);
const clamp=t=>Math.max(0,Math.min(1,t)),lerp=(a,b,k)=>a+(b-a)*k,TAU=2*Math.PI;
const smooth=(a,b,q)=>{let m=clamp((q-a)/(b-a));return m*m*(3-2*m);};
const stock=profile.paint.stock&&stockSilverPaint(profile.paint.stock);
const ivory=stock?.neutral??C(profile.paint.body),bone=stock?.neutral??C(profile.paint.bone);
const rawFin=stock?.fin??C(profile.paint.fin),ribFin=stock?.rays??C(profile.paint.rays);
const rearDorsalCap=profile.paint.rearDorsalCap;
const capColour=rearDorsalCap&&C(rearDorsalCap.colour);
const shade=(a,b,k)=>a.clone().lerp(b,k);
const hull=(u,stations)=>sampleFishSection(stations,u);
function cross(u,t,stations=rows){
 const [,w,d,v,y]=hull(u,stations),n=Math.cos(t);
 return [w*Math.sin(t)*(1-.046*n*n),y+n*(n>=0?d:v),sectionOriginZ-u];
}
const uv=(u,t)=>[.022+.955*u/rows.at(-1)[0],.5+t/TAU];
// Keep broad author pigment in vertex colours. Sub-pixel texture noise
// would alias at vertex density; the shared sampler decodes the sRGB coating.
const bodyCoat=stock?.coat??fishCoat.coastalSilver(profile.paint);
const {sideLine,shoulderMark:mark,stripeContinuation}=profile.paint,farFootprint=sideLine?.farFootprint;
const stripeColour=stripeContinuation&&sideLine&&bodyCoat(stripeContinuation.sample,sideLine.height[1]).clone().multiply(ivory);
let farPaint=profile.paint;
// A coarse cell covers a larger area; soften the same mark rather than darkening a broader patch.
if(mark?.farGain!==undefined)farPaint={...farPaint,shoulderMark:{...mark,gain:mark.farGain}};
// Keep the line endpoints and lower its integrated contrast over large triangles.
if(sideLine?.farGain!==undefined)farPaint={...farPaint,lineLoss:farPaint.lineLoss.map(loss=>loss*sideLine.farGain)};
const farCoat=farFootprint||farPaint!==profile.paint?fishCoat.coastalSilver(farPaint,farFootprint):bodyCoat;
function paintSkin(out,i,u,v,coat){
 const station=(u-.022)/.955*rows.at(-1)[0],up=Math.cos((v-.5)*TAU);
 const tint=coat(station,up),at=i*3;
 out[at]*=tint.r;
 out[at+1]*=tint.g;
 out[at+2]*=tint.b;
}

class Batch{
 constructor(coat){this.coat=coat;this.p=[];this.c=[];this.uv=[];this.i=[];this.seg=[];}
 part(name,pivot=null){this.now={name,pivot,start:this.p.length/3,end:this.p.length/3};this.seg.push(this.now);}
 v(p,c,tex=[0,0]){
  const i=this.p.length/3;this.p.push(...p);this.c.push(c.r,c.g,c.b);this.uv.push(...tex);this.now.end=i+1;
  return i;
 }
 point(i){return this.p.slice(i*3,i*3+3);}
 tri(a,b,c,flip=false){this.i.push(a,flip?c:b,flip?b:c);}
 quad(a,b,c,d,flip=false){this.tri(a,b,c,flip);this.tri(a,c,d,flip);}
 restData(material){
  const p=new Float32Array(this.p);
  for(const {name,pivot:restPivot,paired,start,end} of this.seg){
   const pivot=paired ? this.point(paired.center) : restPivot;
   if(!pivot)continue;
   for(let i=start*3;i<end*3;i+=3){
    if(paired){
     const angle=paired.side*(.15+(paired.kind==='pelvic'?.32:.80)*.30*.12);
     const dx=p[i]-pivot[0],dz=p[i+2]-pivot[2];
     p[i]=pivot[0]+dx*Math.cos(angle)+dz*Math.sin(angle);
     p[i+2]=pivot[2]-dx*Math.sin(angle)+dz*Math.cos(angle);
    }else if(name==='Hinged narrow lower jaw'){
     const dt=p[i+2]-pivot[2],dy=p[i+1]-pivot[1];
     p[i+1]=pivot[1]+dy*Math.cos(.009)+dt*Math.sin(.009);
     p[i+2]=pivot[2]-dy*Math.sin(.009)+dt*Math.cos(.009);
    }
   }
  }
  const c=new Float32Array(this.c);
  if(material===8)for(let i=0;i<p.length/3;i++)paintSkin(c,i,this.uv[i*2],this.uv[i*2+1],this.coat);
  return {p,c};
 }
 geometry(material){
  const {p,c}=this.restData(material);
  // Static meshes expand the indexed Three surface after computing its normals.
  const g=new BufferGeometry();
  g.setIndex(this.i);g.setAttribute('position',new BufferAttribute(p,3));g.computeVertexNormals();
  return {g,p,n:g.getAttribute('normal').array,c};
 }
 finish(mesh,material,indices,drawMaterial=material){
  const {g,p,n,c}=this.geometry(material);
  // Keep the author's triangle stream, but upload referenced vertices once.
  const indexMap=indices && new Int32Array(p.length/3).fill(-1);
  for(const j of this.i){
   if(indexMap){
    if(indexMap[j]>=0){indices.push(indexMap[j]);continue;}
    indexMap[j]=mesh.p.length/3;
    indices.push(indexMap[j]);
   }
   const i=j*3;
   mesh.p.push(p[i],p[i+1],p[i+2]);mesh.n.push(n[i],n[i+1],n[i+2]);
   mesh.c.push(c[i],c[i+1],c[i+2]);mesh.m.push(drawMaterial);
  }
  g.dispose();
  return indexMap;
 }
}
function skin(S,sides,stations,{mouth,snout,beakSeat},sideSample){
 const angles=Array.from({length:sides+1},(_,j)=>(j/sides-.5)*TAU);
 // Only the marked profiles split a side strip; the original ring angles stay put.
 if(sideSample!==undefined){
  const t=Math.acos(sideSample);
  angles.push(-t,t);angles.sort((a,b)=>a-b);
 }
 const n=angles.length-1;
 S.part('Body envelope');const rs=[];
 for(const [u] of stations){
  const ring=[];
  for(let j=0;j<=n;j++){
   const t=angles[j],geo=cross(u,t,stations);
   ring.push(S.v(geo,shade(ivory,bone,.10+.16*smooth(.70,1,Math.cos(t))),uv(u,t)));
  }
  if(rs.length)for(let j=0;j<n;j++){const p=rs.at(-1);S.quad(p[j],ring[j],ring[j+1],p[j+1],true);}
  rs.push(ring);
 }
 for(const [k,after] of [[0,false],[rs.length-1,true]]){
  const u=stations[k][0],tip=after?[0,stations[k][4],sectionOriginZ-u]:(beakSeat??snout??mouth);
  const q=S.v(tip,ivory,uv(u,Math.PI*.5)),ring=rs[k];
  if(after || !snout){
   if(!after && !beakSeat)S.mouthVertex=q;
   for(let i=0;i<n;i++)S.tri(q,ring[i],ring[i+1],!after);
   continue;
  }
  // The cheek plane joins the true lower edge of the upper jaw to the
  // rostrum. Moving the whole cap forward would erase this overhang.
  const lip=S.v(mouth,ivory,uv(u,Math.PI*.66));
  S.mouthVertex=lip;
  const upper=i=>sideSample===undefined?n<4*(i+.5) && 4*(i+.5)<3*n
   :Math.abs((angles[i]+angles[i+1])*.5)<Math.PI*.5;
  for(let i=0;i<n;i++){
   const here=upper(i)?q:lip,prev=upper((i+n-1)%n)?q:lip;
   S.tri(here,ring[i],ring[i+1],true);
   if(here!==prev)S.tri(here,ring[i],prev);
  }
 }
}
function cheekLine(S,n,st,sg){
 S.part(sg<0?'Port cheek cover':'Starboard cheek cover');
 let old=null;
 for(let j=0;j<=n;j++){
  const s=j/n,t=sg*(.59+1.97*s),u=.174+.075*Math.sin(Math.PI*s*.93);
  const p=[];
  for(const [d,extra,shadeV] of [[-.010,.0,1],[0,.0017,1.065],[.001,.0001,.91]]){
   const q=cross(u+d,t,st);
   const l=.30+Math.sin(Math.PI*s)*.70;
   q[0]+=Math.sin(t)*extra*l;
   q[1]+=Math.cos(t)*extra*l;
   p.push(S.v(q,ivory.clone().multiplyScalar(shadeV),uv(u+d,t)));
  }
  if(old)for(let j=0;j<p.length-1;j++)S.quad(old[j],p[j],p[j+1],old[j+1],sg<0);
  old=p;
 }
}
// Extend one actual jaw at a time. The last vertex is the real
// closed section tip; it is not an invisible marker for the rod.
function jawTube(S,stations,tip,near){
 const n=near?10:6,sections=[];
 for(const [z,w,h,y] of stations){
  const s=sectionOriginZ-z,ring=[];
  for(let j=0;j<n;j++){
   const t=(j/n-.5)*TAU,up=Math.cos(t);
   ring.push(S.v([w*Math.sin(t),y+h*up,z],shade(ivory,bone,.17+.27*smooth(.10,.98,up)),uv(s,t)));
  }
  if(sections.length)for(let j=0;j<n;j++){
   const prev=sections.at(-1),k=(j+1)%n;
   S.quad(prev[j],ring[j],ring[k],prev[k]);
  }
  sections.push(ring);
 }
 const [start,,,y]=stations[0];
 const rear=S.v([0,y,start],bone,uv(sectionOriginZ-start,Math.PI*.5));
 const end=S.v(tip,ivory,uv(sectionOriginZ-tip[2],Math.PI*.5));
 const first=sections[0],last=sections.at(-1);
 for(let j=0;j<n;j++){
  const k=(j+1)%n;S.tri(rear,first[j],first[k]);S.tri(end,last[k],last[j]);
 }
}
function lowerJaw(S,jawPivot,near){
 S.part('Hinged narrow lower jaw',jawPivot);
 const cloud=profile.jawOutline;
 const high=S.v(profile.jawInner[0],ivory,uv(profile.jawInner[2],Math.PI*.75)),low=S.v(profile.jawInner[1],bone,uv(profile.jawInner[3],Math.PI));
 const v=cloud.map(p=>S.v(p,ivory,uv(sectionOriginZ-p[2],Math.sign(p[0])*Math.PI*.74)));
 for(let j=0;j<v.length;j++){const k=(j+1)%v.length;S.tri(high,v[j],v[k]);S.tri(low,v[k],v[j]);}
 if(profile.beak)jawTube(S,profile.beak.lower,profile.beak.lowerTip,near);
 if(profile.chinFilament){
  const chin=v[profile.chinFilament.anchor],start=chin*3,root=S.p.slice(start,start+3);
  appendFinFilament(chin,root,profile.chinFilament,near,(point,t)=>S.v(point,
   shade(ivory,bone,.35+.41*t),uv(sectionOriginZ-point[2],Math.PI*.92)),(a,b,c)=>S.tri(a,b,c));
 }
}
function fluid(e,f){
 const i=Math.min(e.length-2,Math.max(0,e.findIndex((p,j)=>j===e.length-1||e[j+1]?.[0]>=f)));
 const a=e[i],b=e[i+1],h=b[0]-a[0],x=clamp((f-a[0])/h),d=(b[1]-a[1])/h;
 const blend=(l,r)=>l*r>0?2*l*r/(l+r):0;
 const m0=i?blend(d,(a[1]-e[i-1][1])/(a[0]-e[i-1][0])):d*.66;
 const m1=i+2<e.length?blend(d,(e[i+2][1]-b[1])/(e[i+2][0]-b[0])):d*.45;
 // Smooth the outline without overshooting through the marked first apex.
 return a[1]+x*x*(3-2*x)*(b[1]-a[1])+h*x*(1-x)*((1-x)*m0-x*m1);
}
function ribbon(F,st,slot,near){
 const [name,u0,u1,sg,pts,rayCount,filament,tipSweep]=slot,first=name.startsWith('Fore dorsal');
 const sweep=tipSweep??(first?.014:.025),rake=tipSweep===undefined?(first?0:.008):.32*tipSweep;
 F.part(name);
 let prev=null;const N=near?2*rayCount:(first?rayCount:Math.ceil(rayCount*.55));
 const rr=Array.from({length:N+1},(_,k)=>k/N);
 if(filament && !rr.includes(filament.at)){rr.push(filament.at);rr.sort((a,b)=>a-b);}
 let tip;
 for(let j=0;j<rr.length;j++){
  const f=rr[j],u=lerp(u0,u1,f),bz=sectionOriginZ-u,bindRay=f===filament?.at;
  const [,,d,v,cy]=hull(u,bindRay?rows:st),rootY=cy+sg*(sg>0?d:v)-.005*sg;
  const ext=.0033+fluid(pts,f)*(first&&near&&j%2?.84:1),current=[];
  const panel=Math.sin(Math.PI*f),vein=.5+.5*Math.cos(f*rayCount*TAU);
  for(const q of near?[0,.32,.67,1]:[0,.54,1]){
   const arch=Math.sin(Math.PI*q),rootBlend=smooth(.09,.36,q);
   const x=panel*arch*(.0046+.0020*vein)+.0028*panel*q*q*Math.sin(f*7-.8);
   const y=rootY+sg*ext*q;
   const z=bz-sweep*q*q*panel+rake*arch*panel;
   const tint=shade(rawFin,ribFin,.33+.20*panel-.18*q).multiplyScalar(.92+.12*vein*rootBlend+.11*arch);
   if(capColour && sg>0){
    const [low,on,off,high]=rearDorsalCap.fade;
    tint.lerp(capColour,.90*smooth(low,on,f)*(1-smooth(off,high,f))*smooth(.45,.99,q));
   }
   current.push(F.v([x,y,z],tint));
  }
  if(prev)for(let i=0;i<current.length-1;i++)F.quad(prev[i],current[i],current[i+1],prev[i+1]);
  if(bindRay)tip=current.at(-1);
  prev=current;
 }
 if(filament){
  const i=tip*3,point=F.p.slice(i,i+3);
  appendFinFilament(tip,point,filament,near,(p,u)=>F.v(p,shade(ribFin,rawFin,.16+.32*u)),(a,b,c)=>F.tri(a,b,c));
 }
}
function caudal(F,near,{name,root,rim},tip,waterSlots){
 F.part(name,root);
 const count=rim.length,tailRim=rim.map((p,i)=>i===(count-1)/2?tip:p);
 const steps=near?3:1,knots=waterSlots ? [] : null,inner=waterSlots ? [] : null;
 let cursor=0;
 const ends=tailRim.flatMap((p,j)=>{
  const row=j===count-1?[p]:Array.from({length:steps},(_,k)=>p.map((v,ai)=>lerp(v,tailRim[j+1][ai],k/steps)));
  if(knots){knots.push(cursor);cursor+=row.length;}
  return row;
 });
 let last=null;const n=ends.length;
 for(const u of [0,.14,.46,1]){
  const next=[];
  for(let j=0;j<n;j++){
   const a=j/(n-1),end=ends[j],p=root.map((v,k)=>lerp(v,end[k],u));
   if(!u)p[1]+=.007*(1-a*2);
   else if(u<1)p[0]+=.0037*Math.sin(Math.PI*a)*Math.sin(Math.PI*u);
   const tint=shade(rawFin,ribFin,.33+.22*(1-u)+.095*Math.cos(j*.85));
   if(stock?.tail)tint.lerp(stock.tail,.72*smooth(.018,.145,root[2]-p[2]));
   if(stripeColour){
    // Both tiers interpolate the same coarse central rays.
    const ray=Math.abs(j-(n-1)*.5)/steps,band=clamp(1-ray/stripeContinuation.halfRays);
    tint.lerp(stripeColour,stripeContinuation.gain*band*smooth(...stripeContinuation.fade,u));
   }
   next.push(F.v(p,tint));
  }
  if(last)for(let j=0;j<n-1;j++)F.quad(last[j],next[j],next[j+1],last[j+1]);
  if(knots){
   if(u===.14||u===.46)inner.push(next[0],next.at(-1));
   // Outer author knots first, then endpoints of the .14 and .46 rows.
   if(u===1)F.now.caudal=[...knots.map(i=>next[i]),...inner];
  }
  last=next;
 }
}
function fan(F,kind,pivot,rim,near,s){
 const label=s<0?'Port':'Starboard';
 F.part(label+' mobile '+kind);
 const steps=near?2:1,center=F.v(pivot,rawFin);
 F.now.paired={kind,side:s,center};
 const ped=kind==='pectoral';
 const points=rim.flatMap((p,j)=>j===rim.length-1?[p]:Array.from({length:steps},(_,i)=>p.map((v,k)=>lerp(v,rim[j+1][k],i/steps))));
 let prev=null;for(let j=0;j<points.length;j++){
  const p=points[j],f=j/(points.length-1),camber=Math.sin(Math.PI*f);
  const root=F.v(pivot.map((v,k)=>v+.55*p[k]+(k===0?(ped?.0104:.007)*camber*s:k===1&&ped?.0023*camber:0)),shade(rawFin,ribFin,.41+.11*Math.sin(j*2)));
  const tip=F.v(p.map((v,k)=>v+pivot[k]),shade(rawFin,ribFin,.12+.19*camber));
  if(prev){F.tri(center,prev[0],root);F.quad(prev[0],prev[1],tip,root);}
  prev=[root,tip];
 }
}
function rowScutes(S,near,sign,st){
 // Real raised lateral bony plates are needed on the scad, not the whiting.
 // Close keeps more individual edges; the same patch narrows to a low ridge far.
 S.part(sign<0?'Port lateral scute plates':'Starboard lateral scute plates');
 const n=near?19:8,[start,end,height]=profile.scuteRidge;
 for(let j=0;j<n;j++){
  const f=j/n,u=lerp(start,end,f),next=lerp(start,end,(j+.96)/n),t=sign*lerp(1.28,1.551,smooth(.18,.51,f));
  const at=(v,da,rise)=>{const q=cross(v,t+sign*da,st);q[0]+=sign*rise;return S.v(q,ivory,uv(v,t+sign*da));};
  const drop=height*(.66+.30*smooth(.15,.65,f))*(1-.35*smooth(.82,1,f));
  const a=at(u,-.108,.0002),b=at(u,.115,.0002),c=at(next,0,drop),d=at(next,-.080,.0001);
  S.tri(a,b,c,sign<0);S.tri(a,c,d,sign<0);
 }
}
function eyes(E,near,sg){
 E.part(sg<0?'Port ocular lens':'Starboard ocular lens');
 const [u,hardness,w,h]=profile.eye,[x,y,z]=cross(u,sg*hardness),base=[x,y,z],s=sg;
 const width=w,height=h;
 const center=E.v([x+s*.0055,y,z],C('#151b18'));
 let old=null,n=near?16:10;
 for(const [r,c,seat] of [[.39,'#171e19',.0052],[.55,'#927c51',.0047],[.82,'#a99b72',.0020],[1,'#728479',-.005]]){
  const ring=[];
  for(let j=0;j<n;j++){
   const t=j*TAU/n;
   ring.push(E.v([base[0]+s*(seat+.002*r*Math.cos(t)+.001*Math.abs(Math.sin(t))**4),base[1]+r*height*Math.cos(t),base[2]+r*width*Math.sin(t)],
    C(c).multiplyScalar(.88+.16*Math.sin(t+1.17)**2)));
  }
  for(let j=0;j<n;j++){const k=(j+1)%n;
   if(old)E.quad(old[j],ring[j],ring[k],old[k],sg<0);
   else E.tri(center,ring[j],ring[k],sg<0);
  }
  old=ring;
 }
}
return function buildBatches(near,waterSlots=false){
 const {sections:st,anchors,fins,tail,lod}=buildFishSkeleton(recipe,near);
 const S=new Batch(near?bodyCoat:farCoat),F=new Batch(),E=new Batch();
 skin(S,lod.sides,st,anchors,profile.coatSideSample);
 if(profile.beak?.upper){S.part('Upper beak');jawTube(S,profile.beak.upper,anchors.mouth,near);}
 lowerJaw(S,anchors.jaw,near);
 for(const slot of fins.median)ribbon(F,st,slot,near);
 caudal(F,near,tail,anchors.tail,waterSlots);
 for(const s of [-1,1]){
  eyes(E,near,s);cheekLine(S,near?9:5,st,s);
  if(profile.scuteRidge)rowScutes(S,near,s,st);
  const w=cross(fins.pectoral.seat[0],s*fins.pectoral.seat[1],st);w[0]-=s*.006;
  fan(F,'pectoral',w,fins.pectoral.rim.map(([x,y,z])=>[s*x,y,z]),near,s);
  if(fins.pelvic){
   const p=cross(fins.pelvic.seat[0],s*fins.pelvic.seat[1],st);p[1]+=.006;
   fan(F,'pelvic',p,fins.pelvic.rim.map(([x,y,z])=>[s*x,y,z]),near,s);
  }
 }
 return [S,F,E];
};
}

const whiting=coastalSilverProfiles['sand-whiting'],whitingRecipe=silverRecipe(whiting);
const whitingBatches=makeSilverBatches(whiting,whitingRecipe);
const silverBuilders=new Map([['sand-whiting',whitingBatches]]);
function silverBatches(id,near){
 if(!silverBuilders.has(id))silverBuilders.set(id,makeSilverBatches(landedSilverProfiles[id]));
 return silverBuilders.get(id)(near);
}

export function buildLandedCoastalSilver(mesh,id,near){
 const [S,F,E]=silverBatches(id,near),start=mesh.p.length,profile=landedSilverProfiles[id];
 const indices=!near && profile.indexedFar ? [] : null;
 // Bake the shared body coat before selecting an optional stock draw lane.
 const skinMap=S.finish(mesh,8,indices,profile.stockSkin || profile.scaledSkin ? 1 : 8);
 F.finish(mesh,2,indices);E.finish(mesh,3,indices);
 if(profile.activeAxial)
  mesh.mouthVertices=[skinMap ? skinMap[S.mouthVertex] : start/3+S.i.indexOf(S.mouthVertex)];
 if(indices)mesh.indices=Uint16Array.from(indices);
 if(Object.hasOwn(needleLandedProfiles,id)){
  // The catch records total length, not fork length. Measure the finished
  // mesh after its jaw pose and keep the true bill and tail in proportion.
  const p=mesh.p;
  let aft=p[start+2],fore=aft;
  for(let i=start+5;i<p.length;i+=3){aft=Math.min(aft,p[i]);fore=Math.max(fore,p[i]);}
  const mid=(fore+aft)*.5,scale=1/(fore-aft);
  for(let i=start;i<p.length;i+=3){
   p[i]*=scale;p[i+1]*=scale;p[i+2]=(p[i+2]-mid)*scale;
  }
 }
 return mesh;
}

// Model-side shape accents. A reader of one stock fight snapshot: never owns its clock, contacts or forces.
const q01=x=>Math.max(0,Math.min(1,x));
const fade=(a,b,x)=>{const t=q01((x-a)/(b-a));return t*t*(3-2*t);};
const span=(lo,hi,z)=>{const t=q01((z-lo)/(hi-lo));return 64*t*t*t*(1-t)*(1-t)*(1-t);};

// These are authoring values, not fish spawn, stamina physics, or native rig constants.
const whitingFight=whiting.fight;
function fishFightStyle(frame,profile) {
  const {stamina,burst,tailPhase,strikeBlend,looseLine,rail}=frame;
  const t=tailPhase*profile.strokeRate, recovered=1-fade(.08,.52,looseLine);
  const fresh=fade(...profile.fatigueBand,stamina);
  const cradle=rail?.stage==='scoop'?1-fade(0,.59,rail.age):1;
  const applied=(1-q01(strikeBlend))*cradle;
  const rollSize=Math.abs(rail?.roll ?? 0);
  const onSide=rail?.stage==='turn' ? fade(.035,.91,rollSize) :
    (rail?.stage==='settle' || rail?.stage==='scoop') ? profile.settleRoll[2]*fade(profile.settleRoll[0],profile.settleRoll[1],rollSize) : 0;
  const sign=rail?.roll<0?-1:1;
  const attack=applied*fresh*(.18+.82*fade(.13,.94,burst))*(.28+.72*recovered);
  const turn=applied*onSide*sign;
  const restful=applied*(1-fresh)*(1-onSide)*(1-.54*fade(.18,.80,burst));
  // Sample the same native stride; offsets are shape phase, not new stochastic events.
  const front=-profile.strike[0]*attack*Math.sin(t-.81)+profile.turn[0]*turn+profile.fatigueDetail[0]*restful*Math.sin(t*.56);
  const aft=profile.strike[1]*attack*Math.sin(t+.79)-profile.turn[1]*turn+profile.fatigueDetail[1]*restful*Math.sin(t*.67+.9);
  const bodyRoll=profile.turn[2]*turn+profile.strike[2]*attack*Math.sin(t-1.24)+profile.fatigueDetail[2]*restful*Math.sin(t*.52+.85);
  const arch=profile.strike[3]*attack*Math.sin(t+.24)+profile.turn[3]*Math.abs(turn)+profile.fatigueDetail[3]*restful*(.5+.5*Math.sin(t*.52));
  const airy=profile.fin[0]*attack*Math.sin(t-.32), brace=profile.fin[1]*turn, folds=profile.fin[2]*restful;
  return {front,aft,bodyRoll,arch,airy,brace,folds,attack,turn,restful};
}

function fishFightDetail(x,y,z,s,profile,paired=null) {
  // Bind these from the authoring mesh, not its bounding box. Existing mouth and tail zones remain identity.
  if(z>=profile.body[1] || z<=profile.body[0])return [x,y,z];
  if(paired) {
    const [px,,pz]=paired.root, side=paired.side;
    const f=side*(s.folds+s.airy)+s.brace*(.22+.54*side*Math.sign(s.brace));
    const c=Math.cos(f), sn=Math.sin(f), X=x-px,Z=z-pz;
    x=px+c*X+sn*Z; z=pz-sn*X+c*Z;
  }
  const anterior=span(...profile.front,z), posterior=span(...profile.aft,z);
  const roll=span(...profile.body,z)*s.bodyRoll, c=Math.cos(roll), sn=Math.sin(roll);
  return [c*x-sn*y+s.front*anterior+s.aft*posterior,
          sn*x+c*y+s.arch*span(...profile.body,z), z];
}

export function buildFightingWhiting(near,deferNormals=false){
 const batches=whitingBatches(near,true);
 const count=batches.reduce((n,b)=>n+b.p.length/3,0);
 const p=new Float32Array(count*3),c=new Float32Array(count*3),m=new Float32Array(count);
 const index=new Uint16Array(batches.reduce((n,b)=>n+b.i.length,0)), paired=[];
 const materials=[8,2,3];
 let from=0,to=0,caudal;
 for(const [j,b] of batches.entries()){
  const {p:base,c:colors}=b.restData(materials[j]),vertices=base.length/3;
  p.set(base,from*3);c.set(colors,from*3);m.fill(j===0 ? 1 : materials[j],from,from+vertices);
  for(const i of b.i)index[to++]=from+i;
  for(const part of b.seg){
   if(part.paired){
    const {center,side}=part.paired;
    paired.push({start:from+part.start,end:from+part.end,root:b.point(center),side});
   }else if(part.caudal){
    caudal=Uint16Array.from(part.caudal,i=>from+i);
   }
  }
  from+=vertices;
 }
 const base=p.slice(),g=new BufferGeometry();
 g.setIndex(new BufferAttribute(index,1));g.setAttribute('position',new BufferAttribute(p,3));
 // Fixed steps need only mouth and tail positions; the first draw fills normals before upload.
 if(deferNormals)g.setAttribute('normal',new BufferAttribute(new Float32Array(p.length),3));
 else g.computeVertexNormals();
 const n=g.getAttribute('normal').array;
 const views=[p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data}));
 // The body batch is first in the combined vertex buffer.
 const mouth=batches[0].mouthVertex,sampled=new Uint8Array(count);
 sampled[mouth]=1;
 for(const i of caudal)sampled[i]=1;
 function writeVertex(i,style,swim,amplitude,fin){
  const z=base[i+2],tail=Math.max(.26-z,0);
  // Same writer and Float32 buffer for the caudal receipt and eventual draw.
  const [x,y,depth]=fishFightDetail(base[i],base[i+1],z,style,whitingFight,fin);
  p[i]=x+amplitude*tail*tail*Math.sin(swim+8*z);p[i+1]=y;p[i+2]=depth;
 }
 function poseSurface(f,swim,amplitude){
  const style=fishFightStyle(f,whitingFight);
  writeVertex(mouth*3,style,swim,amplitude,null);
  for(const i of caudal)writeVertex(i*3,style,swim,amplitude,null);
  return style;
 }
 function pose(swim,amplitude,style){
  let k=0;
  for(let i=0,j=0;i<p.length;i+=3,j++){
   while(k<paired.length && j>=paired[k].end)k++;
   if(sampled[j])continue;
   const fin=k<paired.length && j>=paired[k].start?paired[k]:null;
   writeVertex(i,style,swim,amplitude,fin);
  }
  g.computeVertexNormals();
 }
 return {index,views,mouth:{positions:p,vertices:[mouth],head:fishHead(p)},pose,poseSurface,caudal};
}
