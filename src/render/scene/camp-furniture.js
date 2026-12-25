import sceneLabels from '../../core/scene-identifiers.js';
// Campsite metres: x runs along the beach, +z goes inland. Every foot and
// stake uses the same island survey as the walkable ground.
import {BufferGeometry,Color,CylinderGeometry,Float32BufferAttribute,IcosahedronGeometry,
  Matrix4,Mesh,MeshStandardMaterial,Quaternion,Vector3,DoubleSide} from 'three';
import {mulberry32,smooth,TAU} from '../../core/math.js';
import {mergeGeometries,mergeVertices,toCreasedNormals} from 'three/addons/utils/BufferGeometryUtils.js';
import {keepsakeShape} from '../../vessels/keepsakes.js';
import {campBed,campBenchSeat,campBillets,campCanopyPosts,campCanvasHeight,campCreel,campRoof,campStack} from '../../world/camp-canopy-layout.js';

// The surfaces of camp-wear.wgsl: where each begins in the vertex UV.
const FLY=-30, WICKER=-38, WOOL=-34, TIMBER=100, ROUND=500;
// Histories of old timber: what is left of the paint, how far it is rubbed bare, how new it is.
const DRIFT=[0,.12,.06], SPAR=[.24,.18,.34], PLANK=[.42,.55,.22];
const worn=()=>new MeshStandardMaterial({vertexColors:true,roughness:.91,side:DoubleSide});

function shape(positions,colours,uvs,normals) {
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(positions,3));
  g.setAttribute('uv',new Float32BufferAttribute(uvs,2));
  g.setAttribute('color',new Float32BufferAttribute(colours,3));
  if(normals)g.setAttribute('normal',new Float32BufferAttribute(normals,3));else g.computeVertexNormals();
  return g;
}

// A sheet laid over columns by rows: at(i,j) gives each point, its UV and its colour.
function sheet(columns,rows,at) {
  const positions=[],colours=[],uvs=[],indices=[];
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++) {
    const {p,uv,colour}=at(i/columns,j/rows);
    positions.push(...p);uvs.push(...uv);colours.push(...colour);
    if(i===columns || j===rows)continue;
    const a=j*(columns+1)+i, b=a+1, c=a+columns+1;
    indices.push(a,c,b,c,c+1,b);
  }
  const g=shape(positions,colours,uvs);
  g.setIndex(indices);g.computeVertexNormals();
  const flat=g.toNonIndexed();g.dispose();return flat;
}

// A pole, a branch or a rope: a bent run of points with a radius at each, closed by its end grain.
function limb(points,radii,{sides=9,seed=1,history=DRIFT,surface='round',tint}={}) {
  const positions=[],colours=[],uvs=[],normals=[],rings=[];
  let along=0;
  const across=new Vector3(), up=new Vector3();
  for(let k=0;k<points.length;k++) {
    const run=points[Math.min(k+1,points.length-1)].clone().sub(points[Math.max(k-1,0)]).normalize();
    if(k)along+=points[k].distanceTo(points[k-1]);
    if(!k)across.set(run.z,0,-run.x);
    if(across.lengthSq()<1e-6)across.set(1,0,0);
    across.addScaledVector(run,-across.dot(run)).normalize();up.crossVectors(run,across);
    rings.push(Array.from({length:sides+1},(_,i)=>{
      const a=i*TAU/sides, wrap=i%sides, n=across.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
      const r=radii[k]*(surface==='rope' ? 1 : 1+.10*Math.sin(3*wrap*TAU/sides+seed+1.7*along)+.05*Math.sin(wrap*7.3+seed*3+along*9));
      const uv=surface==='round' ? [ROUND+4*(seed%90)+3.9999*i/sides,along+seed*.37] : surface==='bark' ? [2+.9*i/sides,along*1.7] : [.2+along,i*.004];
      return {p:points[k].clone().addScaledVector(n,r),n,uv};
    }));
  }
  const colour=surface==='round' ? history : new Color(tint).toArray();
  const put=(q,normal,uv,c)=>{positions.push(...q);normals.push(...normal);uvs.push(...uv);colours.push(...c);};
  for(let k=1;k<rings.length;k++)for(let i=0;i<sides;i++)
    for(const [m,j] of [[k-1,i],[k-1,i+1],[k,i+1],[k-1,i],[k,i+1],[k,i]]){const {p,n,uv}=rings[m][j];put(p,n,uv,colour);}
  if(surface!=='rope')for(const [k,sign] of [[0,-1],[rings.length-1,1]]) {
    const centre=points[k], ring=rings[k], normal=points[Math.min(k+1,points.length-1)].clone().sub(points[Math.max(k-1,0)]).normalize().multiplyScalar(sign);
    const cut=surface==='round' ? [.23,.195,.145] : [.23,.17,.11];
    for(let i=0;i<sides;i++)for(const q of [null,ring[i],ring[i+1]]) {
      const a=q && Math.atan2(q.p.clone().sub(centre).dot(up),q.p.clone().sub(centre).dot(across));
      put(q ? q.p : centre,normal,q ? [6+.38*Math.cos(a),.38*Math.sin(a)] : [6,0],q ? cut.map(c=>c*.62) : cut);
    }
  }
  return shape(positions,colours,uvs,normals);
}

