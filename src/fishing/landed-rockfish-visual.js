import { BufferAttribute,BufferGeometry,Color } from 'three';
import { clamp,lerp,smooth,TAU } from '../core/math.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { retainFishMouth } from './fish-mesh-surface.js';
import { fishCoat } from './fish-coat.js';
import { makeSnapperProfiles } from './landed-snapper-profiles.js';
import { buildFishSkeleton,sampleFishSection } from './fish-visual-skeleton.js';

// Shared blunt-headed reef rockfish. The existing catch draw applies the
// recorded length once. Nose and round-tail maximum are length endpoints.
const lods=[
 {sides:24,eyeball:12,bone:8,tail:18,paired:[18,10],web:[0,.39,.76,1],softWeb:true},
 {sides:12,eyeball:8,bone:4,tail:8,paired:[8,5],web:[0,.56,1],softWeb:false,
  keep:i=>i===0 || i===1 || i===3 || i===5 || i===6 || i===7 || i===8 || i===10 || i===12 || i===14 || i===15},
];
const marbledSections=[
 // relative length from mouth, half width, dorsal/ventral depth, mid y
 [.0,.019,.015,.014,.010],[.025,.032,.035,.023,.013],[.068,.046,.057,.037,.015],
 [.102,.057,.082,.055,.018],[.152,.068,.112,.078,.018],[.207,.078,.129,.094,.013],
 [.265,.086,.142,.111,.007],[.329,.089,.141,.124,.002],[.405,.085,.134,.124,.000],
 [.489,.075,.119,.115,-.003],[.561,.065,.100,.104,-.006],[.63,.052,.083,.082,-.008],
 [.694,.041,.065,.063,-.008],[.75,.031,.048,.046,-.009],[.801,.022,.035,.034,-.010],
 [.838,.020,.031,.026,-.009],
];

