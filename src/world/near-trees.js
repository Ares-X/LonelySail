// Trees and shrubs for the woods within a few hundred metres of the eye. Each stands where a card of the
// distant wood stands (coastlines.js) and takes its height, lean and tone, so one can dissolve into the other.
import { TAU, add3, clamp, cross3, dot3, lerp, mulberry32, norm3, scale3, smooth } from '../core/math.js';
import { ihash } from '../core/noise.js';
import { makeIndex, makeMesh } from '../render/gpu.js';
import { coastMaterial } from '../shaders/vessels.js';
import { clothe, coniferNames, growConifer } from './conifers.js';
import { joints, treeData, treeNames } from './tree-skeletons.js';

// One plant in a wood's record: root, height and width in metres, the bearing it leans to, how exposed it stands, its tone, its sort, and
// its turn (0 to TURNS - 1, and TURNS more for a low plant) to change between levels.
const PLANT=10, TURNS=8, sorts={tree:0,shrub:1,mangrove:2,pine:3,spruce:4};
// How far the top of a plant of each sort leans at full exposure, against its height.
const leaning=[.22,.10,.34,.60,.20];
// Metres from the eye: twigs and single leaves give way to whole sprays, and those to the distant cards. Each plant
// changes at its own distance in the range, over the last few metres before it: a few at a time and never the whole wood.
const fine={from:26,to:44,over:5}, stand={from:190,to:260,over:12};
// Tufts and bushes under so many metres are many and soon lost to the eye. They change within this share of those distances,
// which woodland.vert knows by a turn of TURNS or more.
const low={under:1.1,reach:.3};
const share=(range,turn,d)=>smooth(-range.over,0,d-lerp(range.from,range.to,(turn+.5)/TURNS));
const instances=[{loc:5,size:4},{loc:6,size:4},{loc:7,size:4}], INSTANCE=12;
const names=[...treeNames,...coniferNames], shape=name=>names.indexOf(name);
const sheltered=['hollowOak','laurel','twinStem'].map(shape), exposed=['windOak','windLaurel'].map(shape);
const shrubs=['thicket','windThicket'].map(shape), mangroves=['mangrove','mangroveFork','mangroveLean'].map(shape);
const pines=[['tallPine','bentPine'],['windPine','brokenPine']].map(set=>set.map(shape)), spruces=[['spruce','oldSpruce'],['windSpruce']].map(set=>set.map(shape));

let grownFrom;
function skeletons() {
  if(grownFrom)return grownFrom;
  const raw=atob(treeData), bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)), values=new Int16Array(bytes.buffer);
  let at=0;
  return grownFrom=[...treeNames.map(()=>{
    const counts=[...values.subarray(at,at+=4)];
    return counts.map((count,level)=>Array.from({length:count},()=>Array.from({length:joints[level]},()=>{
      const [x,y,z,r]=values.subarray(at,at+=4);
      return {p:[x/8192,y/8192,z/8192],r:(r&65535)/65536};
    })));
  }),...coniferNames.map(growConifer)];
}

// Positions are in tree heights. `spread` is a leaf's reach from its twig in metres, so a tall tree has more leaf and not larger ones.
class Foliage {
  position=[]; normal=[]; tint=[]; surface=[]; spread=[]; index=[];
  vertex(p,n,tint,surface,spread=[0,0,0]) {
    this.position.push(...p); this.normal.push(...n); this.tint.push(...tint); this.surface.push(surface); this.spread.push(...spread);
    return this.surface.length-1;
  }
  limb(points,sides,pale) {
    let last, run=0;
    for(let i=0;i<points.length;i++){
      const {p,r}=points[i], a=points[Math.max(0,i-1)].p, b=points[Math.min(points.length-1,i+1)].p;
      const axis=norm3(add3(b,scale3(a,-1))), across=norm3(cross3(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])), up=cross3(axis,across);
      const ring=[];
      if(i)run+=Math.hypot(...add3(p,scale3(points[i-1].p,-1)));
      for(let j=0;j<sides;j++){
        const t=j*TAU/sides, n=add3(scale3(across,Math.cos(t)),scale3(up,Math.sin(t)));
        ring.push(this.vertex(add3(p,scale3(n,r)),n,[Math.abs(2*j/sides-1)*Math.PI*points[0].r,run,pale],coastMaterial.weatheredBark));
      }
      if(last)for(let j=0;j<sides;j++){
        const k=(j+1)%sides;
        this.index.push(last[j],ring[j],last[k],last[k],ring[j],ring[k]);
      }
      last=ring;
    }
  }
  // A sprig folded along its stem. `depth` is 0 in the heart of the crown and 1 at its surface.
  sprig(socket,axis,face,length,width,outward,depth,seed) {
    const side=norm3(cross3(axis,face)), up=cross3(side,axis), code=Math.round(7*depth)+Math.min(.99,seed);
    const at=(u,v)=>{
      const reach=add3(scale3(axis,length*v),add3(scale3(side,width*u),scale3(up,-.30*width*Math.abs(u)-.22*length*v*v)));
      const leaf=add3(up,scale3(side,.42*u));
      return this.vertex(socket,norm3(add3(scale3(outward,.72),scale3(leaf,.55))),[.5+.5*u,v,code],coastMaterial.leafSprig,reach);
    };
    const rows=[0,1].map(v=>[-1,0,1].map(u=>at(u,v)));
    for(let i=0;i<2;i++)this.index.push(rows[0][i],rows[0][i+1],rows[1][i+1],rows[0][i],rows[1][i+1],rows[1][i]);
  }
  build() {
    const attribute=(loc,size,data)=>({loc,size,data:new Float32Array(data)});
    return makeMesh([attribute(0,3,this.position),attribute(1,3,this.normal),attribute(2,3,this.tint),attribute(3,1,this.surface),attribute(4,3,this.spread)],
      makeIndex(new Uint16Array(this.index)),instances);
  }
}