// A sawn board that has cupped, sagged and lost its corners.
function board(a,b,width,thick,seed,history) {
  const run=b.clone().sub(a), length=run.length(), along=run.normalize(), side=new Vector3(along.z,0,-along.x).normalize(), up=side.clone().cross(along);
  if(up.y<0){up.negate();side.negate();}
  const w=width*.5, t=thick, c=.011;
  // Round the section from the lower left. The last number is the way across the scanned board.
  const section=[[-w+c,-t,.9],[-w,-t+c,.96],[-w,-c,.03],[-w+c,0,.05],[-w*.35,.002,.32],[w*.35,.002,.68],[w-c,0,.95],[w,-c,.97],[w,-t+c,.04],[w-c,-t,.1]];
  const levels=9, rows=[];
  for(let k=0;k<=levels;k++) {
    const u=k/levels, sag=-.013*Math.sin(Math.PI*u), warp=.006*Math.sin(5*u+seed);
    rows.push(section.map(([x,y,f],i)=>{
      const bite=(k===0 || k===levels) ? (k ? -1 : 1)*(.012+.018*Math.abs(Math.sin(seed*3+i*1.9))) : 0;
      const edge=Math.abs(x)>w-.02 ? .005*Math.sin(u*17+seed*2+Math.sign(x)) : 0;
      return {p:a.clone().addScaledVector(along,length*u+bite).addScaledVector(side,x+edge).addScaledVector(up,y+sag+warp*x/w),uv:[TIMBER+seed+f,length*u+seed*.61]};
    }));
  }
  const positions=[],colours=[],uvs=[];
  const put=({p,uv})=>{positions.push(p.x,p.y,p.z);uvs.push(...uv);colours.push(...history);};
  const n=section.length;
  for(let k=0;k<levels;k++)for(let i=0;i<n;i++) {
    const j=(i+1)%n, q=[rows[k][i],rows[k+1][i],rows[k+1][j],rows[k][j]];
    // One face belongs to one board of the scan, whichever way the edge numbers run.
    const flip=Math.abs(q[0].uv[0]-q[2].uv[0])>.5, f=v=>flip ? {p:v.p,uv:[TIMBER+seed+.05,v.uv[1]]} : v;
    for(const v of [q[0],q[1],q[2],q[0],q[2],q[3]])put(f(v));
  }
  for(const k of [0,levels])for(let i=1;i<n-1;i++)for(const v of [rows[k][0],rows[k][i],rows[k][i+1]]) {
    positions.push(v.p.x,v.p.y,v.p.z);
    const d=v.p.clone().sub(k ? b : a);uvs.push(6+d.dot(side)*1.1+.05,d.dot(up)*2.1+.09);colours.push(.23,.195,.145);
  }
  return shape(positions,colours,uvs);
}