const marbled={
 lods,sections:marbledSections,eye:[.123,.77,.027,.025],brow:[.082,.139,.195,.009],
 operculum:[.227,.314,5,0,.028],crownCut:.0065,
 anchors:{mouth:[0,.009,.500],jaw:[0,-.031,.260],tail:[0,-.009,-.500]},
 jaw:{
  inner:[[0,-.014,.381],[.004,-.081,.346]],
  rim:[[-.018,-.010,.493],[.013,-.009,.493],[.036,-.025,.455],[.054,-.041,.363],[.060,-.051,.260],
       [.008,-.047,.255],[-.051,-.046,.274],[-.050,-.037,.350],[-.034,-.022,.435]],
 },
 fins:{
  dorsal:{span:[.236,.809],spines:[.020,.052,.082,.095,.103,.093,.104,.099,.094,.083,.071,.060],
   soft:[12,.061,.028],notch:.43},
  anal:{span:[.609,.799],rays:8,edge:[[0,0],[.20,.056],[.36,.099],[.53,.096],[.73,.056],[.89,.03],[1,0]]},
  pectoral:{seat:[.318,1.85,-.0085,0],arc:[-.24,1.34],radius:.198,spread:.37},
  pelvic:{seat:[.246,2.80,-.0085,.0048],arc:[.32,1.18],radius:.138,spread:.37},
 },
 tail:{root:[0,-.009,-.321],curve:[.035,2.4],rows:[[0,.026],[.13,.029],[.39,.061],[.68,.082],[1,.079]]},
 colours:['#ad8c73','#594337','#775044','#aa7c58','#e4cf9d'],
 paint:{base:[.51,.335,.24],backLoss:[.06,.10,.081],bellyLift:[.27,.28,.19],lineLoss:[.025,.017,.014]},
 saddles:[.263,.371,.499,.629,.754],marbling:.29,
};
// S. schlegelii: longer head/oblique maxilla, thirteen hard dorsal spines
// and a sharper posterior hard/soft transition; keep its rounded caudal.
const schlegelii={
 lods,eye:[.141,.93,.024,.023],brow:[.101,.151,.210,.0062],
 operculum:[.218,.337,5,2,.037],crownCut:.004,
 sections:[
  [0,.016,.014,.014,.013],[.025,.025,.029,.021,.015],[.068,.038,.050,.036,.018],
  [.102,.048,.071,.051,.020],[.152,.061,.093,.068,.021],[.207,.073,.113,.087,.016],
  [.265,.079,.151,.113,.010],[.329,.082,.157,.130,.006],[.405,.084,.153,.137,0],
  [.489,.078,.128,.120,-.005],[.561,.070,.113,.110,-.009],[.630,.059,.095,.093,-.011],
  [.694,.047,.077,.076,-.012],[.750,.035,.057,.056,-.011],[.801,.025,.040,.039,-.010],
  [.838,.021,.035,.029,-.010],
 ],
 anchors:{mouth:[0,.011,.500],jaw:[0,-.038,.238],tail:[0,-.010,-.500]},
 jaw:{
  inner:[[0,-.013,.387],[.002,-.071,.334]],
  rim:[[-.014,-.008,.494],[.012,-.007,.495],[.032,-.018,.460],[.048,-.034,.354],[.050,-.049,.252],
       [.006,-.048,.238],[-.046,-.044,.258],[-.051,-.038,.347],[-.035,-.020,.432]],
 },
 fins:{
  dorsal:{span:[.227,.817],spines:[.019,.042,.068,.089,.102,.114,.117,.107,.099,.084,.073,.048,.063],
   soft:[13,.072,.019],notch:.56},
  anal:{span:[.626,.816],rays:10,edge:[[0,0],[.18,.066],[.36,.082],[.55,.078],[.75,.045],[.91,.019],[1,0]]},
  pectoral:{seat:[.318,1.78,-.009,0],arc:[-.15,1.26],radius:.185,spread:.43},
  pelvic:{seat:[.237,2.78,-.0085,.0048],arc:[.28,1.22],radius:.121,spread:.34},
 },
 tail:{root:[0,-.010,-.327],curve:[.026,2.8],rows:[[0,.027],[.13,.032],[.39,.063],[.68,.083],[1,.084]]},
 colours:['#9a9f87','#505952','#556361','#7d8880','#c5c1a4'],
 paint:{base:[.40,.454,.404],backLoss:[.134,.131,.107],bellyLift:[.26,.263,.229],lineLoss:[.018,.021,.016]},
 saddles:[],marbling:.24,
};

// Roundtails are measured at the real central caudal ray. These members
// share the reef topology, not the cranial armature of Sebastes.
function spinedAnal(span,hard,soft){
 const rays=hard.length+soft.length;
 const edge=[[0,0]];
 for(const [i,h] of hard.entries())edge.push([(i+.5)/rays,.49*h],[(i+1)/rays,h]);
 for(const [i,h] of soft.entries())edge.push([(i+1+hard.length)/rays,h]);
 return {span,rays,hardRays:hard.length,edge};
}

