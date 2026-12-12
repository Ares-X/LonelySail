const A=require('node:assert/strict'),vm=require('node:vm'),path=require('node:path'),fs=require('node:fs'),cp=require('node:child_process'),{createHash}=require('node:crypto');
const H='c33475df74a1b98bc827370445f5fae5461c9a5a',repo=process.argv[2],D=process.argv[3]||'.';
A.equal(cp.execFileSync('git',['-C',repo,'rev-parse',H],{encoding:'utf8'}).trim(),H);
const sources=new Map(), src=id=>{if(!sources.has(id))sources.set(id,cp.execFileSync('git',['-C',repo,'show',H+':'+id],{encoding:'utf8',maxBuffer:1024*1024}));return sources.get(id);};
const patches=((old)=>{
 const R=(s,a,b)=>{if(s.split(a).length!==2)throw Error('patch anchor '+a.slice(0,76));return s.replace(a,b);};
 const rig='src/vessels/square-riggers.js', pass='src/render/passes/vessels.js', newfile='src/vessels/cabin-door.js';
 let s=old(rig),d=old(pass);
 const newSource=`import { M4 } from '../core/math.js';

// Pilot fit in ship-local metres. It is not the private V322 axis or an installed pin.
const hinge = Object.freeze([-.53, 1.78, -6.94]);

function finishCabinDoor(leaf) {
  return Object.freeze({
    id: 'cabin.door.port.leaf',
    hinge,
    mesh: leaf.build(),
    positions: new Float32Array(leaf.p),
  });
}

// Make one snapshot per supplied hull pose. Draw and collision consumers keep
// this same value until the caller advances the hull or hinge simulation.
function poseCabinDoor(part, hull, radians) {
  let model = hull;
  if (radians !== 0) {
    const rotation = M4.trs([0,0,0],radians,0,0), shifted = M4.xdir(rotation,part.hinge);
    for (let i=0;i<3;i++) rotation[12+i]=part.hinge[i]-shifted[i];
    model=M4.mul(hull,rotation);
  }
  return Object.freeze({part,hull,radians,model});
}

function currentCabinDoor(part, state) {
  const pose=state.cabinDoorPose;
  // Never reuse world transforms from another part, preview, or hull revision.
  return pose?.part===part && pose.hull===state.model ? pose : poseCabinDoor(part,state.model,0);
}

// Model seam for a future narrow phase, not an installed player controller.
// The source positions have the same Float32 bytes as the mesh's location 0.
function cabinDoorTriangles(pose) {
  const {positions}=pose.part, triangles=[];
  for (let i=0;i<positions.length;i+=9) {
    const tri=[];
    for (let j=i;j<i+9;j+=3) tri.push(M4.xform(pose.model,positions.subarray(j,j+3)));
    triangles.push(tri);
  }
  return triangles;
}

export { cabinDoorTriangles, currentCabinDoor, finishCabinDoor, poseCabinDoor };
`;
 s=R(s,"import { measureCanvas } from './sail-plan.js';","import { measureCanvas } from './sail-plan.js';\nimport { finishCabinDoor } from './cabin-door.js';");
 s=R(s,'function addPearlGallery(B, ship, top) {','function addPearlGallery(B, ship, top, cabinLeaf) {');
 s=R(s,`    B.quad(at(0,bottom,-.085),at(length,end,-.085),at(length,top,-.085),at(0,top,-.085),oak,siding);
    const bands=bank?[[1.88,2.04,.17],[3.49,3.59,.15],[3.60,3.67,.23]]:[[3.56,3.65,.07]];
    for(const [lo,hi,d] of bands) {
      B.quad(at(0,lo,-.085),at(length,lo,-.085),at(length,lo,d*.70),at(0,lo,d*.70),pitch,siding);
      B.quad(at(0,lo,d*.70),at(length,lo,d*.70),at(length,hi-.035,d),at(0,hi-.035,d),carving,siding);
      B.quad(at(0,hi-.035,d),at(length,hi-.035,d),at(length,hi,d*.80),at(0,hi,d*.80),rubbed,siding);
      B.quad(at(0,hi,d*.80),at(length,hi,d*.80),at(length,hi,-.086),at(0,hi,-.086),oak,siding);
    }`,`    const opening=cabinLeaf && i===11;
    const left=length/2-.63, right=length/2+.63;
    if (opening) {
      // Keep both the wall and its moulding out of the same true aperture.
      const sill=fleetDeck(ship,-6.64)-.041, head=3.83;
      for (const [a,b] of [[0,left],[right,length]]) {
        B.quad(at(a,bottom,-.085),at(b,end,-.085),at(b,top,-.085),at(a,top,-.085),oak,siding);
      }
      B.quad(at(left,bottom,-.085),at(right,end,-.085),at(right,sill,-.085),at(left,sill,-.085),oak,siding);
      B.quad(at(left,head,-.085),at(right,head,-.085),at(right,top,-.085),at(left,top,-.085),oak,siding);
    } else {
      B.quad(at(0,bottom,-.085),at(length,end,-.085),at(length,top,-.085),at(0,top,-.085),oak,siding);
    }
    const bands=bank?[[1.88,2.04,.17],[3.49,3.59,.15],[3.60,3.67,.23]]:[[3.56,3.65,.07]];
    const spans=opening ? [[0,left],[right,length]] : [[0,length]];
    for (const [a,b] of spans) for(const [lo,hi,d] of bands) {
      B.quad(at(a,lo,-.085),at(b,lo,-.085),at(b,lo,d*.70),at(a,lo,d*.70),pitch,siding);
      B.quad(at(a,lo,d*.70),at(b,lo,d*.70),at(b,hi-.035,d),at(a,hi-.035,d),carving,siding);
      B.quad(at(a,hi-.035,d),at(b,hi-.035,d),at(b,hi,d*.80),at(a,hi,d*.80),rubbed,siding);
      B.quad(at(a,hi,d*.80),at(b,hi,d*.80),at(b,hi,-.086),at(a,hi,-.086),oak,siding);
    }`);
 s=R(s,`  B.quad(door(-.59,threshold,-.03),door(.59,threshold,-.03),door(.59,4.07,-.03),door(-.59,4.07,-.03),pitch,15);
  for(let i=0;i<6;i++) {
    const x=-.53+i*.177;
    B.quad(door(x,threshold+.038,.006),door(x+.163,threshold+.038,.006),
      door(x+.163,3.93,.006),door(x,3.93,.006),i%2?carving:oak,endwood);
  }`,`  if (cabinLeaf) {
    const slab=(lo,hi,y0,y1,outer,inner,col,mat)=>{
      const face=d=>[door(lo,y0,d),door(hi,y0,d),door(hi,y1,d),door(lo,y1,d)];
      const a=face(outer), b=face(inner);
      cabinLeaf.quad(...a,col,mat); cabinLeaf.quad(...b.slice().reverse(),col,mat);
      for(let i=0;i<4;i++){
        const j=(i+1)%4;
        cabinLeaf.quad(a[i],b[i],b[j],a[j],col,mat);
      }
    };
    slab(-.555,.555,threshold+.048,3.768,-.030,-.050,pitch,15);
    for(let i=0;i<6;i++) {
      const x=-.53+i*.177;
      slab(x*.95,(x+.163)*.95,threshold+.051,3.745,.006,-.033,i%2?carving:oak,endwood);
    }
  } else {
    B.quad(door(-.59,threshold,-.03),door(.59,threshold,-.03),door(.59,4.07,-.03),door(-.59,4.07,-.03),pitch,15);
    for(let i=0;i<6;i++) {
      const x=-.53+i*.177;
      B.quad(door(x,threshold+.038,.006),door(x+.163,threshold+.038,.006),
        door(x+.163,3.93,.006),door(x,3.93,.006),i%2?carving:oak,endwood);
    }
  }`);
 s=R(s,'for(const s of [-1,1]) B.cyl(door(s*.137','for(const s of [-1,1]) (cabinLeaf || B).cyl(door(s*.137');
 s=R(s,'function buildBlackPearl(ship) {','function buildBlackPearl(ship, previewCabin = false) {');
 s=R(s,'  const lantern=addPearlGallery(hull,ship,quarterLevel);',`  // This model contract has no official fleet/player caller. Stock stays fused.
  const cabinLeaf=previewCabin===true && ship.id==='black-pearl' ? new MeshBuilder() : null;
  const lantern=addPearlGallery(hull,ship,quarterLevel,cabinLeaf);`);
 s=R(s,'return {hull:hull.build(),sails,flexMasts,lantern,cargoBed:', 'return {hull:hull.build(),sails,flexMasts,lantern,\n    ...(cabinLeaf ? {cabinDoor:finishCabinDoor(cabinLeaf)} : {}), cargoBed:');
 d=R(d,"import { CabinFittings } from '../../vessels/cabin-fitout.js';","import { CabinFittings } from '../../vessels/cabin-fitout.js';\nimport { currentCabinDoor } from '../../vessels/cabin-door.js';");
 d=R(d,"  if(state.ship.id==='junk') CabinFittings.draw(P,state,render);",`  if (parts.cabinDoor) {
    const pose=currentCabinDoor(parts.cabinDoor,state);
    // Rigid joinery, not a mast. Colour, mirrored and caster draws share the same pose.
    setU(P,'uModel',pose.model);
    draw(P,parts.cabinDoor.mesh,render);
    setU(P,'uModel',model);
  }
  if(state.ship.id==='junk') CabinFittings.draw(P,state,render);`);
 return {[rig]:s,[pass]:d,[newfile]:newSource};
})(src);
const E={"makeRef":"()=>{\n const paths=['src/core/math.js','src/vessels/materials.js','src/shaders/vessels.js','src/vessels/sail-plan.js','src/vessels/mesh-geometry.js','src/vessels/geometry.js','src/vessels/hull-geometry.js','src/vessels/square-riggers.js'];\n const strip=s=>s.replace(/^import .*;\\n/gm,'').replace(/^export \\{ .* \\};?\\n?/gm,'').replace(/^export /gm,'');\n const code=paths.slice(0,-1).map(p=>strip(load(p+'-release/next').content)).join('\\n');\n const src=load(paths.at(-1)+'-release/next').content, lines=src.split('\\n');\n function assert(ok,m){if(!ok)throw Error(m)}\n const at=(s,re)=>assert(re.test(lines[s-1]),'stale source line '+s);\n at(359,/B.quad\\(at\\(0,bottom/);at(362,/B.quad\\(at\\(0,lo,-\\.085\\)/);at(365,/B.quad\\(at\\(0,hi,d\\*\\.80\\)/);at(474,/B.quad\\(door/);at(480,/bead\\(fore/);at(482,/B.cyl\\(door/);at(1362,/hub=/);\n function instrument(cut){\n   const r=[...lines];\n   const pre='\\nconst set=(tag)=>provenance.set(B,tag);set(\"gallery-other\");';\n   r[256]+=pre;r[353]='set(\"gallery-other\");'+r[353];\n   r[358]='set(i===11?\"fore-wall\":\"gallery-other\");'+(cut?\n     `if(i!==11) ${r[358]} else {\n      const L=length/2-.63, R=length/2+.63;\n      const y0=fleetDeck(ship,-6.64)-.041, y1=3.83;\n      for(const [a,b] of [[0,L],[R,length]]) B.quad(at(a,bottom,-.085),at(b,end,-.085),at(b,top,-.085),at(a,top,-.085),oak,siding);\n      B.quad(at(L,bottom,-.085),at(R,end,-.085),at(R,y0,-.085),at(L,y0,-.085),oak,siding);\n      B.quad(at(L,y1,-.085),at(R,y1,-.085),at(R,top,-.085),at(L,top,-.085),oak,siding);\n     }` :r[358])+'set(\"gallery-other\");';\n   if(cut){\n     r[360]+=`\n       const emit=(at,from,to)=>{\n        B.quad(at(from,lo,-.085),at(to,lo,-.085),at(to,lo,d*.70),at(from,lo,d*.70),pitch,siding);\n        B.quad(at(from,lo,d*.70),at(to,lo,d*.70),at(to,hi-.035,d),at(from,hi-.035,d),carving,siding);\n        B.quad(at(from,hi-.035,d),at(to,hi-.035,d),at(to,hi,d*.80),at(from,hi,d*.80),rubbed,siding);\n        B.quad(at(from,hi,d*.80),at(to,hi,d*.80),at(to,hi,-.086),at(from,hi,-.086),oak,siding);\n       };\n       set(i===11?\"fore-moulding\":\"gallery-other\");\n       i===11 ? (emit(at,0,length/2-.63),emit(at,length/2+.63,length)) : emit(at,0,length);set(\"gallery-other\");\n      `;\n     for(let i=361;i<=364;i++)r[i]='';\n   }else{\n     r[361]='set(i===11?\"fore-moulding\":\"gallery-other\");'+r[361];\n     r[364]+='set(\"gallery-other\");';\n   }\n   r[433]='set(\"quarter\");'+r[433];r[460]='set(\"steps\");'+r[460];r[471]='set(\"leaf\");'+r[471];r[473]+='mount.push(door(-.59,threshold,-.03),door(-.59,4.07,-.03),door(.59,threshold,-.03),door(.59,4.07,-.03));';r[479]='set(\"frame\");'+r[479];if(cut){\n  r[473]=`const slab=(lo,hi,y0,y1,outer,inner,col,mat)=>{const q=d=>[door(lo,y0,d),door(hi,y0,d),door(hi,y1,d),door(lo,y1,d)],a=q(outer),b=q(inner); B.quad(...a,col,mat);B.quad(...b.slice().reverse(),col,mat);for(let i=0;i<4;i++){const j=(i+1)%4;B.quad(a[i],b[i],b[j],a[j],col,mat);} };slab(-.555,.555,threshold+.048,3.768,-.030,-.050,pitch,15);mount.push(door(-.555,threshold+.048,-.03),door(-.555,3.768,-.03),door(.555,threshold+.048,-.03),door(.555,3.768,-.03));`;\n  r[475]+='const p=.95;';\n  r[476]=`slab(x*p,(x+.163)*p,threshold+.051,3.745,.006,-.033,i%2?carving:oak,endwood);`;\n  r[477]='';\n }\n r[481]='set(\"leaf\");'+r[481]+'set(\"gallery-after\");';\n   r[1241]='provenance.set(hull,\"base-hull\");'+r[1241];r[1243]='provenance.set(hull,\"misc\");'+r[1243];r[1360]='provenance.set(hull,\"rig\");'+r[1360];r[1361]='provenance.set(hull,\"helm\");'+r[1361];\n   return strip(r.join('\\n'));\n }\n const trace=`\n  const original=MeshBuilder.prototype.tri;\n  MeshBuilder.prototype.tri=function(...args){const label=provenance.get(this);if(label){const tags=traces.get(this)||[];tags.push(label);traces.set(this,tags);}return original.apply(this,args)};\n  const nativeBuild=MeshBuilder.prototype.build;\n  MeshBuilder.prototype.build=function(){const result=nativeBuild.call(this);result.spans=this.stays;result.tags=traces.get(this);return result;};\n  const ship={id:'black-pearl',length:26,beam:6.5,depth:2.7,loadDraft:.21,sternTaper:.40,waistRise:.51,hullOffset:0,rigHeight:24.15};const sample=buildBlackPearl(ship);\n  return {geometry:sample.hull,mount,deck:z=>fleetDeck(ship,z),stations:sample.deckStations};\n  `;\n function run(cut){\n   const obj=new Function('vesselMesh','provenance','traces','mount',code+'\\n'+instrument(cut)+'\\n'+trace)(attrs=>({attrs}),new WeakMap(),new WeakMap(),[]);\n   const {attrs,tags}=obj.geometry;const rows=tags.map((tag,i)=>({tag, p:[0,1,2].map(k=>Array.from(attrs[0].data.slice(i*9+k*3,i*9+k*3+3))), meta:attrs.slice(1,4).flatMap(({data,size})=>Array.from(data.slice(i*3*size,(i+1)*3*size)))}));\n   return {...obj,rows};\n }\n return {run};\n}","math3":"()=>{\nconst plus=(a,b)=>a.map((v,i)=>v+b[i]), minus=(a,b)=>a.map((v,i)=>v-b[i]), mul=(a,s)=>a.map(v=>v*s), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2], cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], sq=a=>dot(a,a), norm=a=>Math.sqrt(sq(a)), unit=a=>mul(a,1/norm(a)), clamp=x=>Math.max(0,Math.min(1,x)), interp=(a,b,t)=>plus(a,mul(minus(b,a),t));\nconst bb=(t)=>[0,1,2].map(j=>[Math.min(...t.map(v=>v[j])),Math.max(...t.map(v=>v[j]))]);\nconst overlap=(a,b,r=0)=>a[0][0]-r<=b[0][1]&&a[0][1]+r>=b[0][0]&&a[1][0]-r<=b[1][1]&&a[1][1]+r>=b[1][0]&&a[2][0]-r<=b[2][1]&&a[2][1]+r>=b[2][0];\nconst edges=t=>t.map((v,i)=>minus(t[(i+1)%3],v));\nfunction separated(t,u,axis,tol=1e-7){const n=norm(axis);if(n<1e-12)return false;\n const a=t.map(x=>dot(x,axis)), b=u.map(x=>dot(x,axis));return Math.max(...a)<Math.min(...b)-n*tol || Math.max(...b)<Math.min(...a)-n*tol;}\nfunction intersect(t,u){\n const te=edges(t),ue=edges(u),n=cross(te[0],te[1]),m=cross(ue[0],ue[1]);\n return ![n,m,...te.flatMap(e=>ue.map(f=>cross(e,f))),...te.map(e=>cross(n,e)),...ue.map(f=>cross(m,f))].some(ax=>separated(t,u,ax));\n}\nfunction bary(t,p,u,v){\n const a=t[0], B=t[1], C=t[2], bx=B[u]-a[u],cx=C[u]-a[u], by=B[v]-a[v],cy=C[v]-a[v],px=p[0]-a[u],py=p[1]-a[v];\n const det=bx*cy-by*cx;if(Math.abs(det)<1e-10)return null;\n const f=(px*cy-py*cx)/det,g=(bx*py-by*px)/det;\n if(f< -1e-8||g< -1e-8||f+g>1+1e-8)return null;return [1-f-g,f,g];\n}\nfunction yAt(t,x,z){\n const b=bary(t,[x,z],0,2);return b ? t.reduce((sum,v,i)=>sum+v[1]*b[i],0):null;\n}\nfunction pointSegment(p,a,b) { const d=minus(b,a), s=sq(d);return s===0?sq(minus(p,a)):sq(minus(p,interp(a,b,clamp(dot(minus(p,a),d)/s))));}\nfunction pointTri(p,t){\n const n=cross(minus(t[1],t[0]),minus(t[2],t[0])), s=sq(n);\n if(s>1e-18){\n  const off=dot(minus(p,t[0]),n), q=minus(p,mul(n,off/s));\n  const hi=[0,1,2].sort((a,b)=>Math.abs(n[b])-Math.abs(n[a]))[0], [u,v]=[0,1,2].filter(i=>i!==hi);\n  if(bary(t,[q[u],q[v]],u,v))return off*off/s;\n }\n return Math.min(...t.map((a,i)=>pointSegment(p,a,t[(i+1)%3])));\n}\nfunction segSeg(p,q,a,b){\n const u=minus(q,p), v=minus(b,a), w=minus(p,a), uu=sq(u),vv=sq(v),uv=dot(u,v), d=dot(u,w),e=dot(v,w);\n const den=uu*vv-uv*uv;\n if(den>1e-18){\n  const s=(uv*e-vv*d)/den,t=(uu*e-uv*d)/den;\n  if(s>=0&&s<=1&&t>=0&&t<=1)return sq(minus(interp(p,q,s),interp(a,b,t)));\n }\n return Math.min(pointSegment(p,a,b),pointSegment(q,a,b),pointSegment(a,p,q),pointSegment(b,p,q));\n}\nfunction segmentTri(a,b,t){\n const n=cross(minus(t[1],t[0]),minus(t[2],t[0])), k=dot(minus(b,a),n);\n if(Math.abs(k)>1e-12){\n  const f=dot(minus(t[0],a),n)/k;\n  if(f>=0 && f<=1) {\n   const p=interp(a,b,f),hi=[0,1,2].sort((a,b)=>Math.abs(n[b])-Math.abs(n[a]))[0],[u,v]=[0,1,2].filter(i=>i!==hi);\n   if(bary(t,[p[u],p[v]],u,v))return 0;\n  }\n }\n return Math.min(pointTri(a,t),pointTri(b,t),...t.map((u,i)=>segSeg(a,b,u,t[(i+1)%3])));\n}\nconst spin=(pivot,end,angle)=>{\n const a=unit(minus(end,pivot)), r=angle*Math.PI/180,c=Math.cos(r),s=Math.sin(r);\n return p=>{const v=minus(p,pivot);return plus(pivot,plus(mul(v,c),plus(mul(cross(a,v),s),mul(a,dot(a,v)*(1-c)))));}\n};\nreturn {bb,overlap,intersect,yAt,segmentTri,spin,norm,minus,cross,plus,dot};\n}","doorChecks":"({stock,cut})=>{\nconst {bb,overlap,intersect,yAt,segmentTri,spin,norm,minus,cross}=eval(load('math3'))();\nconst bounds=[[-2.0,2.0],[1.4,4.3],[-8.25,-5.1]];\nconst take=out=>out.rows.map((o,i)=>({...o,box:bb(o.p),i})).filter(o=>overlap(o.box,bounds));\nconst c=take(cut),s=take(stock),leaf=c.filter(x=>x.tag==='leaf');\nconst yFloorHit=(r)=>r.tag==='base-hull'&&r.meta[1]>.9&&r.box[1][0]>=1.4&&r.box[1][1]<=2.2;\nconst march=(pts,t,angle,side,pivotOverride)=> {\n const st=t.filter(r=>yFloorHit(r)), x=(i,z)=>pts(i,z), boxMargin=.50;\n const mh=side==='left' ? [2,3] : [0,1], move=pivotOverride?spin(...pivotOverride,angle):spin(cut.mount[mh[0]],cut.mount[mh[1]],angle);\n const d=t.map(r=>r.tag==='leaf'&&angle ? {...r,p:r.p.map(move),box:bb(r.p.map(move))}:r);\n let min=Infinity,maxStep=0,lastY=null,firstFail=null,missing=0,obs={};\n for(let i=0;i<=260;i++){\n  const z=-6.15-i*.005, nowX=x(i,z),floor=st.map(({p})=>yAt(p,nowX,z)).filter(v=>v!=null);if(!floor.length){missing++;continue;}\n  const y=Math.max(...floor), a=[nowX,y+.30,z],b=[nowX,y+1.50,z],range=bb([a,b]);\n  if(lastY!==null)maxStep=Math.max(maxStep,Math.abs(lastY-y));lastY=y;\n  for(const r of d) {\n   if(yFloorHit(r)||!overlap(range,r.box,boxMargin))continue;\n   const clear=Math.sqrt(segmentTri(a,b,r.p))-.30;\n   if(clear<min)min=clear;\n   if(clear<.02){\n    if(!firstFail) firstFail={i,x:nowX,y,z,clear,tag:r.tag,index:r.i};\n    obs[r.tag]=Math.min(obs[r.tag]??Infinity,clear);\n   }\n  }\n }\n return {min,missing,maxStep,firstFail,obs};\n};\nconst sweep=(side,out,pivotOverride)=>{\n const mh=side==='left' ? [2,3] : [0,1], direction=(side==='left'?-1:1)*(out?1:-1);\n const st=c.filter(r=>r.tag!=='leaf');\n let nframes=0;\n const first={},last={},examples={}, totals={};\n for(let i=0;i<=360;i++){\n  const a=i*.25*direction, move=pivotOverride?spin(...pivotOverride,a):spin(cut.mount[mh[0]],cut.mount[mh[1]],a);\n  const tags=new Set();\n  for(const f of leaf){\n   const t=f.p.map(move),box=bb(t);\n   for(const o of st){\n    if(!overlap(box,o.box,1e-6)||!intersect(t,o.p))continue;\n    tags.add(o.tag);if(!(o.tag in first))first[o.tag]=a;last[o.tag]=a;\n    if(!examples[o.tag]&&i>0)examples[o.tag]={deg:a,leaf:f.i,static:o.i,box,stat:o.box};\n   }\n  }\n  if(tags.size)nframes++;\n  for(let tag of tags)totals[tag]=(totals[tag]||0)+1;\n }\n return {side,out,nframes,first,last,examples,totals};\n};\nreturn {c,s,leaf,march,sweep};\n}"};
A.deepEqual(Object.keys(patches).sort(),['src/render/passes/vessels.js','src/vessels/cabin-door.js','src/vessels/square-riggers.js']);
for(const [id,v] of Object.entries(patches)){
 const f=path.join(D,'proposed',id);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,v);
}
const Hh=v=>createHash('sha256').update(v).digest('hex');
const by=r=>Buffer.from(r.buffer,r.byteOffset,r.byteLength);
const jsonSha=x=>Hh(JSON.stringify(x));
const attrsSig=m=>m.attrs.map(a=>[a.loc,a.size,a.data?Hh(by(a.data)):a.constant]);
function sMesh(m){return {attrs:attrsSig(m),count:m.count,solidCount:m.solidCount,bounds:m.bounds,stays:m.stays&&[m.stays.count,Hh(by(m.stays.data))]};}
function sShip(parts){return JSON.stringify({
   hull:sMesh(parts.hull),sails:parts.sails.map(({mesh,...p})=>[p,sMesh(mesh)]),
   helmParts:parts.helmParts.map(({mesh,sleeve,...p})=>[p,sMesh(mesh),!!sleeve]),
   admin:Object.entries(parts).filter(([k])=>!['hull','sails','helmParts'].includes(k))
 });}