const merged=parts=>{const g=mergeGeometries(parts);for(const part of parts)part.dispose();return g;};
const count=g=>g.attributes.position.count;
// Like parts laid one after another, of which only the first so many show.
function tally(parts,material) {
  const ends=[0];
  for(const part of parts)ends.push(ends.at(-1)+count(part));
  const mesh=new Mesh(merged(parts),material);
  mesh.show=n=>{mesh.visible=n>0;mesh.geometry.setDrawRange(0,ends[Math.min(n,parts.length)]);};
  mesh.show(0);
  return mesh;
}

// A bent stick between two points, thinner at the far end.
function stick(a,b,r0,r1,seed,options) {
  const run=Array.from({length:7},(_,i)=>i/6), bow=.045*a.distanceTo(b);
  return limb(run.map(t=>{
    const w=bow*Math.sin(Math.PI*t), s=.4*bow*Math.sin(TAU*t);
    return a.clone().lerp(b,t).add(new Vector3(w*Math.sin(seed*2.3)+s,.5*w*Math.sin(seed*1.7),w*Math.cos(seed*3.1)-s));
  }),run.map(t=>r0+(r1-r0)*t),{seed,...options});
}

// The fire's own ground: what lies round the ring and in it, and stays there when the camp has moved on.
export function makeHearth(ground) {
  const parts=[], foot=(x,z,h)=>new Vector3(x,ground(x,z)+h,z);
  // Split billets retain a curved bark face and two torn, planar faces.
  // Each chopping blow leaves a different shoulder and a sloping end.
  function billet(a,b,radius,scorched,seed) {
    const along=b.clone().sub(a).normalize(),side=new Vector3(0,1,0).cross(along).normalize();
    const up=along.clone().cross(side),section=[],rows=[],positions=[],colors=[],uvs=[];
    const perimeter=9,levels=[0,.32,.68,1];
    const twist=.8*Math.sin(seed*2.7),width=1.07+.18*Math.cos(seed);
    for(let i=0;i<perimeter-1;i++) {
      const angle=twist+(-.14+i*.205)*Math.PI,rough=.90+.11*Math.sin(i*2.54+seed);
      section.push([Math.cos(angle)*width*rough,Math.sin(angle)*rough]);
    }
    section.push([.19*Math.cos(twist),-.06+.16*Math.sin(seed)]);
    for(const t of levels) {
      rows.push(section.map(([x,y],i)=>{
        const taper=radius*(1-.20*t)*(1+.035*Math.sin(10*t+i*.7+seed));
        const end=(t===0 || t===1)?radius*(.32*Math.sin(i*2.21+seed)+.20*x):0;
        return a.clone().lerp(b,t).addScaledVector(along,end)
          .addScaledVector(side,taper*x+.05*radius*Math.sin(t*7+seed)).addScaledVector(up,taper*y);
      }));
    }
    function point(pos,uv,color) {positions.push(pos.x,pos.y,pos.z);uvs.push(...uv);colors.push(color.r,color.g,color.b);}
    const charcoal=new Color(0x211e1c),bark=new Color(0x69513a),grain=new Color(0xb18751);
    for(let i=0;i<perimeter;i++) {
      const next=(i+1)%perimeter,isBark=i<perimeter-2,start=isBark?2:4;
      const color=(isBark?bark:grain).clone().multiplyScalar(.88+.21*Math.cos(2.1*i+seed));
      for(let j=0;j<levels.length-1;j++) {
        for(const [k,edge] of [[j,0],[j,1],[j+1,1],[j,0],[j+1,1],[j+1,0]]){
          const t=levels[k],burn=scorched?(.31+.39*(1-t)+.19*Math.sin(seed+t*8+i)):.04;
          point(rows[k][edge?next:i],[start+.90*(i+edge)/perimeter,t],color.clone().lerp(charcoal,burn));
        }
      }
    }
    for(const [end,row] of [[0,rows[0]],[1,rows.at(-1)]]) {
      const centre=a.clone().lerp(b,end).addScaledVector(side,-radius*.12);
      const color=grain.clone().lerp(charcoal,scorched?.48:.12);
      for(let k=0;k<perimeter;k++){
        const next=(k+1)%perimeter;
        point(centre,[6,0],color);
        for(const i of end?[k,next]:[next,k]){
          const [x,y]=section[i],edge=color.clone().lerp(charcoal,scorched?.78:.30);
          point(row[i],[6+x*.39,y*.39],edge);
        }
      }
    }
    const g=new BufferGeometry();
    g.setAttribute('position',new Float32BufferAttribute(positions,3));
    g.setAttribute('uv',new Float32BufferAttribute(uvs,2));
    g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.computeVertexNormals();parts.push(g);
  }
  // Beach pebbles kicked out of the pit, lying outside the ring more than half in the sand.
  const random=mulberry32(25467);
  for(let i=0;i<34;i++){
    const angle=TAU*random(), dist=.80+.55*random()**1.6, x=dist*Math.cos(angle), z=dist*Math.sin(angle), r=.012+.027*random()**2;
    const g=new IcosahedronGeometry(r,1), {position,uv}=g.attributes, colours=[], stone=new Color(random()<.3 ? 0x8a8175 : 0x5d5a55).multiplyScalar(.75+.45*random());
    for(let k=0;k<position.count;k++) {
      // The same corner of neighbouring faces moves alike, so the stone stays whole.
      const [px,py,pz]=[position.getX(k)/r,position.getY(k)/r,position.getZ(k)/r];
      const knock=1+.13*Math.sin(px*4.1+i)+.11*Math.sin(py*5.3+pz*3.7+i*2.1);
      position.setXYZ(k,px*r*knock,py*r*knock,pz*r*knock);uv.setXY(k,0,0);
      const shade=.86+.14*Math.sin(px*9+pz*7+i)+.10*py;
      colours.push(stone.r*shade,stone.g*shade,stone.b*shade);
    }
    g.scale(1.1+random()*.5,.55+random()*.2,.85+random()*.25);g.rotateY(random()*TAU);
    g.translate(x,ground(x,z)-r*.12,z);g.computeVertexNormals();
    g.setAttribute('color',new Float32BufferAttribute(colours,3));parts.push(g);
  }
  // Broken charcoal in the same opaque batch as the billets: lumps split along a few flat faces with worn edges. UVs below
  // COAL_UV (three-4.frag.wgsl) encode heat on the broken faces and ash on the exposed top.
  for (let i=0;i<76;i++) {
    const a=i*2.4+random()*.34, r=.43*Math.sqrt(random());
    const x=r*Math.cos(a), z=r*Math.sin(a), size=.018+.053*random()**2;
    const whole=new IcosahedronGeometry(1,size>.045 ? 5 : size>.028 ? 3 : 1);
    whole.deleteAttribute('uv');whole.deleteAttribute('normal');
    const g=mergeVertices(whole,1e-4);whole.dispose();
    const {position}=g.attributes, colors=[], uv=[], at=new Vector3();
    const hot=.3+random()*.7, skew=.5*(random()-.5);
    const faces=Array.from({length:11},()=>({n:new Vector3(random()-.5,.8*(random()-.5),random()-.5).normalize(),d:.46+.34*random()}));
    for (let j=0;j<position.count;j++) {
      at.fromBufferAttribute(position,j);
      const h=at.y, u=at.x;
      let reach=1;
      for(const {n,d} of faces){const slope=at.dot(n);if(slope>.05)reach=Math.min(reach,d/slope);}
      reach*=1+.035*Math.sin(at.x*11+i)*Math.sin(at.z*13+at.y*9+i*2)+.02*Math.sin(at.y*27+at.x*19);
      at.multiplyScalar(size*reach);
      position.setXYZ(j,at.x*(1.5+skew)+at.y*skew,at.y,at.z);
      const ash=Math.max(0,h*.72+skew+.27*u), c=.012+.085*ash*ash;
      uv.push(-40-hot,ash);colors.push(c,c*.94,c*.85);
    }
    g.setAttribute('uv',new Float32BufferAttribute(uv,2));g.setAttribute('color',new Float32BufferAttribute(colors,3));
    g.scale(1,.58+random()*.34,.62+random()*.42);
    g.rotateY(random()*6.28);
    g.translate(x,ground(x,z)+.006+size*.16,z);
    parts.push(toCreasedNormals(g,.3));g.dispose();
  }
  // Charred ends of earlier fires, which nobody clears out.
  for(let k=0;k<3;k++){
    const angle=k*2.19, near=.14+.05*k, far=.40;
    billet(foot(near*Math.cos(angle),near*Math.sin(angle),.05),foot(far*Math.cos(angle+.2),far*Math.sin(angle+.2),.055),.045,true,k*3);
  }
  const ashes=new Mesh(merged(parts.splice(0)),worn());
  // The wood on the fire, each piece laid across the last.
  campBillets.forEach(({u,v,endU,endV,y,radius},i)=>
    parts.push(stick(foot(u,v,y),foot(endU,endV,y+.05),radius,radius*.8,23+i,i%2 ? {surface:'bark',tint:0x5b4635} : {})));
  const billets=tally(parts.splice(0),worn());
  ashes.add(billets);
  return {ashes,billets};
}

