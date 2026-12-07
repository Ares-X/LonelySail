/* ---------------- Ocean mesh ---------------- */
function buildOcean() {
  const radii = [0], steps = [0.4];
  let r = 0; while (r < 26) { r += 0.4; radii.push(r); steps.push(0.4); }
  while (r < 45000) { const st = r * 0.034; r += st; radii.push(r); steps.push(st); }
  const SEG = 320;
  const pos = [0, 0, 0.4];
  for (let i = 1; i < radii.length; i++) for (let j = 0; j < SEG; j++) {
    const a = j / SEG * TAU, rr = radii[i];
    pos.push(Math.cos(a) * rr, Math.sin(a) * rr, Math.max(steps[i], TAU * rr / SEG));
  }
  const idx = [];
  for (let j = 0; j < SEG; j++) idx.push(0, 1 + (j + 1) % SEG, 1 + j);
  for (let i = 1; i < radii.length - 1; i++) {
    const a0 = 1 + (i - 1) * SEG, a1 = 1 + i * SEG;
    for (let j = 0; j < SEG; j++) {
      const j1 = (j + 1) % SEG;
      idx.push(a0 + j, a0 + j1, a1 + j, a0 + j1, a1 + j1, a1 + j);
    }
  }
  const vertices=new Float32Array(pos);
  const mesh=makeVAO([{loc:0,size:3,data:vertices}],new Uint32Array(idx));
  mesh.count=idx.length;
  const multi=gl.getExtension('WEBGL_multi_draw');
  const patch=makeVAO([{loc:0,size:3,data:new Float32Array(0)}],new Uint32Array(0));
  let x=Infinity,z=Infinity,heading=0,length=0,beam=0,counts,offsets,patchCount=0,patchType;
  mesh.draw=(cx,cz)=>{
    const bx=Boat.x-cx,bz=Boat.z-cz,ship=Boat.ship;
    // Leave a guard beyond the hull and recent tail so a turn or translation
    // can reuse the same cutout for several metres.
    if(Math.hypot(bx-x,bz-z)>3 || length!==ship.length || beam!==ship.beam ||
       Math.abs(angWrap(Boat.heading-heading))*ship.length>1.5){
      x=bx; z=bz; heading=Boat.heading; length=ship.length; beam=ship.beam;
      const cut=oceanContactCells(vertices,radii,SEG,x,z,heading,length,beam);
      patchCount=cut.indices.length;
      if(patchCount){
        patchType=cut.indices instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT;
        gl.bindVertexArray(patch.vao);
        gl.bindBuffer(gl.ARRAY_BUFFER,patch.bufs[0]);
        gl.bufferData(gl.ARRAY_BUFFER,cut.positions,gl.DYNAMIC_DRAW);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,cut.indices,gl.DYNAMIC_DRAW);
        counts=cut.counts; offsets=cut.offsets;
      }
    }
    gl.bindVertexArray(mesh.vao);
    if(!patchCount){gl.drawElements(gl.TRIANGLES,mesh.count,gl.UNSIGNED_INT,0);return;}
    if(multi) multi.multiDrawElementsWEBGL(gl.TRIANGLES,counts,0,gl.UNSIGNED_INT,offsets,0,counts.length);
    else for(let i=0;i<counts.length;i++)gl.drawElements(gl.TRIANGLES,counts[i],gl.UNSIGNED_INT,offsets[i]);
    gl.bindVertexArray(patch.vao);
    gl.drawElements(gl.TRIANGLES,patchCount,patchType,0);
  };
  return mesh;
}

// Replace just the coarse polar cells that cover the hull, bow and stern wake.
// The outer edges keep their original endpoints and wavelength filter, so the
// contact mesh and the camera-centred sea share one watertight surface.
function oceanContactCells(vertices,radii,sectors,x,z,yaw,length,beam){
  const fore=.65*length,aft=2.8*length,side=beam*.7+7;
  const d=Math.hypot(x,z),reach=aft+side,angle=TAU/sectors;
  const alongX=Math.sin(yaw),alongZ=Math.cos(yaw);
  const cells=new Uint8Array(radii.length*sectors), ordered=[];
  const offsets=[],counts=[];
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
  const positions=new Float32Array(vertexCount*3);
  // 0xffff is reserved for primitive restart in WebGL2.
  const indices=vertexCount<=65535 ? new Uint16Array(indexCount) : new Uint32Array(indexCount);
  const stride=columns+1, vertexIds=new Uint32Array((maxRows+1)*stride);
  const ringEdge=new Uint32Array(sectors*stride),sectorEdge=new Uint32Array(maxRows+1);
  let vpos=0,ipos=0;
  for(const id of ordered){
    const r=Math.floor(id/sectors),j=id%sectors;
    const at=sectors*3+((r-1)*sectors+j)*6;
    if(at>first){offsets.push(4*first);counts.push(at-first);}
    first=at+6;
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
  const end=sectors*(3+6*(radii.length-2));
  if(first<end){offsets.push(4*first);counts.push(end-first);}
  return {positions,indices,counts:new Int32Array(counts),offsets:new Int32Array(offsets)};
}