const redspotted={
 visibleSlackEscape:true,
 lods,eye:[.157,1.02,.024,.024],brow:[.087,.145,.213,.0040],
 operculum:[.268,.358,3,0,.013],crownCut:.003,
 sections:[
  [0,.028,.013,.016,.006],[.030,.037,.030,.028,.008],[.070,.049,.053,.043,.013],
  [.109,.060,.075,.061,.017],[.157,.071,.099,.078,.017],[.218,.079,.123,.099,.012],
  [.285,.084,.144,.126,.005],[.343,.088,.148,.139,0],[.414,.086,.143,.145,-.004],
  [.483,.080,.129,.130,-.005],[.559,.071,.108,.112,-.008],[.632,.060,.084,.089,-.009],
  [.698,.049,.066,.069,-.011],[.752,.037,.051,.050,-.011],[.810,.027,.036,.036,-.011],
  [.857,.023,.031,.032,-.010],
 ],
 anchors:{mouth:[0,.006,.500],jaw:[0,-.024,.306],tail:[0,-.010,-.500]},
 jaw:{
  inner:[[0,-.013,.410],[0,-.069,.366]],
  rim:[[0,-.010,.492],[.022,-.012,.482],[.043,-.026,.442],[.048,-.041,.374],
      [.045,-.045,.300],[0,-.050,.289],[-.044,-.045,.300],[-.048,-.041,.374],
      [-.043,-.026,.442],[-.022,-.012,.482]],
 },
 fins:{
  dorsal:{span:[.244,.823],spines:[.024,.063,.116,.127,.121,.118,.108,.097,.089,.082,.073],
   soft:[16,.081,.031],notch:.60},
  anal:spinedAnal([.613,.815],[.053,.090,.096],[.100,.098,.089,.075,.061,.048,.032,.008]),
  pectoral:{seat:[.355,1.78,-.009,0],arc:[-.18,1.15],radius:.191,spread:.39},
  pelvic:{seat:[.304,2.73,-.010,.004],arc:[.29,1.10],radius:.169,spread:.34},
 },
 tail:{root:[0,-.010,-.340],curve:[.045,2.9],rows:[[0,.032],[.19,.042],[.44,.069],[.74,.100],[1,.101]]},
 colours:['#a88a75','#574447','#785552','#b35535','#dfc59e'],
 paint:{base:[.60,.45,.38],backLoss:[.116,.096,.073],bellyLift:[.24,.24,.23],lineLoss:[.019,.017,.016]},
 saddles:[.148,.274,.388,.497,.631,.749],marbling:.14,
 spots:{along:13,around:9,radius:.27,strength:.57,colour:'#b6543c'},
};

const honeycomb={
 lods,eye:[.140,.98,.025,.025],brow:[.078,.129,.198,.0041],
 operculum:[.250,.348,2,0,.010],crownCut:.0026,
 sections:[
  [0,.026,.014,.017,.007],[.030,.034,.032,.029,.009],[.070,.044,.057,.041,.014],
  [.109,.053,.079,.057,.017],[.154,.062,.102,.073,.016],[.212,.068,.119,.088,.010],
  [.274,.073,.135,.113,.003],[.336,.075,.137,.132,-.003],[.405,.074,.136,.139,-.005],
  [.474,.071,.125,.128,-.007],[.546,.063,.104,.109,-.008],[.619,.054,.084,.088,-.010],
  [.686,.043,.064,.067,-.010],[.742,.034,.053,.054,-.011],[.795,.026,.046,.047,-.011],
  [.840,.022,.044,.045,-.010],
 ],
 anchors:{mouth:[0,.007,.500],jaw:[0,-.027,.288],tail:[0,-.010,-.500]},
 jaw:{
  inner:[[0,-.014,.413],[0,-.068,.352]],
  rim:[[0,-.010,.493],[.020,-.012,.483],[.037,-.026,.434],[.047,-.043,.354],
      [.046,-.046,.285],[0,-.051,.277],[-.045,-.046,.285],[-.047,-.043,.354],
      [-.037,-.026,.434],[-.020,-.012,.483]],
 },
 fins:{
  dorsal:{span:[.228,.809],spines:[.021,.065,.109,.115,.115,.113,.114,.111,.113,.111,.109],
   soft:[16,.090,.037],notch:.76},
  anal:spinedAnal([.596,.799],[.051,.100,.101],[.104,.099,.084,.073,.061,.047,.031,.008]),
  pectoral:{seat:[.336,1.85,-.009,0],arc:[-.17,1.17],radius:.204,spread:.44},
  pelvic:{seat:[.276,2.70,-.010,.004],arc:[.26,1.13],radius:.171,spread:.37},
 },
 tail:{root:[0,-.010,-.316],curve:[.054,2.65],rows:[[0,.044],[.21,.049],[.48,.072],[.76,.103],[1,.107]]},
 colours:['#ba9a78','#756350','#796448','#9b784d','#dfc5a2'],
 paint:{base:[.69,.55,.42],backLoss:[.091,.082,.056],bellyLift:[.20,.22,.21],lineLoss:[.012,.009,.006]},
 saddles:[],marbling:.10,
 spots:{along:11,around:9,radius:.43,strength:.61,colour:'#3f2b23',tail:[[.48,.22],[.48,.56],[.48,.85],[.76,.11],[.76,.40],[.76,.72]]},
};