export function makeCampFurniture(ground) {
  const roof=campRoof;
  const parts=[], axis=new Vector3(0,1,0), transform=new Matrix4(), rotation=new Quaternion();
  const foot=(x,z,h)=>new Vector3(x,ground(x,z)+h,z);
  function rod(a,b,r0,r1,tint,sides=9) {
    const delta=b.clone().sub(a), geometry=new CylinderGeometry(r1,r0,delta.length(),sides,1).toNonIndexed();
    rotation.setFromUnitVectors(axis,delta.normalize());
    transform.compose(a.clone().lerp(b,.5),rotation,new Vector3(1,1,1));
    const colours=new Float32Array(geometry.attributes.position.count*3);
    for(let i=0;i<colours.length;i+=3)new Color(tint).toArray(colours,i);
    geometry.setAttribute('color',new Float32BufferAttribute(colours,3));
    geometry.applyMatrix4(transform);parts.push(geometry);
  }
  // The fly, its bolt rope and the four odd poles that hold it up.
  const {uMin,uMax,vMin,vMax}=roof, canvas=campCanvasHeight(roof,ground);
  parts.push(sheet(40,32,(u,v)=>({p:[uMin+(uMax-uMin)*u,canvas(u,v),vMin+(vMax-vMin)*v],uv:[FLY+u,v],colour:[1,1,1]})));
  const hem=(from,to)=>limb(Array.from({length:25},(_,i)=>{
    const u=from[0]+(to[0]-from[0])*i/24, v=from[1]+(to[1]-from[1])*i/24;
    return new Vector3(uMin+(uMax-uMin)*u,canvas(u,v)-.004,vMin+(vMax-vMin)*v);
  }),Array(25).fill(.0085),{sides:5,surface:'rope',tint:0x6d6049});
  parts.push(hem([0,0],[1,0]),hem([1,0],[1,1]),hem([1,1],[0,1]),hem([0,1],[0,0]));
  const rope=points=>parts.push(limb(points,points.map(()=>.0068),{sides:5,surface:'rope',tint:0x6f6350}));
  campCanopyPosts(roof).forEach(({u:x,v:z,footU,footV,front,side,radius,tipRadius},k)=>{
    const top=foot(x,z,front?roof.frontHeight:roof.backHeight), base=foot(footU,footV,-.08), head=top.clone().add(new Vector3(0,.10+.05*(k%3),0));
    const bend=t=>base.clone().lerp(head,t).add(new Vector3(.022*Math.sin(3*t+k*2),0,.020*Math.sin(5*t+k)));
    const levels=[0,.16,.34,.52,.7,.86,1];
    parts.push(limb(levels.map(bend),levels.map(t=>radius*1.08+(tipRadius-radius)*t),{sides:11,seed:7+k*5,history:k===1 ? SPAR : DRIFT}));
    const peg=foot(x+side*.9,z+(front?-.74:.92),.11);
    parts.push(stick(foot(peg.x+.05*side,peg.z,-.1),peg.clone().add(new Vector3(-.02*side,.03,0)),.021,.016,31+k,{sides:6}));
    const mid=top.clone().lerp(peg,.5);mid.y-=.035;rope([top,mid,peg]);
    // Turns of the lashing round the head, and its loose end.
    for(let j=0;j<4;j++){const a=top.clone();a.y+=.012-j*.015;rod(a,a.clone().add(new Vector3(.004,.012,.003)),.043,.043,j%2?0x8b7b5d:0x9a8a6c,9);}
    rope([top.clone().add(new Vector3(.03*side,-.04,-.03)),top.clone().add(new Vector3(.055*side,-.12,-.035)),top.clone().add(new Vector3(.045*side,-.24,-.02))]);
  });
  const shelter=new Mesh(merged(parts.splice(0)),worn());
  shelter.name=sceneLabels["woodland-awning-and-hearth"];

  // Two planks from some boat on two rounds of a drift log. The sitting height is that of the registered seat.
  const {v:seatV,boards}=campBenchSeat, {u:left,endU:right,y,radius}=boards[0], topY=y+radius;
  for(const [k,x] of [left+.27,right-.24].entries())
    parts.push(limb([foot(x-.01,seatV-.25,.185),foot(x,seatV,.19),foot(x+.02,seatV+.24,.185)],[.178,.19,.182],{sides:15,seed:3+k*9}));
  boards.forEach(({v,endV},k)=>parts.push(board(foot(left-.05*k,v,topY),foot(right+.04-.06*k,endV,topY-.004),.183,.043,5+k*4,k ? [.12,.7,.28] : PLANK)));
  // A pallet of old sailcloth, a blanket turned back from it and a coat rolled up for the head.
  const {u:bedU,v:bedV,length,width}=campBed;
  const soft=(x,z,w,l,h,lift,uvAt,colourAt,wrinkle)=>sheet(26,40,(s,t)=>{
    const du=(s-.5)*w, dv=(t-.5)*l, edge=smooth(0,.10,Math.min(s,1-s)*w)*smooth(0,.10,Math.min(t,1-t)*l);
    const px=x+du, pz=z+dv, fold=wrinkle*(Math.sin(px*17+3*Math.sin(pz*5))+.7*Math.sin(pz*23+4*Math.sin(px*7)));
    return {p:[px,ground(px,pz)+.004+edge*(h+lift(s,t)+fold),pz],uv:uvAt(px,pz),colour:colourAt(s,t)};
  });
  const cloth=(px,pz)=>[WOOL+px-bedU,pz-bedV];
  parts.push(soft(bedU,bedV,width,length,.052,()=>0,cloth,()=>[.27,.232,.17],.0035));
  parts.push(soft(bedU+.015,bedV-.29,width+.15,length*.66,.076,(s,t)=>.038*smooth(.80,.86,t)*(1-smooth(.95,1,t)),cloth,(s,t)=>{
    const stripe=[.10,.16,.74].some(at=>Math.abs(t-at)<.018);
    return stripe ? [.30,.235,.15] : [.082,.098,.108];
  },.0065));
  parts.push(soft(bedU-.02,bedV+.72,.52,.30,.135,()=>0,(px,pz)=>[WOOL+1+px-bedU,pz-bedV],()=>[.075,.066,.052],.007));
  const sheltered=new Mesh(merged(parts.splice(0)),worn());
  sheltered.name=sceneLabels["sheltered-seat-and-woodpile"];

  // What was carried up and stacked, three deep, by the end of the bench.
  for(let k=0;k<14;k++) {
    const row=k<6 ? 0 : k<11 ? 1 : 2, i=k-[0,6,11][row], z=campStack.v+.045*row+i*.092, r=.034+.010*Math.sin(k*2.7)**2, lift=.036+row*.069;
    const shift=.05*Math.sin(k*4.1), l=.27+.05*Math.sin(k*1.9);
    parts.push(stick(foot(campStack.u-l+shift,z,lift),foot(campStack.u+l+shift,z+.02*Math.sin(k*3),lift+.006),r,r*.82,41+k,
      k%3 ? {} : {surface:'bark',tint:0x584331}));
  }
  const stack=tally(parts.splice(0),sheltered.material);

  // The fish creel, split willow gone grey, its lid tied down with a bit of line.
  const wicker=[.235,.19,.128], belly=t=>.82+.24*Math.sin(Math.PI*(.12+.8*t));
  const rim=(a,t,grow=1)=>[campCreel.u+.165*belly(t)*grow*Math.cos(a),0,campCreel.v+.115*belly(t)*grow*Math.sin(a)*(Math.sin(a)>0 ? .72 : 1)];
  const floor=ground(campCreel.u,campCreel.v);
  parts.push(sheet(36,10,(s,t)=>{const p=rim(s*TAU,t);p[1]=floor+.005+.215*t;return {p,uv:[WICKER+.92*s,.215*t],colour:wicker};}));
  parts.push(sheet(36,6,(s,t)=>{const p=rim(s*TAU,1,1.06*(1-t));p[1]=floor+.222+.022*Math.sin(Math.PI*.5*t);
    return {p,uv:[WICKER+.5+p[0]-campCreel.u,p[2]-campCreel.v+.3],colour:wicker.map(c=>c*.9)};}));
  parts.push(limb(Array.from({length:19},(_,i)=>{const p=rim(i*TAU/18,1,1.05);return new Vector3(p[0],floor+.219,p[2]);}),Array(19).fill(.009),{sides:6,seed:62}));
  rope([[-.02,.13],[-.012,.04],[0,-.05],[.004,-.118]].map(([x,z],i)=>new Vector3(campCreel.u+x,floor+[.225,.25,.249,.215][i],campCreel.v+z)));
  const creel=new Mesh(merged(parts.splice(0)),sheltered.material);
  return {shelter,sheltered,stack,creel};
}