const load=k=>k==='math3'?E.math3 : {content:src(k.replace(/-release\/next$/,''))};
const oracleBuilder=eval(E.makeRef)(),refStock=oracleBuilder.run(false), refCut=oracleBuilder.run(true);
A.equal(refStock.rows.filter(x=>!/(^fore-|^leaf$)/.test(x.tag)).length,74388);
A.equal(refCut.rows.filter(x=>x.tag==='leaf').length,140);
const F=(a,k)=>a.attrs.find(x=>x.loc===k).data;
function oracleArrays(rows){return [row=>row.p.flat(),row=>row.meta.slice(0,9),row=>row.meta.slice(9,18),row=>row.meta.slice(18,21)]
  .map(fn=>Float32Array.from(rows.flatMap(fn)));}
function lockArrayData(mesh, rows){
 for (const [k,x]of oracleArrays(rows).entries())A.equal(Hh(by(F(mesh,k))),Hh(by(x)),[k,rows.length]);
}
const S={opaque:{name:'opaque'},caster:{name:'caster'}};
function runner(override={}){
 const capture={paths:[],draws:[],unifs:[],current:new Map(),previewPass:''};
 const c=vm.createContext({console,location:{search:''},URLSearchParams,matchMedia:()=>({matches:false}),Float32Array,Float64Array,Int32Array,Set,Map,Array,Math});
 const records=new Map(), values={
 'src/render/gpu.js':{
   State:S,makeMesh:(attrs,index,instances)=>({attrs,index,instances,buffers:attrs.map(a=>({data:a.data}))}),
   vertexLayout:x=>x,updateBuffer(){},beginPass(){},endPass(){},bindTexture(){},
   setU:(P,key,v)=>{capture.current.set(key,v);capture.unifs.push([key,v]);},
   draw:(P,m,role,start,count)=>{capture.draws.push({attrs:attrsSig(m),role:role.name,start,count,world:capture.current.get('uModel'),rig:capture.current.get('uRigFlexTransform'),m});}
 },
 'src/voyage/activity.js':{Activity:{survival:'aboard'}},
 'src/world/waves.js':{Waves:{height:()=>0}},
 'src/world/sky.js':{Sky:{sunDir:[.5,.8,.3],moonDir:[0,-.4,0]}},
 'src/vessels/cabin-fitout.js':{CabinFittings:{draw(){}}},
 'src/vessels/shipyard.js':{Shipyard:{fit:()=>({dye:'original'}),dyes:{original:{cloth:[.2,.3,.4],jib:[.2,.3,.4]}}},
   drawRunningRig(){},gaffHeadShift(){return 0},sailArea:()=>.73},
 'src/vessels/deck-wash.js':{DeckWash:{visible:false}},
 'src/vessels/hull-dynamics.js':{waterplanes:new WeakMap()},
 'src/render/programs.js':{PR:{shadow:{u:{}}}},
 'src/render/scene-resources.js':{vessel:null},
 'src/render/static-targets.js':{reflectionTex:{},shadowFBO:{},shadowSize:1024,shadowTex:{},worksFBO:{}},
 'src/render/targets.js':{RT:{profile:{}}},
 'src/world/trail-and-storm.js':{Storm:{light:0}},
 'src/voyage/camera.js':{Cam:{atCrewEye:false}},
 'src/voyage/state.js':{S:{t:1}},
 'src/render/harbour-pass.js':{drawHarbourShadow(){},harbourCargoCasters(){}},
 'src/voyage/aboard.js':{Ledger:{state:null},Freight:{},VoyageSurvival:{}}
 };
 function m(id){
    if(records.has(id))return records.get(id);
    const v=values[id];const mod=v?new vm.SyntheticModule(Object.keys(v),function(){for(const key of Object.keys(v))this.setExport(key,v[key]);},{identifier:id,context:c}):
      new vm.SourceTextModule(override[id]||src(id),{identifier:id,context:c});
    records.set(id,mod);return mod;
 }
 async function root(id){
   const mod=m(id);
   if(mod.status==='unlinked') await mod.link((p,r)=>m(path.posix.normalize(path.posix.join(path.posix.dirname(r.identifier),p))));
   if(mod.status!=='evaluated')await mod.evaluate();
   return mod.namespace;
 }
 function reset(){capture.current=new Map();capture.draws=[];capture.unifs=[];}
 return {root,records,values,capture,reset};
}
const fmesh=src('src/render/scene-resources.js').split('const fleetMeshes = new Map();')[1].split('function selectVesselMesh')[0];
const getDefault=new Function('const fleetMeshes = new Map();'+fmesh+';return vesselMeshes;');
const synth=(ship,M4)=>({ship,model:M4.ident(), apparent:[1,2],yard:.2,boom:.3,jib:.4,billow:.5,luff:.6,rudder:.19,jibBillow:.2,jibLuff:.3,hullWash:new Float32Array(20),});
const clip=R=>R.capture.draws.map(({m,...trace})=>trace);
async function validate(){
 const A0=runner(), B=runner(patches);
 const ai=await A0.root('src/vessels/junk-and-catamaran.js'),bi=await B.root('src/vessels/junk-and-catamaran.js');
 const aD=await A0.root('src/render/passes/vessels.js'),bD=await B.root('src/render/passes/vessels.js'), M4=(await B.root('src/core/math.js')).M4;
 const door=await B.root('src/vessels/cabin-door.js');
 const drawPrograms={main:{u:{}},mirror:{u:{}},dock:{u:{}},caster:{u:{}},dockCaster:{u:{}}};
 const configurations=[['main',true,S.opaque],['mirror',false,S.opaque],['dock',false,S.opaque],['caster',false,S.caster],['dockCaster',false,S.caster]];
 const stockHashes=[],traceCount={};
 const aDefault=getDefault(),bDefault=getDefault();
 for (const [i,ship0] of ai.FLEET.entries()) {
    const ship=bi.FLEET[i];
    A.equal(ship0.id,ship.id);
    A0.values['src/vessels/hull-dynamics.js'].waterplanes.set(ship0,[{z:1}]);
    B.values['src/vessels/hull-dynamics.js'].waterplanes.set(ship,[{z:1}]);
    const prev=aDefault(ship0), now=bDefault(ship);
    A.equal(sShip(now),sShip(prev),ship.id);
    A.equal(bDefault(ship),now);
    A(!Object.hasOwn(now,'cabinDoor')); 
    stockHashes.push([ship.id,Hh(sShip(now))]);
    if(ship.id!=='black-pearl')A(!Object.hasOwn(ship.build(ship,true),'cabinDoor'));
    const aState=synth(ship0,M4),bState=synth(ship,M4);
    Object.defineProperty(bState,'cabinDoorPose',{get(){throw Error('official draw consulted opt-in door');}});
    for (const [role,filtered,k] of configurations) {
      A0.reset();B.reset();
      aD.drawVessel(drawPrograms[role],prev,aState,filtered,k);bD.drawVessel(drawPrograms[role],now,bState,filtered,k);
      A.equal(JSON.stringify(clip(A0)),JSON.stringify(clip(B)),[ship.id,role,'draw']);
      A.equal(JSON.stringify(A0.capture.unifs),JSON.stringify(B.capture.unifs),[ship.id,role,'uniforms']);
      traceCount[ship.id+':'+role]=B.capture.draws.length;
    }
 }
 const ship=bi.FLEET.find(x=>x.id==='black-pearl'), part=ship.build(ship,true), other=ship.build(ship,true), leaf=part.cabinDoor;
 A.equal(leaf.id,'cabin.door.port.leaf');A.notEqual(leaf,other.cabinDoor);A.equal(leaf.positions.length/9,140);
 const immutableBefore=Hh(by(leaf.positions));
 lockArrayData(part.hull,refCut.rows.filter(x=>x.tag!=='leaf'));
 lockArrayData(leaf.mesh,refCut.rows.filter(x=>x.tag==='leaf'));
 A.equal(Hh(by(leaf.positions)),Hh(by(F(leaf.mesh,0))));
 A.equal(part.hull.stays.count,448);
 A.equal(Hh(by(part.hull.stays.data)),Hh(by(bDefault(ship).hull.stays.data)));
 const stockRest=oracleArrays(refStock.rows.filter(x=>!/(^fore-|^leaf$)/.test(x.tag)));
 const candidateRest=oracleArrays(refCut.rows.filter(x=>!/(^fore-|^leaf$)/.test(x.tag)));
 A.deepEqual(stockRest.map(x=>Hh(by(x))),candidateRest.map(x=>Hh(by(x))));
 A.equal(part.hull.count/3+leaf.mesh.count/3,74552);
 A.equal(part.hull.count/3,74412);
 const pp=leaf.hinge, yaw=85*Math.PI/180, poseCases=[];
 let maxHingeResidual=0,maxRigidVsPriorLift=0;
 for (const boatModel of [M4.ident(),M4.trs([31.4,1.33,-29.8],1.02,-.22,.28),M4.trs([-146,3.55,277],-1.23,.31,-.41)]) {
   const state=synth(ship,M4);state.model=boatModel;
   const mastField=new Float32Array(12);
   [...part.flexMasts].sort((a,b)=>a.z-b.z).forEach((m,i)=>mastField.set([m.z,m.base,1/(m.top-m.base),0],i*4));
   state.airRig={strain:{plan:part.flexMasts,masts:[{},{},{}],field:mastField,bend:new Float32Array([.22,-.18,0,0,.26,.10,0,0,-.15,.09,0,0])}};
   for(const radians of [0,yaw,0]){
     const snap=door.poseCabinDoor(leaf,boatModel,radians); state.cabinDoorPose=snap;
     A.equal(door.currentCabinDoor(leaf,state),snap);
     if(radians===0)A.equal(snap.model,boatModel);
     maxHingeResidual=Math.max(maxHingeResidual,Math.hypot(...M4.xform(snap.model,pp).map((x,i)=>x-M4.xform(boatModel,pp)[i])));
     const tr=door.cabinDoorTriangles(snap);
     A.equal(tr.length,140);
     for(const [role,f,k]of configurations){
       B.reset(); bD.drawVessel(drawPrograms[role],part,state,f,k);
       const ds=B.capture.draws.filter(x=>x.m===leaf.mesh);
       A.equal(ds.length,1); A.equal(ds[0].world,snap.model); A.equal(ds[0].role,k.name);
       A.deepEqual(Array.from(ds[0].rig),[1,0,0,0]);
       A.equal(B.capture.current.get('uModel'),boatModel);
       for(let i=0;i<tr.length;i++)for(let j=0;j<3;j++) A.deepEqual(Array.from(tr[i][j]),Array.from(M4.xform(ds[0].world,F(leaf.mesh,0).subarray(i*9+j*3,i*9+(j+1)*3))));
     }
     poseCases.push({radians,triangleWorldHash:jsonSha(tr)});
   }
   state.cabinDoorPose=door.poseCabinDoor(other.cabinDoor,boatModel,yaw);
   A.equal(door.currentCabinDoor(leaf,state).model,boatModel);
   state.cabinDoorPose=door.poseCabinDoor(leaf,M4.ident(),yaw);
   A.equal(door.currentCabinDoor(leaf,state).model,boatModel);
 }
 const actualBoat=(await B.root('src/vessels/boat-state.js')).Boat;
 Object.assign(actualBoat,synth(ship,M4),{x:1,y:.1,z:2});
 actualBoat.cabinDoorPose=door.poseCabinDoor(leaf,actualBoat.model,yaw);
 B.records.get('src/render/scene-resources.js').setExport('vessel',part);
 B.reset();bD.drawVesselShadow();
 const realShadow=B.capture.draws.filter(x=>x.m===leaf.mesh);
 A.equal(realShadow.length,1);A.equal(realShadow[0].world,actualBoat.cabinDoorPose.model);A.equal(realShadow[0].role,'caster');
 A(maxHingeResidual<.00003,maxHingeResidual);
 const localClosed=door.poseCabinDoor(leaf,M4.ident(),0),localOpen=door.poseCabinDoor(leaf,M4.ident(),yaw);
 const oldLeaf=refCut.rows.filter(x=>x.tag==='leaf'),fixedRows=refCut.rows.filter(x=>x.tag!=='leaf');
 function crossing(snap){const tr=door.cabinDoorTriangles(snap);
   const now={...refCut,rows:[...fixedRows,...oldLeaf.map((o,i)=>({...o,p:tr[i].map(v=>Array.from(v))}))]};
   const h=eval(E.doorChecks)({stock:refStock,cut:now});return h.march(()=>.10,h.c,0,'left');
 }
 const closed=crossing(localClosed), open=crossing(localOpen);
 A(closed.min<0&&open.min>=.02);A.equal(open.missing,0);A(Math.abs(open.min-.03247622)<.00001);
 const {bb,overlap,intersect}=eval(E.math3)();
 const box=[[-2,2],[1.4,4.3],[-8.25,-5.1]];
 const fixed=fixedRows.map(r=>({...r,bb:bb(r.p)})).filter(r=>overlap(box,r.bb));
 const sweep=[];
 const still=M4.ident();
 for(let i=0;i<=360;i++){
   const snap=door.poseCabinDoor(leaf,still,(i*.25)*Math.PI/180);
   const moving=door.cabinDoorTriangles(snap);
   let hits=0;
   for(const t of moving){
     const b=bb(t);
     for(const q of fixed)if(overlap(b,q.bb,1e-6)&&intersect(t,q.p))hits++;
   }
   if(hits)sweep.push([i*.25,hits]);
 }
 A.deepEqual(sweep,[]);
 A.equal(Hh(by(leaf.positions)),immutableBefore);
 const C=await B.root('src/vessels/rig-strain.js');
 const bendingPart=part.flexMasts.slice().sort((a,b)=>a.z-b.z).map((x,i)=>({...x,invSpan:1/(x.top-x.base),bendX:[.22,.26,-.15][i],bendZ:[-.18,.10,.09][i]}));
 for(const p of oldLeaf.flatMap(row=>row.p))maxRigidVsPriorLift=Math.max(maxRigidVsPriorLift,Math.hypot(...C.RigStrain.offset({masts:bendingPart},p[1],p[2])));
 const result={base:H,officialFleetSha:stockHashes,exactUntouchedTriangles:74388,userSaveAndControlsFilesPatched:0,stockDrawUniformComparisons:Object.keys(traceCount).length,activePassDispatches:poseCases.length*configurations.length,actualDrawVesselShadowEntryTested:true,activeSharedSnapshotSweep:{angles:361,stepDegrees:.25,contactHits:sweep,fixedNearTriangles:fixed.length},
  matchedFixture:{static:part.hull.count/3,leaf:leaf.mesh.count/3,all:74552,standingRigSegments:part.hull.stays.count,soleUploadedLeafPositionsSha:immutableBefore},
  stateNegativeControls:['other instance rejects foreign pose','different hull-model object rejects old pose','stock draw did not even read the test property'],
  renderBoundary:'same native CPU drawVessel source; no raster, device, original stock startup, user account or player controller. Stage passes were tested through shared draw entry as its real source call shapes.',
  maxHingeResidualM:maxHingeResidual,maxOldFusedMastBendMInForcedControl:maxRigidVsPriorLift,closeOpenClose:poseCases,closedPath:closed,openPath:open
 };
 fs.writeFileSync(path.join(D,'receipt.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
}
validate().catch(e=>{console.error(e);process.exitCode=1;});