function growTree(levels,name,near) {
  const mesh=new Foliage(), r=mulberry32(Math.imul(name.length*977+name.charCodeAt(0),7919)), shrub=/thicket/i.test(name), stilted=name.startsWith('mangrove'), windy=name.startsWith('wind');
  const tips=levels[3].map(b=>b[b.length-1].p), centre=scale3(tips.reduce(add3,[0,0,0]),1/tips.length);
  const reach=Math.max(...tips.map(p=>Math.hypot(...add3(p,scale3(centre,-1)))));
  const sides=near?[9,6,4,3]:[5,3,3];
  for(let level=0;level<sides.length;level++)for(const [i,limb] of levels[level].entries()){
    let points=near || level<2 ? limb : [limb[0],limb[limb.length-1]];
    if(!level && !shrub){
      // The bole spreads into the ground, and its foot is below it on a slope.
      const {p,r:girth}=points[0];
      // A mangrove's narrows below its stilts instead.
      points=[{p:[p[0],-.09,p[2]],r:girth*(stilted?.62:1.75)},{p:[p[0],.012,p[2]],r:girth*(stilted?.70:1.32)},...points.slice(1)];
    }
    // Salt and sun leave the outer wood grey.
    mesh.limb(points,sides[level],.80+.13*level+.24*((i*.618)%1));
  }
  for(const [i,twig] of levels[3].entries()){
    const {p:from}=twig[0], {p:to}=twig[twig.length-1], along=norm3(add3(to,scale3(from,-1))), turn=r()*TAU;
    // The windward twigs of an exposed crown are bare.
    if(windy && to[0]<-.06 && r()<.75)continue;
    if(!near && !shrub && i%4===3)continue;
    // Mangrove leaves are small and stand in rosettes about the ends of the twigs.
    const count=near?(stilted?6:shrub?4:5):stilted?4:2;
    for(let j=0;j<count;j++){
      const t=stilted?1-.72*((j+r())/count)**1.4:(j+.35+.65*r())/count, socket=add3(scale3(from,1-t),scale3(to,t));
      const across=norm3(cross3(along,Math.abs(along[1])<.9?[0,1,0]:[1,0,0])), other=cross3(along,across), a=turn+j*2.4;
      const aside=add3(scale3(across,Math.cos(a)),scale3(other,Math.sin(a)));
      const axis=norm3(add3(scale3(along,near?.62:.3),add3(scale3(aside,near?.75:.5),[0,.10,0])));
      const lit=[.75*(r()-.5),1,.75*(r()-.5)], face=norm3(add3(lit,scale3(axis,-dot3(lit,axis))));
      const from0=add3(socket,scale3(centre,-1)), out=Math.hypot(...from0), depth=clamp(.18+.95*smooth(.15,.95,out/reach)*(.72+.28*smooth(-.4,.5,from0[1]/reach)),0,1);
      const size=(near?(.42+.16*r())*(shrub?.8:1):.80+.28*r())*(stilted?.80:1);
      mesh.sprig(add3(socket,scale3(axis,near?0:-.03)),axis,face,size,size*(near?.44:.58)*(stilted?1.3:1),norm3(add3(scale3(from0,1/Math.max(out,.01)),[0,.35,0])),depth,r());
    }
  }
  return mesh.build();
}