// One piece of wood as the sea or the wind left it: a silvered length of timber, or a dead bough with its forks.
export function makeFallenWood(ground,{kind,u,v,turn,seed}) {
  const parts=[], random=mulberry32(seed*131+7), drift=kind==='drift';
  const length=drift ? 1.05+.45*random() : .85+.4*random(), thick=drift ? .046+.018*random() : .021+.007*random();
  const at=(along,aside,lift)=>{
    const x=u+along*Math.cos(turn)-aside*Math.sin(turn), z=v+along*Math.sin(turn)+aside*Math.cos(turn);
    return new Vector3(x,ground(x,z)+lift,z);
  };
  const look=drift ? {history:[random()<.3 ? .35 : 0,.1,.1*random()]} : {surface:'bark',tint:random()<.5 ? 0x5f4a38 : 0x4f4238};
  const bow=(random()-.5)*(drift ? .22 : .4), run=Array.from({length:12},(_,i)=>i/11);
  parts.push(limb(run.map(t=>at((t-.5)*length,bow*Math.sin(Math.PI*t),thick*(.72-.25*t)+(drift ? 0 : .05*t))),run.map(t=>thick*(1-(drift ? .42 : .7)*t)*(t===0 ? .86 : 1)),{seed,sides:drift ? 11 : 7,...look}));
  for(let i=0;i<(drift ? 1+Math.round(random()) : 4);i++) {
    const t=.3+.16*i+.1*random(), sign=i%2 ? 1 : -1, reach=drift ? .10+.08*random() : .22+.25*random(), bent=bow*Math.sin(Math.PI*t);
    const from=at((t-.5)*length,bent,thick*.6), to=at((t-.5)*length+reach*.8,bent+sign*reach*.62,(drift ? .07 : .10)*random()+thick);
    parts.push(stick(from,to,thick*(drift ? .55 : .5),thick*(drift ? .34 : .16),seed+i*3+1,{sides:6,...look}));
  }
  return new Mesh(merged(parts),worn());
}

