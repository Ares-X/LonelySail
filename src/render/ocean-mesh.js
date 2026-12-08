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
  // The near disk stays contiguous. Farther rings run outwards in wedges, so
  // the part of a wedge inside the view is one prefix of its index range.
  const wedgeWidth=sectors/OCEAN_WEDGES, nearRing=radii.findIndex(radius=>radius>=16);
  const nearSize=sectors*(3+6*(nearRing-1)),wedgeSize=(indices.length-nearSize)/OCEAN_WEDGES;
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
  const scratch={cells:new Uint8Array(radii.length*sectors),ordered:[]};
  const capacities={};
  function upload(target, slot, data) {
    if (data.byteLength>(capacities[slot] || 0)) {
      capacities[slot]=data.buffer.byteLength;
      gl.bufferData(target,capacities[slot],gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(target,0,data);
  }
  // Cells under the hull stay in the index buffer as zero-area triangles, so
  // the sea is the near disk and at most one index range per wedge.
  const blank=new IndexArray(6*sectors);
  function rewrite(runs, source) {
    for (const [first,count] of runs)
      gl.bufferSubData(gl.ELEMENT_ARRAY_BUFFER,first*indexBytes,source,source===blank?0:first,count);
  }
  const visibleEnds=new Int32Array(OCEAN_WEDGES);
  const lengths=new Int32Array(OCEAN_WEDGES+1),starts=new Int32Array(OCEAN_WEDGES+1);
  let x=Infinity,z=Infinity,heading=0,length=0,beam=0,hidden=[],patchCount=0,patchType;
  mesh.draw=(cx,cz,camera)=>{
    const bx=Boat.x-cx,bz=Boat.z-cz,ship=Boat.ship;
    // Leave a guard beyond the hull and recent tail so a turn or translation
    // can reuse the same cutout for several metres.
    if(Math.hypot(bx-x,bz-z)>3 || length!==ship.length || beam!==ship.beam ||
       Math.abs(angWrap(Boat.heading-heading))*ship.length>1.5){
      x=bx; z=bz; heading=Boat.heading; length=ship.length; beam=ship.beam;
      const cut=oceanContactCells(vertices,radii,sectors,wedgeWidth,nearRing,scratch,x,z,heading,length,beam);
      gl.bindVertexArray(mesh.vao);
      rewrite(hidden,indices);
      hidden=cut.runs;
      rewrite(hidden,blank);
      patchCount=cut.indices.length;
      if(patchCount){
        patchType=cut.indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
        gl.bindVertexArray(patch.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,patch.bufs[0]);
        upload(gl.ARRAY_BUFFER,'vertices',cut.positions);
        upload(gl.ELEMENT_ARRAY_BUFFER,'indices',cut.indices);
      }
    }
    gl.bindVertexArray(mesh.vao);
    let n=1;
    starts[0]=0; lengths[0]=mesh.count;
    if(camera && oceanVisibleEnds(camera,cx,cz,radii,cos,sin,nearRing,wedgeWidth,wedgeSize,visibleEnds)){
      // Adjacent wedges that are visible to the horizon remain one draw.
      lengths[0]=nearSize;
      for(let w=0;w<OCEAN_WEDGES;w++){
        if(!visibleEnds[w])continue;
        const begin=nearSize+w*wedgeSize;
        if(starts[n-1]/indexBytes+lengths[n-1]===begin)lengths[n-1]+=visibleEnds[w];
        else{starts[n]=begin*indexBytes;lengths[n++]=visibleEnds[w];}
      }
    }
    for(let i=0;i<n;i++)gl.drawElements(gl.TRIANGLES,lengths[i],indexType,starts[i]);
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
function oceanContactCells(vertices,radii,sectors,wedgeWidth,nearRing,scratch,x,z,yaw,length,beam){
  const fore=.65*length,aft=2.8*length,side=beam*.7+7;
  const d=Math.hypot(x,z),reach=aft+side,angle=TAU/sectors;
  const alongX=Math.sin(yaw),alongZ=Math.cos(yaw);
  const {cells,ordered}=scratch;
  cells.fill(0);
  ordered.length=0;
  let outerRadius=0;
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
  // Where each replaced cell lies in the sea's index buffer, as contiguous runs.
  const nearSize=sectors*(3+6*(nearRing-1)), wedgeSize=6*wedgeWidth*(radii.length-1-nearRing);
  for(let i=0;i<ordered.length;i++){
    const id=ordered[i],ring=Math.floor(id/sectors),j=id%sectors;
    ordered[i]=ring<nearRing ? 3*sectors+6*((ring-1)*sectors+j)
      : nearSize+Math.floor(j/wedgeWidth)*wedgeSize+6*((ring-nearRing)*wedgeWidth+j%wedgeWidth);
  }
  ordered.sort((a,b)=>a-b);
  const runs=[];
  for(const at of ordered){
    const last=runs[runs.length-1];
    if(last && last[0]+last[1]===at && last[1]<6*sectors)last[1]+=6;
    else runs.push([at,6]);
  }
  return {positions:positions.subarray(0,vpos),indices:indices.subarray(0,ipos),runs};
}

export { buildOcean };
