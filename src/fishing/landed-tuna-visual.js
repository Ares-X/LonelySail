import { BufferAttribute,BufferGeometry,Color } from 'three';
import { lerp,smooth,TAU } from '../core/math.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { fishCoat } from './fish-coat.js';
import { buildFishSkeleton,sampleFishSection } from './fish-visual-skeleton.js';

// Spindle fish share a fast-swimmer body, three separated median membranes,
// independent finlets, six peduncle keels and a deeply forked caudal blade.
// Coordinates are fractions of the recorded fork length (not tail-tip length).
const lods=[
 {around:24,median:4,finlet:5,tail:3,eye:14,blade:2,skinBands:2},
 {around:12,median:2,finlet:3,tail:1,eye:8,blade:1,skinBands:1,
  keep:(i,n)=>i<3 || i%2===0 || i===n-1},
];
const bluefin={
 lods, shoulders:.10, pectoralArc:.24, // radians at the live shoulder
 sections:[
  [0,.014,.006,.009,.010],[.029,.024,.022,.016,.011],[.070,.038,.047,.032,.016],
  [.112,.051,.073,.051,.012],[.157,.064,.096,.072,.010],[.203,.077,.116,.096,.007],
  [.247,.092,.137,.119,.003],[.305,.100,.145,.139,0],[.376,.102,.146,.145,-.002],
  [.444,.099,.138,.140,-.003],[.515,.091,.122,.121,-.004],[.591,.074,.105,.102,-.007],
  [.662,.060,.083,.081,-.008],[.733,.047,.062,.057,-.008],[.802,.032,.039,.038,-.006],
  [.854,.022,.023,.023,-.005],[.896,.015,.015,.014,-.005],[.934,.013,.014,.014,-.005],
 ],
 anchors:{mouth:[0,.010,.500],jaw:[0,-.029,.361],tail:[0,-.005,-.500]},
 jaw:[[-.014,-.006,.490],[.009,-.006,.492],[.029,-.014,.460],[.038,-.020,.419],[.041,-.030,.366],
      [.014,-.035,.358],[-.031,-.034,.369],[-.041,-.023,.408],[-.024,-.014,.457]],
 eye:[.109,1.01,.024,.021],
 fins:{
  median:[
   [1,.319,.506,0,[[0,.003],[.16,.051],[.30,.076],[.55,.052],[.78,.025],[1,.001]]],
   [1,.528,.659,4.4,[[0,0],[.14,.071],[.25,.103],[.39,.062],[.54,.026],[.76,.012],[1,0]],['#805044',.72]],
   [-1,.587,.710,5.1,[[0,0],[.15,.060],[.26,.093],[.40,.055],[.56,.022],[.77,.010],[1,0]]],
  ],
  finlets:[[1,9,.668,.907,.0128,.0067],[-1,8,.719,.907,.0128,.0067]],
  paired:[
   {seat:[.284,1.68,.010,0],rim:[[.008,.011,-.017],[.032,.016,-.058],[.061,.002,-.117],
    [.080,-.017,-.162],[.052,-.031,-.131],[.028,-.037,-.080],[.014,-.026,-.036],[.001,-.018,-.017]]},
   {seat:[.288,2.82,.003,.004],sharedSeat:true,rim:[[.003,-.008,-.012],[.022,-.033,-.039],
    [.020,-.028,-.076],[.019,-.024,-.054],[.013,-.022,-.037],[.003,-.009,-.016]]},
  ],
 },
 tail:{root:[0,-.005,-.424],notch:6,camber:.0056,keels:[.0068,.036,.0068],rim:[
  [0,.163,-.595],[0,.151,-.598],[0,.119,-.580],[0,.084,-.552],[0,.051,-.526],[0,.026,-.508],
  [0,-.005,-.500],[0,-.035,-.514],[0,-.061,-.534],[0,-.091,-.560],[0,-.127,-.584],[0,-.158,-.599],[0,-.169,-.593],
 ]},
 paint:{base:[.58,.63,.68],backLoss:[.417,.395,.326],bellyLift:[.25,.216,.153],lineLoss:[.009,.013,.014]},
 colours:['#576868','#6f8191','#a38f60','#e4eae1'],
};
const skipjack={
 lods, shoulders:0, paper:true,
 // Original stations supply their absolute dorsal/ventral levels. Convert
 // those to radii about the centreline; their measured profile is unchanged.
 sections:[
  [0,.003,.004,-.004],[.035,.020,.028,-.021],[.073,.040,.047,-.029],[.124,.058,.068,-.043],
  [.192,.073,.090,-.064],[.247,.082,.108,-.082],[.32,.080,.132,-.110],[.40,.083,.128,-.119],
  [.475,.078,.114,-.116],[.55,.074,.084,-.090],[.63,.059,.061,-.072],[.72,.043,.037,-.049],
  [.806,.028,.019,-.030],[.875,.019,.013,-.018],[.932,.015,.010,-.012],[.943,.009,.008,-.009],
 ].map(([u,w,d,v])=>[u,w,(d-v)*.5,(d-v)*.5,(d+v)*.5]),
 anchors:{mouth:[0,0,.475],jaw:[0,-.025,.312],tail:[0,.005,-.525]},
 jaw:[[-.007,-.002,.473],[.009,-.004,.468],[.019,-.014,.439],[.026,-.025,.402],[.032,-.034,.345],
      [.022,-.037,.322],[-.026,-.034,.335],[-.031,-.029,.392],[-.021,-.014,.444]],
 eye:[.134,1.14,.0214,.0188],
 fins:{
  median:[
   [1,.316,.539,0,[[0,0],[.14,.076],[.28,.071],[.39,.042],[.61,.024],[.89,.01],[1,0]]],
   [1,.553,.670,3.5,[[0,0],[.17,.043],[.34,.055],[.48,.029],[.79,.016],[1,0]]],
   [-1,.584,.704,4.0,[[0,0],[.18,.037],[.33,.056],[.59,.038],[.80,.014],[1,0]]],
  ],
  finlets:[[1,8,.676,.898,.025,.012],[-1,7,.712,.914,.025,.012]],
  paired:[
   {seat:[.271,1.70,.006,0],rim:[[.014,.001,-.010],[.047,-.036,-.053],[.119,-.056,-.153],
    [.077,-.067,-.140],[.035,-.053,-.091],[.008,-.011,-.039]]},
   {seat:[.333,2.62,.002,.004],rim:[[.008,-.005,-.010],[.030,-.037,-.057],
    [.024,-.049,-.113],[.013,-.031,-.087],[.004,-.009,-.044]]},
  ],
 },
 tail:{root:[0,.001,-.469],notch:6,camber:.008,keels:[.0044,.013,.0044],rim:[
  [0,.168,-.643],[0,.158,-.599],[0,.104,-.518],[0,.057,-.495],[0,.042,-.475],[0,.028,-.495],
  [0,.005,-.525],[0,-.047,-.568],[0,-.106,-.613],[0,-.153,-.630],[0,-.145,-.586],[0,-.081,-.524],[0,-.030,-.474],
 ]},
 paint:{base:[.63,.71,.73],backLoss:[.42,.47,.46],bellyLift:[.225,.149,.069],lineLoss:[-.015,-.021,-.017]},
 colours:['#3c4e65','#676f75','#777763','#dadcce'],
 bands:[-.105,-.247,-.389,-.531,-.665],
};