// A find where the last wave left it, sunk a little into the sand on the slope there.
export function makeKeepsake(ground,{kind,u,v,turn}) {
  const {p,n,c}=keepsakeShape(kind), geometry=shape(p,c,new Float32Array(p.length/3*2),n);
  const mesh=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:kind==='float' || kind==='bottle' ? .18 : .7,side:DoubleSide}));
  const slope=new Vector3(ground(u-.1,v)-ground(u+.1,v),.2,ground(u,v-.1)-ground(u,v+.1)).normalize();
  mesh.quaternion.setFromUnitVectors(new Vector3(0,1,0),slope).multiply(new Quaternion().setFromAxisAngle(new Vector3(0,1,0),turn));
  mesh.position.set(u,ground(u,v)-.006,v);
  // Big enough to be noticed on the way past.
  if (kind!=='float' && kind!=='bottle') mesh.scale.setScalar(1.7);
  return mesh;
}

// The armful as the captain sees it: ends across the crook of the arm, in metres right, up and ahead of the eye.
export function makeArmful() {
  const parts=[];
  for(let i=0;i<6;i++) {
    const row=i<3 ? 0 : i<5 ? 1 : 2, k=i-[0,3,5][row], z=.47+.055*k+.03*row, y=-.375+.040*row, skew=.035*Math.sin(i*2.7);
    parts.push(stick(new Vector3(-.27+.05*Math.sin(i*4),y+skew*.4,z+skew),new Vector3(.33+.05*Math.cos(i*3),y+.02,z-skew),.023+.005*Math.sin(i*1.9),.018,71+i,
      i%3===1 ? {surface:'bark',tint:0x58442f} : {}));
  }
  return tally(parts,worn());
}

