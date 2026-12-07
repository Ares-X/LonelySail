import { Boat } from '../vessels/boat-state.js';
import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { gl } from './context.js';
import { TAU, angWrap, clamp, lerp } from '../core/math.js';
import { makeVAO } from './webgl.js';

/* ---------------- Ocean mesh ---------------- */
const OCEAN_WEDGES=16;
function buildOcean(sectors, farSpacing) {
  const radii = [0], steps = [0.4];
  let r = 0; while (r < 26) { r += 0.4; radii.push(r); steps.push(0.4); }
  while (r < 45000) {
    const step = r * (r < 240 ? .034 : farSpacing);
    r += step; radii.push(r); steps.push(step);
  }
  const vertexCount=1+(radii.length-1)*sectors;
  // 0xffff is reserved for primitive restart. Keep the smaller tiers in
  // 16-bit indices, with the same indexed contact replacement as the high tier.
  const IndexArray=vertexCount<=65535 ? Uint16Array : Uint32Array;
  const indexBytes=IndexArray.BYTES_PER_ELEMENT;
  const indexType=indexBytes===2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
  const vertices=new Float32Array(3*vertexCount), indices=new IndexArray(sectors*(3+6*(radii.length-2)));
  vertices[2]=.4;
  const cos=new Float64Array(sectors), sin=new Float64Array(sectors);
  for (let j=0;j<sectors;j++) {
    const a=j/sectors*TAU;
    cos[j]=Math.cos(a); sin[j]=Math.sin(a);
  }
  let v=3, k=0;
  for (let i=1;i<radii.length;i++) {
    const radius=radii[i], filter=Math.max(steps[i],TAU*radius/sectors);
    for (let j=0;j<sectors;j++) {
      vertices[v++]=cos[j]*radius; vertices[v++]=sin[j]*radius; vertices[v++]=filter;
    }
  }
  // Keep the near disk contiguous: it contains the hull cutout in common
  // helm views. Farther rings run outwards in wedges to merge offscreen ranges.
  // Without multi-draw keep the original ring order and its compact hull ranges.
  const multi=gl.getExtension('WEBGL_multi_draw');
  const wedgeCount=multi && sectors%OCEAN_WEDGES===0 ? OCEAN_WEDGES : 1;
  const wedgeWidth=sectors/wedgeCount, nearRing=radii.findIndex(radius=>radius>=16);
  const nearSize=sectors*(3+6*(nearRing-1)),wedgeSize=(indices.length-nearSize)/wedgeCount;
  for(let j=0;j<sectors;j++){
    indices[k++]=0;indices[k++]=1+(j+1)%sectors;indices[k++]=1+j;
  }
  function addRings(lo,hi,start,end){
    for(let i=lo;i<hi;i++){
      const a0=1+(i-1)*sectors, a1=a0+sectors;
      for(let j=start;j<end;j++){
        const next=(j+1)%sectors;
        indices[k++]=a0+j; indices[k++]=a0+next; indices[k++]=a1+j;
        indices[k++]=a0+next; indices[k++]=a1+next; indices[k++]=a1+j;
      }
    }
  }
  addRings(1,nearRing,0,sectors);
  for(let j=0;j<sectors;j+=wedgeWidth)addRings(nearRing,radii.length-1,j,j+wedgeWidth);
  const mesh=makeVAO([{loc:0,size:3,data:vertices}],indices);
  mesh.vertexCount=vertexCount; mesh.count=indices.length;
  const patch=makeVAO([{loc:0,size:3,data:new Float32Array(0)}],new Uint32Array(0));
  const scratch={cells:new Uint8Array(radii.length*sectors),ordered:[],offsets:[],counts:[]};
  const capacities={};
  function upload(target, slot, data) {
    if (data.byteLength>(capacities[slot] || 0)) {
      capacities[slot]=data.buffer.byteLength;
      gl.bufferData(target,capacities[slot],gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(target,0,data);
  }
  const allCounts=Int32Array.of(mesh.count),allOffsets=Int32Array.of(0);
  const visibleEnds=new Int32Array(wedgeCount);
  let x=Infinity,z=Infinity,heading=0,length=0,beam=0,counts=allCounts,offsets=allOffsets,patchCount=0,patchType;
  mesh.draw=(cx,cz,camera)=>{
    const bx=Boat.x-cx,bz=Boat.z-cz,ship=Boat.ship;
    // Leave a guard beyond the hull and recent tail so a turn or translation
    // can reuse the same cutout for several metres.
    if(Math.hypot(bx-x,bz-z)>3 || length!==ship.length || beam!==ship.beam ||
       Math.abs(angWrap(Boat.heading-heading))*ship.length>1.5){
      x=bx; z=bz; heading=Boat.heading; length=ship.length; beam=ship.beam;
      const cut=oceanContactCells(vertices,radii,sectors,wedgeWidth,nearRing,indexBytes,scratch,x,z,heading,length,beam);
      patchCount=cut.indices.length;
      if(patchCount){
        patchType=cut.indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
        gl.bindVertexArray(patch.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,patch.bufs[0]);
        upload(gl.ARRAY_BUFFER,'vertices',cut.positions);
        upload(gl.ELEMENT_ARRAY_BUFFER,'indices',cut.indices);
        counts=cut.counts; offsets=cut.offsets;
      }else{counts=allCounts;offsets=allOffsets;}
    }
    gl.bindVertexArray(mesh.vao);
    let lengths=counts,starts=offsets,n=counts.length;
    if(camera && wedgeCount>1 && oceanVisibleEnds(camera,cx,cz,radii,cos,sin,nearRing,wedgeWidth,wedgeSize,visibleEnds)){
      // Intersect the visible radial prefixes with the disjoint hull-cut ranges.
      // One interval can cross many wedges, and adjacent pieces remain one draw.
      lengths=oceanScratch(scratch,'visibleCounts',Int32Array,n+1+wedgeCount);
      starts=oceanScratch(scratch,'visibleOffsets',Int32Array,n+1+wedgeCount);
      n=0;
      let cut=0;
      for(let w=-1;w<wedgeCount;w++){
        const first=w<0 ? 0 : nearSize+w*wedgeSize, stop=w<0 ? nearSize : first+visibleEnds[w];
        while(cut<counts.length && offsets[cut]/indexBytes+counts[cut]<=first)cut++;
        for(let i=cut;i<counts.length && offsets[i]/indexBytes<stop;i++){
          const begin=Math.max(first,offsets[i]/indexBytes);
          const end=Math.min(stop,offsets[i]/indexBytes+counts[i]);
          if(end<=begin)continue;
          if(n && starts[n-1]/indexBytes+lengths[n-1]===begin)lengths[n-1]+=end-begin;
          else{starts[n]=begin*indexBytes;lengths[n++]=end-begin;}
        }
      }
    }
    if(multi && n>1)multi.multiDrawElementsWEBGL(gl.TRIANGLES,lengths,0,indexType,starts,0,n);
    else for(let i=0;i<n;i++)gl.drawElements(gl.TRIANGLES,lengths[i],indexType,starts[i]);
    if(patchCount){
      gl.bindVertexArray(patch.vao);
      gl.drawElements(gl.TRIANGLES,patchCount,patchType,0);
    }
  };
  return mesh;
}

// Every visible point projects horizontally into the cone of the four corner
// rays, regardless of its height, the sea curvature, roll or a shifted lens.
// Looking down/up can surround the vertical axis: keep the full disk then.
function oceanVisibleEnds(camera,cx,cz,radii,cos,sin,nearRing,width,wedgeSize,ends){
  const m=camera.invVProt, forward=Math.atan2(camera.dir[2],camera.dir[0]);
  let left=Infinity,right=-Infinity;
  for(let x=-1;x<=1;x+=2)for(let y=-1;y<=1;y+=2){
    const dx=m[0]*x+m[4]*y+m[8]+m[12], dz=m[2]*x+m[6]*y+m[10]+m[14];
    if(Math.abs(dx)+Math.abs(dz)<.00001)return false;
    const a=angWrap(Math.atan2(dz,dx)-forward);
    left=Math.min(left,a);right=Math.max(right,a);
  }
  const anglePadding=.001;
  if(right-left>=Math.PI-2*anglePadding)return false;
  left+=forward-anglePadding;right+=forward+anglePadding;
  const lx=-Math.sin(left),lz=Math.cos(left),rx=Math.sin(right),rz=-Math.cos(right);
  // Only the Gerstner terms move the ocean vertices in XZ. Each band shifts
  // by at most |Q*A| along its unit direction; all LOD weights are <= 1.
  // Include float rounding and the snapped grid centre relative to the actual eye.
  let margin=1+Math.hypot(cx-camera.pos[0],cz-camera.pos[2])+(Math.abs(cx)+Math.abs(cz))*.000004;
  for(let i=0;i<NW;i++)margin+=Math.abs(Waves.uW[4*i+3]*Waves.uW2[4*i]);
  let clipped=false;
  for(let w=0;w<ends.length;w++){
    const j=w*width,next=(j+width)%cos.length;
    // With negative signed distance at both ends, the closest ray in this
    // narrow wedge is an endpoint. Farther rings stay behind that plane.
    const side=Math.min(Math.max(lx*cos[j]+lz*sin[j],lx*cos[next]+lz*sin[next]),
                        Math.max(rx*cos[j]+rz*sin[j],rx*cos[next]+rz*sin[next]));
    const limit=side<0 ? margin/-side : Infinity;
    if(limit>=radii[radii.length-1]){ends[w]=wedgeSize;continue;}
    let lo=nearRing,hi=radii.length-1;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(radii[mid]<=limit)lo=mid+1;else hi=mid;
    }
    ends[w]=6*width*(lo-nearRing);
    if(ends[w]<wedgeSize)clipped=true;
  }
  return clipped;
}

function oceanScratch(scratch, key, ArrayType, length) {
  const buffer=scratch[key];
  if(!buffer || buffer.length<length) {
    scratch[key]=new ArrayType(Math.max(length,Math.ceil((buffer?.length || 0)*1.5)));
  }
  return scratch[key];
}

// Replace just the coarse polar cells that cover the hull, bow and stern wake.
// The outer edges keep their original endpoints and wavelength filter, so the
// contact mesh and the camera-centred sea share one watertight surface.
function oceanContactCells(vertices,radii,sectors,wedgeWidth,nearRing,indexBytes,scratch,x,z,yaw,length,beam){
  const fore=.65*length,aft=2.8*length,side=beam*.7+7;
  const d=Math.hypot(x,z),reach=aft+side,angle=TAU/sectors;
  const alongX=Math.sin(yaw),alongZ=Math.cos(yaw);
  const {cells,ordered,offsets,counts}=scratch;
  cells.fill(0);
  ordered.length=offsets.length=counts.length=0;
  let first=0,outerRadius=0;
  const cell=(r,j)=>r*sectors+(j+sectors)%sectors;
  const vertex=(r,j)=>3*(1+(r-1)*sectors+(j+sectors)%sectors);
  const bearing=Math.round(Math.atan2(z,x)/angle);
  const half=d<=reach ? sectors/2 : Math.min(sectors/2,Math.ceil(Math.asin(reach/d)/angle)+2);
  for(let r=1;r<radii.length-1;r++){
    const lo=radii[r],hi=radii[r+1],step=vertices[vertex(r+1,0)+2];
    if(lo>d+reach+step)break;
    if(hi<d-reach-step || step<=.401)continue;
    for(let j=bearing-half;j<Math.min(bearing+half+1,bearing-half+sectors);j++){
      const a=vertex(r,j),b=vertex(r+1,j+1);
      const dx=(vertices[a]+vertices[b])*.5-x,dz=(vertices[a+1]+vertices[b+1])*.5-z;
      const t=clamp(dx*alongX+dz*alongZ,-aft,fore);
      const ex=dx-t*alongX,ez=dz-t*alongZ,edge=side+1.5*step;
      if(ex*ex+ez*ez>edge*edge)continue;
      const id=cell(r,j); cells[id]=1; ordered.push(id); outerRadius=hi;
    }
  }
  // The shortest wave is already attenuated by the buoyancy filter. Half-metre
  // triangles carry this spectrum through the contact zone without refining the horizon.
  const pitch=.55, maxRows=48, columns=clamp(Math.ceil(angle*outerRadius/pitch),1,32);
  const rowCount=r=>clamp(Math.ceil((radii[r+1]-radii[r])/pitch),1,maxRows);
  const full=(r,j)=>cells[cell(r,j)] & cells[cell(r,j-1)] & cells[cell(r-1,j)] & cells[cell(r-1,j-1)];
  // Keep quadrant joins separate: interpolation ending on a trig axis can
  // round differently from interpolation starting on its nearly zero coordinate.
  const sharesSide=id=>id%(sectors/4)!==0 && cells[id-1]!==0;
  ordered.sort((a,b)=>a-b);
  let vertexCount=0,indexCount=0;
  for(const id of ordered){
    const rows=rowCount(Math.floor(id/sectors));
    vertexCount+=(rows+(cells[id-sectors]?0:1))*(columns+(sharesSide(id)?0:1));
    indexCount+=6*rows*columns;
  }
  const positions=oceanScratch(scratch,'positions',Float32Array,vertexCount*3);
  const indices=vertexCount<=65535 ? oceanScratch(scratch,'indices16',Uint16Array,indexCount)
    : oceanScratch(scratch,'indices32',Uint32Array,indexCount);
  const stride=columns+1, vertexIds=oceanScratch(scratch,'vertexIds',Uint32Array,(maxRows+1)*stride);
  const ringEdge=oceanScratch(scratch,'ringEdge',Uint32Array,sectors*stride);
  const sectorEdge=oceanScratch(scratch,'sectorEdge',Uint32Array,maxRows+1);
  let vpos=0,ipos=0;
  for(const id of ordered){
    const r=Math.floor(id/sectors),j=id%sectors;
    const a=vertex(r,j),b=vertex(r,j+1),c=vertex(r+1,j),e=vertex(r+1,j+1);
    const rows=rowCount(r);
    const inner=!cells[cell(r-1,j)],outer=!cells[cell(r+1,j)];
    const left=!cells[cell(r,j-1)],right=!cells[cell(r,j+1)];
    const f00=full(r,j),f10=full(r,j+1),f01=full(r+1,j),f11=full(r+1,j+1);
    const shareSide=sharesSide(id);
    // Both cells interpolate the same edge. Share already produced vertices
    // so the wave shader runs once at an interior seam. Keep triangle order.
    for(let k=0;k<=rows;k++)for(let h=0;h<=columns;h++){
      const slot=k*stride+h;
      let vertexId;
      if(k===0 && !inner){
        vertexId=ringEdge[j*stride+h];
      }else if(h===0 && shareSide){
        vertexId=sectorEdge[k];
      }else{
        vertexId=vpos/3;
        let u=h/columns,v=k/rows;
        if((inner && !k)||(outer && k===rows))u=Math.round(u);
        if((left && !h)||(right && h===columns))v=Math.round(v);
        const fade=lerp(lerp(f00,f10,u),lerp(f01,f11,u),v);
        for(let n=0;n<2;n++)positions[vpos++]=lerp(lerp(vertices[a+n],vertices[b+n],u),lerp(vertices[c+n],vertices[e+n],u),v);
        positions[vpos++]=lerp(lerp(vertices[a+2],vertices[c+2],v),.4,fade);
      }
      vertexIds[slot]=vertexId;
      if(h===columns)sectorEdge[k]=vertexId;
      if(k===rows)ringEdge[j*stride+h]=vertexId;
      if(k>0 && h>0){
        const p=slot-stride-1;
        indices[ipos++]=vertexIds[p]; indices[ipos++]=vertexIds[p+1]; indices[ipos++]=vertexIds[slot-1];
        indices[ipos++]=vertexIds[p+1]; indices[ipos++]=vertexId; indices[ipos++]=vertexIds[slot-1];
      }
    }
  }
  // Ring-major cell IDs are already sorted. Reorder only a subdivided buffer.
  const nearSize=sectors*(3+6*(nearRing-1)), wedgeSize=6*wedgeWidth*(radii.length-1-nearRing);
  if(wedgeWidth<sectors){
    for(let i=0;i<ordered.length;i++){
      const id=ordered[i],ring=Math.floor(id/sectors),j=id%sectors;
      ordered[i]=ring<nearRing ? 3*sectors+6*((ring-1)*sectors+j)
        : nearSize+Math.floor(j/wedgeWidth)*wedgeSize+6*((ring-nearRing)*wedgeWidth+j%wedgeWidth);
    }
    ordered.sort((a,b)=>a-b);
  }
  for(const cellOrIndex of ordered){
    const at=wedgeWidth===sectors ? 3*sectors+6*(cellOrIndex-sectors) : cellOrIndex;
    if(at>first){offsets.push(indexBytes*first);counts.push(at-first);}
    first=at+6;
  }
  const end=sectors*(3+6*(radii.length-2));
  if(first<end){offsets.push(indexBytes*first);counts.push(end-first);}
  const ranges=oceanScratch(scratch,'drawCounts',Int32Array,counts.length);
  const starts=oceanScratch(scratch,'drawOffsets',Int32Array,offsets.length);
  ranges.set(counts); starts.set(offsets);
  return {positions:positions.subarray(0,vpos),indices:indices.subarray(0,ipos),
    counts:ranges.subarray(0,counts.length),offsets:starts.subarray(0,offsets.length)};
}

export { buildOcean };