// Threeline grunt (Haemulidae). Shared reef mesh, with faint adult-oriented colour and no paper/active routing.
const threelineGrunt={
 lods,eye:[.150,.92,.027,.026],brow:[.097,.151,.199,.0008],
 operculum:[.260,.341,1,0,.008],crownCut:.0011,
 sections:[
   [0,.014,.017,.014,.010],[.024,.021,.034,.024,.013],[.061,.032,.053,.035,.015],
   [.103,.039,.075,.049,.017],[.150,.050,.095,.065,.016],[.205,.061,.111,.080,.012],
   [.272,.067,.122,.099,.007],[.333,.069,.124,.109,.001],[.401,.067,.122,.113,-.003],
   [.476,.061,.112,.106,-.007],[.550,.053,.098,.093,-.009],[.627,.044,.080,.078,-.010],
   [.703,.034,.061,.059,-.010],[.765,.026,.045,.045,-.010],[.817,.019,.033,.032,-.009],
   [.860,.015,.025,.023,-.008],
 ],
 anchors:{mouth:[0,.010,.500],jaw:[0,-.022,.317],tail:[0,-.008,-.462]},
 jaw:{
   inner:[[0,-.006,.439],[0,-.028,.400]],
   rim:[[0,.001,.497],[.014,.001,.491],[.022,-.006,.468],[.027,-.014,.428],[.025,-.020,.370],
     [0,-.023,.348],[-.025,-.020,.370],[-.027,-.014,.428],[-.022,-.006,.468],[-.014,.001,.491]],
 },
 fins:{
   dorsal:{span:[.254,.831],spines:[.018,.035,.050,.064,.072,.074,.073,.069,.064,.059,.054,.049,.044],
     soft:[17,.042,.014],notch:.94},
   anal:spinedAnal([.639,.809],[.019,.030,.040],[.041,.044,.041,.035,.030,.022,.014,.004]),
   pectoral:{seat:[.336,1.72,-.010,0],arc:[-.095,.90],radius:.174,spread:.28},
   pelvic:{seat:[.300,2.64,-.010,.001],arc:[.25,1.05],radius:.111,spread:.27},
 },
 tail:{root:[0,-.008,-.342],curve:[-.038,2.16],rows:[[0,.022],[.18,.031],[.40,.059],[.69,.085],[1,.101]]},
 colours:['#9b8e73','#595343','#6a6655','#90805f','#d3c8a9'],
 paint:{base:[.487,.465,.389],backLoss:[.259,.255,.227],bellyLift:[.224,.246,.273],lineLoss:[.018,.014,.010]},
 saddles:[],marbling:.035,
 stripes:{up:[.65,.42,.19],width:.016,colour:'#77745f',length:[.172,.779]},
};

const C=s=>new Color(s);
export const landedRockfishProfiles=Object.freeze({'marbled-rockfish':marbled,'black-rockfish':schlegelii});
// Active binding belongs to these registered variants, not to a reusable geometry template.
export const landedGrouperProfiles=Object.freeze({
 grouper:{...redspotted,activeAxial:true,flankPattern:true},
 'honeycomb-grouper':{...honeycomb,activeAxial:true},
});
export const landedSnapperProfiles=makeSnapperProfiles(lods,spinedAnal);
export const landedGruntProfiles=Object.freeze({'threeline-grunt':{...threelineGrunt,carryStockLandingStroke:true}});