// Four pegs and a cord round the ground the canvas would take, with a few stones where its fire would be.
export function makePlot() {
  const {uMin,uMax,vMin,vMax}=campRoof, parts=[], corners=[[uMin,vMin],[uMax,vMin],[uMax,vMax],[uMin,vMax]].map(([x,z])=>new Vector3(x,.13,z));
  corners.forEach((corner,k)=>{
    parts.push(stick(corner.clone().setY(-.55),corner.clone().add(new Vector3(.015*(k%2),.10,.012)),.021,.017,31+k,{sides:6}));
    const next=corners[(k+1)%4], run=Array.from({length:9},(_,i)=>corner.clone().lerp(next,i/8).add(new Vector3(0,-.05*Math.sin(Math.PI*i/8),0)));
    parts.push(limb(run,run.map(()=>.008),{sides:5,surface:'rope',tint:0x8d7f62}));
  });
  for(let i=0;i<7;i++){
    const a=i*TAU/7, g=new IcosahedronGeometry(.085+.03*Math.sin(i*2.7),1);
    g.scale(1.25,.62,.9);g.rotateY(a*2);g.translate(.5*Math.cos(a),.02,.5*Math.sin(a));
    const colours=new Float32Array(g.attributes.position.count*3);
    for(let k=0;k<colours.length;k+=3)new Color(0x5a4e45).toArray(colours,k);
    g.setAttribute('color',new Float32BufferAttribute(colours,3));parts.push(g);
  }
  return new Mesh(merged(parts),worn());
}

export function makeHearthFallback(ground) {
  const material=new MeshStandardMaterial({roughness:.95,vertexColors:true}),parts=[];
  for(let i=0;i<12;i++) {
    const a=i*.5236+.04*Math.sin(i*6.4), x=.57*Math.cos(a), z=.57*Math.sin(a);
    const g=new IcosahedronGeometry(.21,1);
    g.scale(1.04+.2*Math.cos(3*i),.64+.09*Math.sin(i),.8);
    g.rotateY(a+.2*i);g.translate(x,ground(x,z)+.055,z);
    const c=new Color(0x675e54).multiplyScalar(.8+.25*Math.cos(i*2));
    const col=new Float32Array(g.attributes.position.count*3);
    for(let j=0;j<col.length;j+=3) c.toArray(col,j);
    g.setAttribute('color',new Float32BufferAttribute(col,3));parts.push(g);
  }
  const mesh=new Mesh(mergeGeometries(parts),material);parts.forEach(g=>g.dispose());
  mesh.name=sceneLabels["fallback-stone-ring-hearth"];return mesh;
}