// Built in short steps with the rest of the coast. [near, far] for each skeleton.
function* growTrees() {
  const meshes=[];
  for(const [i,levels] of skeletons().entries()){
    const pair=[];
    for(const near of [true,false]){ yield; pair.push(i<treeNames.length ? growTree(levels,names[i],near) : clothe(new Foliage(),levels,names[i],near)); }
    meshes.push(pair);
  }
  return meshes;
}

// Which skeleton stands for a plant, and how far round it is turned.
function formOf(x,z,sort,bare,wind) {
  const pick=ihash(Math.round(x*8),Math.round(z*8),611);
  const kinds=sort===sorts.pine ? pines[+(bare>.42)] : sort===sorts.spruce ? spruces[+(bare>.42)] : sort===sorts.mangrove ? mangroves : sort ? [shrubs[+(bare>.5)]] : bare>.42 ? exposed : sheltered;
  // A wind-shaped tree turns its long side to leeward; the others stand as they like.
  return {kind:kinds[Math.floor(pick*kinds.length)],face:sort!==sorts.mangrove && bare>.42 ? wind+.5*(pick*7%1-.5) : TAU*(pick*13%1)};
}
// The middle of a plant's bole so many metres above its foot, as near-tree.vert stands it, against its root.
function boleAt({x,z,h,width,wind,exposed:bare,sort},up) {
  const {kind,face}=formOf(x,z,sort,bare,wind), bole=skeletons()[kind][0][0], y=clamp(up/h,0,1);
  const i=Math.max(1,bole.findIndex(joint=>joint.p[1]>=y)), a=bole[i-1].p, b=bole[i].p, t=clamp((y-a[1])/(b[1]-a[1]),0,1);
  const px=lerp(a[0],b[0],t)*width*h, pz=lerp(a[2],b[2],t)*width*h, c=Math.cos(face), s=Math.sin(face), lean=bare*leaning[sort]*h*y*Math.sqrt(y);
  return [c*px-s*pz+lean*Math.cos(wind),up,s*px+c*pz+lean*Math.sin(wind)];
}

// Sort the plants round the eye into one list of instances per mesh. x and z are the island's place in the scene.
const lists=[];
function standNear(plants,x,z,eye,grown,seen,coarse=false) {
  const retreat=(1-grown)*stand.to;
  for(let i=0;i<plants.length;i+=PLANT){
    const px=plants[i], pz=plants[i+2], turn=plants[i+9];
    const dx=px+x-eye[0], dz=pz+z-eye[2], scale=turn<TURNS?1:low.reach;
    // Low scrub hands over to the cards much sooner. Reject it before testing the
    // frustum or choosing a skeleton, in both the eye and the sun view.
    const d2=dx*dx+dz*dz, limit=stand.to*scale;
    if(d2>=limit*limit)continue;
    const py=plants[i+1], h=plants[i+3];
    if(!seen(px+x,pz+z,h,py))continue;
    const reach=Math.sqrt(d2)/scale, phase=turn%TURNS;
    const close=coarse?0:1-share(fine,phase,reach), far=Math.min(1-close,1-share(stand,phase,reach+retreat));
    if(!close && !far)continue;
    const bare=plants[i+6], sort=plants[i+8], wind=plants[i+5], {kind,face}=formOf(px,pz,sort,bare,wind);
    for(let level=0;level<2;level++){
      const drawn=level?-far:close;
      if(!drawn)continue;
      // Draw the crowns within one tree height first, then the rest of the
      // fine trees, then the coarse ones. Hidden needles can fail depth early.
      const band=level ? 2 : d2<h*h ? 0 : 1;
      const list=lists[band*names.length+kind] ||= {kind,level,data:new Float32Array(INSTANCE*64),length:0};
      if(list.length+INSTANCE>list.data.length){ const more=new Float32Array(2*list.data.length); more.set(list.data); list.data=more; }
      list.data.set([px,py,pz,h, Math.cos(face),Math.sin(face),plants[i+4],plants[i+7],
        Math.cos(wind),Math.sin(wind),bare*leaning[sort],drawn],list.length);
      list.length+=INSTANCE;
    }
  }
}
function* standing(meshes) {
  for(const list of lists)if(list?.length){
    yield {mesh:meshes[list.kind][list.level],streamed:list,count:list.length/INSTANCE};
    list.length=0;
  }
}

// What a pipeline needs to know of the meshes before any is grown.
const nearTreeLayout=[[{loc:0,size:3},{loc:1,size:3},{loc:2,size:3},{loc:3,size:1},{loc:4,size:3}],instances];
export { TURNS, boleAt, growTrees, low, nearTreeLayout, stand, sorts, standNear, standing };