export const landedTunaProfiles=Object.freeze({bluefin,skipjack});

export function buildTunaSurface(id,near){
 const profile=landedTunaProfiles[id],{sections,anchors,fins,tail,lod}=buildFishSkeleton(profile,near);
 const [raw,rays,ochre,ivory]=profile.colours.map(s=>new Color(s)),ink=new Color('#394751');
 const skin=fishCoat.coastalSilver(profile.paint),colour=new Color();
 const z=u=>anchors.mouth[2]-u;
 const seatSections=near && fins.paired.some(fin=>fin.sharedSeat) ? buildFishSkeleton(profile,false).sections : sections;
 const last=sections.at(-1)[0];
 const p=[],c=[],m=[],indices=[];
 let lane=8;
 const add=(v,tint)=>{const i=m.length;p.push(...v);c.push(tint.r,tint.g,tint.b);m.push(lane);return i;};
 const tri=(a,b,d,flip=false)=>indices.push(a,flip?d:b,flip?b:d);
 const quad=(a,b,d,e,flip=false)=>{tri(a,b,d,flip);tri(a,d,e,flip);};
 const mix=(a,b,t)=>a.map((v,k)=>lerp(v,b[k],t));
 function surface(u,up,side,stations=sections){
  const [,w,d,v,y]=sampleFishSection(stations,u);
  return [side*w*Math.sqrt(Math.max(0,1-up*up))*(1-profile.shoulders*up*up),y+up*(up>=0?d:v),z(u)];
 }
 const bands=profile.bands??[];
 function belt(u){
  const wrist=smooth(.68,.93,u),width=(.023+.013*Math.sin(Math.PI*u))*(1-.27*wrist);
  return bands.map((q,i)=>({
   q:q+.036*Math.sin(8*u+1.7*i)+.036*wrist,width,
   strength:smooth(.179+.012*i,.248+.017*i,u)*(1-smooth(.793-.011*i,.892-.012*i,u))
    *(.76+.24*smooth(-.55,.45,Math.sin(u*(27+2*i)+1.8*i))),
  }));
 }
 function levels(stripes){
  if(!stripes.length)return Array.from({length:lod.around/2+1},(_,j)=>Math.cos(TAU*j/lod.around));
  // Pin both LODs to the painted band centres. Unaligned angular rings
  // smear the skipjack's ventral lines into a generic grey flank.
  const vals=[1,.86,.64,.42,.22,.035,-1];
  for(const [i,{q,width}] of stripes.entries()){
   const upper=i?stripes[i-1].q:.035,lower=i+1<stripes.length?stripes[i+1].q:-1;
   const span=Math.min(width,(upper-q)*.32,(q-lower)*.32);
   vals.push(q+span*1.47,q,q-span*1.47);
   if(lod.skinBands===2)vals.push(q+span*.55,q-span*.55);
  }
  return vals.sort((a,b)=>b-a);
 }
 const rings=[];
 for(const [u] of sections){
  const stripes=belt(u),half=levels(stripes);
  const slices=[...half.map(q=>[q,1]),...half.slice(1,-1).reverse().map(q=>[q,-1])];
  rings.push(slices.map(([up,side])=>{
   const p=surface(u,up,side);
   let strength=0;
   for(const {q,width,strength:s} of stripes)strength=Math.max(strength,s*(1-smooth(width*.55,width*1.47,Math.abs(q-up))));
   colour.copy(skin(u,up)).lerp(ink,strength*.78*smooth(.22,.66,Math.sqrt(Math.max(0,1-up*up))));
   return add(p,colour);
  }));
 }
 for(let k=1;k<rings.length;k++)for(let j=0;j<rings[k].length;j++){
  const a=rings[k-1],b=rings[k],i=(j+1)%a.length;
  quad(a[j],b[j],b[i],a[i],true);
 }
 for(const [ring,cap,flip] of [[rings[0],anchors.mouth,true],[rings.at(-1),surface(last,0,0),false]]){
  const u=anchors.mouth[2]-cap[2],vertex=add(cap,skin(u,0));
  for(let j=0;j<ring.length;j++)tri(vertex,ring[j],ring[(j+1)%ring.length],flip);
 }
 // The lower jaw is explicit geometry and shares its anatomical hinge
 // station. This landed display emits the closed pose only.
 const jaw=profile.jaw.map(v=>add(v,colour.copy(ivory).multiplyScalar(.82)));
 const crown=add([0,lerp(anchors.mouth[1],anchors.jaw[1],.55),lerp(anchors.mouth[2],anchors.jaw[2],.50)],ivory);
 const floor=add([0,anchors.jaw[1]-.017,lerp(anchors.mouth[2],anchors.jaw[2],.59)],colour.copy(ivory).multiplyScalar(.71));
 for(let j=0;j<jaw.length;j++){const k=(j+1)%jaw.length;tri(crown,jaw[j],jaw[k]);tri(floor,jaw[k],jaw[j]);}

 lane=2;
 for(const [sg,from,to,sweep,outline,paint] of fins.median){
  const distal=paint && new Color(paint[0]);
  let prev=null;
  const knots=outline.flatMap(([x],i)=>i===outline.length-1?[x]:Array.from({length:lod.median},(_,j)=>lerp(x,outline[i+1][0],j/lod.median)));
  for(const [i,f] of knots.entries()){
   const u=lerp(from,to,f),root=surface(u,sg,0);
   const ext=.0025+sampleFishSection(outline,f)[1],bend=Math.sin(f*Math.PI);
   root[1]-=.006*sg;
   const points=[root,mix(root,[.006*bend,root[1]+sg*ext,root[2]-.006*bend-sweep*ext*ext],.55),
    [.002*bend,root[1]+sg*ext,root[2]-.011*bend-sweep*ext*ext]];
   const row=points.map((v,j)=>{
    colour.copy(raw).lerp(rays,.16+.18*bend+.12*j+.07*Math.sin(2.4*i));
    if(distal && j>0)colour.lerp(distal,paint[1]*j*.5);
    return add(v,colour);
   });
   if(prev)for(let j=0;j<row.length-1;j++)quad(prev[j],row[j],row[j+1],prev[j+1],sg<0);
   prev=row;
  }
 }
 for(const [sg,count,from,to,first,final] of fins.finlets)for(let k=0;k<count;k++){
  const f=k/(count-1),u0=lerp(from,to,f),width=(to-from)/(count-1)*.73,height=lerp(first,final,f);
  let prev=null;
  for(let j=0;j<=lod.finlet;j++){
   const q=j/lod.finlet,start=surface(u0+q*width,sg,0);
   start[1]-=.003*sg;
   const a=add(start,colour.copy(ochre).multiplyScalar(.66)),y=Math.sin(Math.PI*q**.70);
   const b=j===0 || j===lod.finlet?a:add([0,start[1]+sg*y*height,start[2]-.006*y],ochre);
   if(prev){
    if(prev[0]===prev[1])tri(prev[0],a,b,sg<0);
    else if(a===b)tri(prev[0],a,prev[1],sg<0);
    else quad(prev[0],a,b,prev[1],sg<0);
   }
   prev=[a,b];
  }
 }
 const subdivide=(path,n)=>path.flatMap((v,i)=>i===path.length-1?[v]:Array.from({length:n},(_,j)=>mix(v,path[i+1],j/n)));
 const outer=subdivide(tail.rim.map((v,i)=>i===tail.notch?anchors.tail:v),lod.tail);
 let previous=null;
 for(const q of [0,.18,.49,1]){
  const row=outer.map((end,i)=>{
   const f=i/(outer.length-1),v=mix(tail.root,end,q);
   v[1]+=(1-q)*.009*(1-2*f);
   v[0]+=tail.camber*Math.sin(Math.PI*f)*Math.sin(q*Math.PI);
   return add(v,colour.copy(raw).lerp(rays,.22+.36*(1-q)+.055*Math.cos(i*1.1)));
  });
  if(previous)for(let i=0;i<row.length-1;i++)quad(previous[i],row[i],row[i+1],previous[i+1]);
  previous=row;
 }
 // Pick the seat on the rendered triangles: the smooth profile can put a
 // short fin outside the striped hull, especially at the coarse ring angles.
 function seatedFinRoot(pivot,u,side){
  let j=1;
  while(u>sections[j][0])j++;
  const front=rings[j-1],aft=rings[j],f=(u-sections[j-1][0])/(sections[j][0]-sections[j-1][0]);
  const edge=(a,b)=>[lerp(p[3*a],p[3*b],f),lerp(p[3*a+1],p[3*b+1],f)];
  const y=pivot[1];
  let flank=-Infinity;
  function cut(a,b){
   if(y<Math.min(a[1],b[1]) || y>Math.max(a[1],b[1]))return;
   flank=Math.max(flank,a[1]===b[1]?Math.max(side*a[0],side*b[0]):
    side*lerp(a[0],b[0],(y-a[1])/(b[1]-a[1])));
  }
  // The diagonal is front[i] to aft[k], matching the submitted body strip.
  let left=edge(front[0],aft[0]);
  for(let i=0;i<front.length;i++){
   const k=(i+1)%front.length,diagonal=edge(front[i],aft[k]),right=edge(front[k],aft[k]);
   cut(left,diagonal);cut(diagonal,right);left=right;
  }
  // Keep the original placement if buried; just sink the true root, not the blade.
  return [side*Math.min(side*pivot[0],flank-.001),y,pivot[2]];
 }
 for(const side of [-1,1]){
  lane=8; // Peduncle keels continue the skin, not the fin membrane.
  for(const [k,ext] of tail.keels.entries()){
   let prev=null;
   for(const [along,rise] of [[.90,.04],[.936,.35],[.974,1],[1,.62]]){
    const [x,y,z]=surface(last*along,[.33,0,-.33][k],side),h=k===1?.006:.008;
    const next=[add([x,y-h,z],raw),add([x+side*ext*rise,y,z],k===1?ink:raw),add([x,y+h,z],raw)];
    if(prev)for(let j=0;j<2;j++)quad(prev[j],next[j],next[j+1],prev[j+1],side>0);
    prev=next;
   }
  }
  lane=2;
  for(const {seat:[u,angle,inset,yInset],rim,sharedSeat} of fins.paired){
   const pivot=surface(u,Math.cos(angle),side,sharedSeat?seatSections:sections);
   pivot[0]-=side*inset;pivot[1]+=yInset;
   const root=add(seatedFinRoot(pivot,u,side),raw);
   const edge=subdivide(rim,lod.blade);
   let prev=null;
   for(const [i,end] of edge.entries()){
    const v=[pivot[0]+side*end[0],pivot[1]+end[1],pivot[2]+end[2]],inner=mix(pivot,v,.55);
    inner[0]+=.006*side*Math.sin(Math.PI*i/(edge.length-1));
    const pair=[add(inner,colour.copy(raw).lerp(rays,.33)),add(v,raw)];
    if(prev){tri(root,prev[0],pair[0],side<0);quad(prev[0],prev[1],pair[1],pair[0],side<0);}
    prev=pair;
   }
  }
 }
 lane=3;
 for(const side of [-1,1]){
  const [u,t,w,h]=profile.eye,[x,y,z]=surface(u,Math.cos(t),side);
  const pupil=add([x+.007*side,y,z],new Color('#151919'));
  let prev=null;
  for(const [radius,tint,seat] of [[.44,'#1b2226',.006],[.69,'#5f5b49',.004],[.86,'#525249',.0005],[1,'#657079',-.006]]){
   const rgb=new Color(tint),ring=[];
   for(let j=0;j<lod.eye;j++){
    const a=TAU*j/lod.eye;
    ring.push(add([x+side*(seat+.001*Math.cos(a)),y+radius*h*Math.cos(a),z+radius*w*Math.sin(a)],rgb));
   }
   for(let j=0;j<ring.length;j++){
    const k=(j+1)%ring.length;
    if(prev)quad(prev[j],ring[j],ring[k],prev[k],side<0);
    else tri(pupil,ring[j],ring[k],side<0);
   }
   prev=ring;
  }
 }
 const pos=new Float32Array(p),color=new Float32Array(c),material=new Float32Array(m),index=new Uint16Array(indices);
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new BufferAttribute(pos,3));
 geometry.setIndex(new BufferAttribute(index,1));geometry.computeVertexNormals();
 const normal=geometry.attributes.normal.array;
 geometry.dispose();
 return {p:pos,n:normal,c:color,m:material,index};
}

export function buildLandedTuna(id,near){
 const {p,n,c,m,index}=buildTunaSurface(id,near);
 return vesselMesh([p,n,c,m].map((data,loc)=>({loc,size:loc===3?1:3,data})),index);
}