function buildRockfishSurface(id,near){
 const recipe=landedRockfishProfiles[id]??landedGrouperProfiles[id]??landedSnapperProfiles[id]??landedGruntProfiles[id];
 const {sections,anchors,fins,tail,lod}=buildFishSkeleton(recipe,near);
 const [flesh,deep,finDark,ochre,cream]=recipe.colours.map(C),lipCut=recipe.lipCut;
 const coat=fishCoat.coastalSilver(recipe.paint),tint=new Color(),spots=recipe.spots;
 const spotColour=spots&&C(spots.colour),stripes=recipe.stripes,stripeColour=stripes&&C(stripes.colour);
 const p=[],c=[],m=[],indices=[];
 let lane=1;
 const add=(point,rgb)=>{const i=m.length;p.push(...point);c.push(rgb.r,rgb.g,rgb.b);m.push(lane);return i;};
 const tri=(a,b,d,flip=false)=>indices.push(a,flip?d:b,flip?b:d);
 const quad=(a,b,d,e,flip=false)=>{tri(a,b,d,flip);tri(a,d,e,flip);};
 const mix=(a,b,t)=>a.map((v,k)=>lerp(v,b[k],t));
 function flank(u,t){
  const [,w,h,d,y]=sampleFishSection(sections,u),up=Math.cos(t),x=Math.sin(t);
  const canthus=smooth(.060,.115,u)*(1-smooth(.220,.256,u));
  const brow=canthus*(.006*Math.cos(t*4)-recipe.crownCut)*smooth(.48,1,up);
  let height=y+up*(up>=0?h:d)+brow;
  if(lipCut && u<lipCut[0]){
   // Behind the small upper lip, make room for the authored lower rim.
   // The old flat nose cap swallowed the lower lip on oblique views.
   height+=Math.max(0,lipCut[1]-height)*(1-smooth(0,lipCut[0],u));
  }
  return [w*x*(1-.10*up*up),height,.5-u];
 }
 function skin(u,t){
  const up=Math.cos(t),flank=Math.abs(Math.sin(t));
  const cloud=Math.sin(29*u+6*up)*Math.sin(11*up-18*u)+.27*Math.cos(38*up+36*u+2*Math.sin(23*u));
  const mix=smooth(-.21,.78,cloud)*smooth(.135,.275,u)*(1-smooth(.87,1,u));
  tint.copy(coat(u,up)).lerp(deep,recipe.marbling*mix);
  let saddle=0;
  for(const [j,x] of recipe.saddles.entries()){
   const dx=(u-x)/(.035+(j%2)*.006),dy=(up-(.69+.075*Math.sin(j*1.8)))/.21;
   saddle=Math.max(saddle,1-smooth(.55,1.28,Math.hypot(dx+.18*dy,dy)));
  }
  tint.lerp(ochre,.69*saddle*smooth(.38,.59,flank));
  if(spots){
   // Low-frequency, surface-space cells; dense skin grain is not geometry.
   const v=spots.around*Math.abs(t)/Math.PI+.13*Math.sin(22*u);
   const row=Math.round(v),a=spots.along*u+(row%2)*.5+.09*Math.sin(row*2.61);
   const d=Math.hypot(a-Math.round(a),v-row);
   tint.lerp(spotColour,(1-smooth(.63*spots.radius,spots.radius,d))*spots.strength*smooth(-.89,-.25,up));
  }
  if(stripes){
   const [start,end]=stripes.length;
   const distance=Math.min(...stripes.up.map(y=>Math.abs(up-y)));
   const coverage=(1-smooth(.37,1.27,distance/stripes.width))*smooth(start-.04,start+.06,u)*(1-smooth(end-.04,end+.06,u));
   tint.lerp(stripeColour,.89*coverage);
  }
  return tint;
 }
 let old=null,first=null,mouthVertex=null;
 // A few read stations anchor the saddle colour in both resolutions without
 // raising the whole body tessellation or changing the section envelope.
 const bodyStations=[...new Set([...sections.map(r=>r[0]),...recipe.saddles])].sort((a,b)=>a-b);
 let around=Array.from({length:lod.sides+1},(_,i)=>TAU*(i/lod.sides-.5));
 if(stripes){
  // Keep actual color edge and centre samples even on the coarse hull.
  // A uniform coarse ring alone can miss a stripe completely.
  for(const y of stripes.up)for(const d of [-1.55,0,1.55]){
   const a=Math.acos(y+d*stripes.width);around.push(-a,a);
  }
  around.sort((a,b)=>a-b);around=around.filter((v,i,a)=>i===0 || v-a[i-1]>1e-6);
 }
 if(recipe.saddles.length){
  const flank=Math.acos(.707);
  around.push(-flank,flank);around.sort((a,b)=>a-b);
 }
 for(const u of bodyStations){
  const ring=around.map(t=>add(flank(u,t),skin(u,t)));
  if(old)for(let j=1;j<around.length;j++)quad(old[j-1],ring[j-1],ring[j],old[j],true);
  first??=ring;old=ring;
 }
 const end=sections.at(-1);
 for(const [ring,cap,front] of [[first,anchors.mouth,true],[old,[0,end[4],.5-end[0]],false]]){
  const q=add(cap,skin(.5-cap[2],Math.PI*.5));
  if(front && recipe.activeAxial)mouthVertex=q;
  for(let j=1;j<around.length;j++)tri(q,ring[j-1],ring[j],front);
 }
 // Retain R1's closed lower jaw around its true hinge; no line or hook.
 const cos=Math.cos(.039),sin=Math.sin(.039),[,hy,hz]=anchors.jaw;
 const restJaw=([x,y,z])=>{
  const dy=y-hy,dz=z-hz;
  return [x,hy+dy*cos+dz*sin,hz-dy*sin+dz*cos];
 };
 const [roof,floor]=recipe.jaw.inner.map((v,i)=>add(restJaw(v),i?flesh:cream)),joints=[];
 for(const v of recipe.jaw.rim)joints.push(add(restJaw(v),skin(.5-v[2],Math.sign(v[0])*2.61).lerp(cream,.16)));
 for(let j=0;j<joints.length;j++){const k=(j+1)%joints.length;tri(roof,joints[j],joints[k]);tri(floor,joints[k],joints[j]);}

 function crest(a,b,d,side,n){
  let prev=null;
  for(let j=0;j<=n;j++){
   const t=j/n,w=Math.sin(Math.PI*t),q=a.map((v,k)=>(1-t)**2*v+2*t*(1-t)*b[k]+t*t*d[k]);
   const edge=[q[0]+side*(.001+.006*w),q[1]-.0016-.0062*w,q[2]-.004*w];
   const row=[add(q,flesh),add(edge,tint.copy(flesh).multiplyScalar(.88))];
   if(prev)quad(prev[0],row[0],row[1],prev[1],side<0);
   prev=row;
  }
 }
 for(const side of [-1,1]){
  const [a,b,d,height]=recipe.brow,front=flank(a,side*.62),peak=flank(b,side*.65),end=flank(d,side*.78);
  front[1]+=.001;peak[1]+=height;end[1]+=.0048;crest(front,peak,end,side,lod.bone);
  const [start,finish,frontCount,backCount,reach]=recipe.operculum;
  for(let j=0;j<frontCount+backCount;j++){
   const back=j>=frontCount,i=back?j-frontCount:j,angle=side*((back?1.04:.91)+(back?.34:.266)*i);
   const u=lerp(start,finish,Math.sin(i*Math.PI/8))+(back?.044:0),v=flank(u,angle);
   const q=[v[0]+side*.006,v[1]-.007,v[2]-.018],tip=[v[0]+side*(.0062-i*.00072),v[1]-.011,v[2]-reach+i*.003];
   crest(v,q,tip,side,lod.bone/2);
  }
 }
 lane=2;
 const stain=(u,v)=>.13+.29*smooth(.11,.88,.5+.5*Math.sin(26*u+16*v)*Math.sin(17*v-9*u));
 const fin=(s,t)=>tint.copy(finDark).lerp(ochre,.34+stain(s,t));
 const dorsal=fins.dorsal,spines=dorsal.spines.length,[soft,softHeight,softArc]=dorsal.soft,total=spines+soft;
 function dorsalRow(i,between){
  const a=i/total,hard=i<spines,u=lerp(...dorsal.span,a),root=flank(u,0),tip=root.slice();
  const k=Math.min(spines-1,Math.floor(i));
  const h=hard?lerp(dorsal.spines[k],dorsal.spines[Math.min(spines-1,k+1)],i%1):
   (softHeight+softArc*Math.sin(Math.PI*clamp((i-spines+1)/soft,0,1)))*(1-smooth(.78,1,a));
  tip[1]+=(i===spines?dorsal.notch:1)*(h*(between?(hard?.76:.91):1)+.002);
  tip[2]-=(hard?.013:.026)*Math.sin(Math.PI*a);root[1]-=.006;
  return lod.web.map((v,k)=>{
   const p=mix(root,tip,v);p[0]+=.007*Math.sin(Math.PI*v)*Math.sin(Math.PI*a);
   return add(p,fin(a,v).lerp(cream,k===2?.09*Math.sin(Math.PI*v):0));
  });
 }
 const addStrip=(a,b,flip=false)=>{if(a)for(let j=1;j<b.length;j++)quad(a[j-1],b[j-1],b[j],a[j],flip);};
 let prev=null;
 for(let i=0;i<=total;i++){
  const row=dorsalRow(i,false);addStrip(prev,row);prev=row;
  if(i<total && (i<spines || lod.softWeb)){
   const web=dorsalRow(i+.5,true);addStrip(prev,web);prev=web;
  }
 }
 prev=null;const anal=fins.anal,n=anal.rays*(near?2:1);
 const rows=Array.from({length:n+1},(_,j)=>j/n);
 // Resolve the membrane valleys between true hard rays on both meshes.
 if(!near && anal.hardRays){
  for(let j=0;j<anal.hardRays;j++)rows.push((j+.5)/anal.rays);
  rows.sort((a,b)=>a-b);
 }
 for(const q of rows){
  const u=lerp(...anal.span,q),root=flank(u,Math.PI),h=sampleFishSection(anal.edge,q)[1];
  root[1]+=.006;
  const row=[0,.53,1].map(v=>add([.002*Math.sin(v*Math.PI)*Math.sin(q*Math.PI),root[1]-v*(.004+h),root[2]-.026*v*Math.sin(q*Math.PI)],fin(q,v)));
  addStrip(prev,row);prev=row;
 }
 prev=null;
 const tailSpots=spots?.tail,tailRoot=tailSpots&&new Color(),coarseTail=recipe.lods[1].tail;
 function tailGrain(u,f){
  let coverage=0;
  for(const [at,across] of tailSpots){
   const radius=lerp(.235,.177,at);
   const d=Math.hypot((u-at)/radius,(f-across)/(radius*.75));
   coverage=Math.max(coverage,1-smooth(.40,1,d));
  }
  return coverage;
 }
 const caudalPaint=(u,f)=>{
  if(!tailSpots)return fin(u,f);
  // Carry the peduncle undertone across the joint. Sample common ray
  // columns on both meshes; independent dots flicker at a tier change.
  const root=tailRoot.copy(coat(.5-tail.root[2],2*f-1));
  const base=fin(u,f).lerp(root,.15*(1-smooth(.04,.50,u)));
  const column=f*coarseTail,lo=Math.floor(column);
  const grain=lerp(tailGrain(u,lo/coarseTail),tailGrain(u,Math.min(coarseTail,lo+1)/coarseTail),column-lo);
  return base.lerp(spotColour,grain*.48);
 };
 for(const [u,w] of tail.rows){
  const row=[];
  for(let j=0;j<=lod.tail;j++){
   const f=j/lod.tail,q=2*f-1,[rise,power]=tail.curve;
   const rim=rise*u*u*Math.abs(q)**power;
   const v=[.0035*Math.sin(Math.PI*u)*Math.sin(f*Math.PI),tail.root[1]+q*w,lerp(tail.root[2],anchors.tail[2],u)+rim];
   row.push(add(u===1 && j===lod.tail/2?anchors.tail:v,caudalPaint(u,f)));
  }
  addStrip(prev,row);prev=row;
 }
 for(const side of [-1,1])for(const [ix,f] of [fins.pectoral,fins.pelvic].entries()){
  const count=lod.paired[ix],[u,theta,into,up]=f.seat,root=flank(u,side*theta);
  root[0]+=side*into;root[1]+=up;
  const seat=add(root,ochre),angle=side*.2134,cos=Math.cos(angle),sin=Math.sin(angle);let old=null;
  for(let j=0;j<=count;j++){
   const q=j/count,t=lerp(...f.arc,q),r=f.radius*(1-.15*q+.04*Math.sin(9*q));
   const d=[side*r*f.spread*Math.sin(1.9*t+.14),-.82*r*Math.sin(t),-r*Math.cos(t)];
   const row=(near?[.38,.71,1]:[.54,1]).map(v=>{
    const x=d[0]*v+side*.016*Math.sin(Math.PI*q)*Math.sin(Math.PI*v),z=d[2]*v;
    return add([root[0]+x*cos-z*sin,root[1]+d[1]*v,root[2]+x*sin+z*cos],fin(q,v));
   });
   if(old){
    tri(seat,old[0],row[0],side<0);
    for(let k=0;k<row.length-1;k++)quad(old[k],old[k+1],row[k+1],row[k],side<0);
   }
   old=row;
  }
 }
 lane=3;
 const [u,angle,w,h]=recipe.eye;
 for(const side of [-1,1]){
  const [x,y,z]=flank(u,side*angle),centre=add([x+side*.0055,y+.003,z],C('#1d1512'));let old=null;
  for(const [radius,offset,col] of [[.47,.006,'#1c1512'],[.63,.005,'#bd8951'],[.82,.002,'#805b3b'],[1,-.006,'#796150']]){
   const rgb=C(col),ring=Array.from({length:lod.eyeball},(_,j)=>{
    const t=TAU*j/lod.eyeball,dy=Math.sin(t);
    return add([x+side*(offset+.004*radius*dy),y+dy*h*radius,z+Math.cos(t)*w*radius],rgb);
   });
   for(let j=0;j<ring.length;j++){const k=(j+1)%ring.length;
    if(old)quad(old[j],ring[j],ring[k],old[k],side>0);
    else tri(centre,ring[j],ring[k],side>0);
   }
   old=ring;
  }
 }
 const positions=new Float32Array(p),colours=new Float32Array(c),materials=new Float32Array(m),indices16=new Uint16Array(indices);
 const g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(positions,3));
 g.setIndex(new BufferAttribute(indices16,1));g.computeVertexNormals();
 const surface={p:positions,n:g.attributes.normal.array,c:colours,m:materials,index:indices16,mouthVertex};
 g.dispose();
 return surface;
}

export function buildLandedRockfish(id,near){
 const {p,n,c,m,index,mouthVertex}=buildRockfishSurface(id,near);
 const mesh=vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
 if(mouthVertex!==null)mesh.mouth=retainFishMouth(p,[mouthVertex]);
 return mesh;
}
