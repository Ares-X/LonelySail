// Work in the resting sculpt, before the neck and wing strokes.
// Coincident vertices share a curve, while their UVs stay on separate islands.
export function sleeperContours(attributes,indices) {
  // Two passes give the scallops four segments per original edge. Stop splitting the dome at its target spacing.
  return refine(...refine(attributes,indices));
}

function refine(attributes,indices) {
  const fields=attributes.map(a=>({...a,data:Array.from(a.data)}));
  const [{data:p},{data:n}]=fields, edges=new Map(), faces=[];
  // The packed normals can differ by one quantization step across a UV seam.
  const shared=new Map(), source=[];
  for(let i=0;i<p.length;i+=3) {
    const key=p[i]+','+p[i+1]+','+p[i+2];
    if(!shared.has(key)) shared.set(key,i);
    source.push(shared.get(key));
  }
  // Trace the actual free edge of the wing, not the borders of its texture islands.
  const count=p.length, edge=(i,j)=>Math.min(i,j)*count+Math.max(i,j);
  const uses=new Map(), rim=new Map();
  for(let k=0;k<indices.length;k+=3) {
    const a=source[indices[k]], b=source[indices[k+1]], c=source[indices[k+2]];
    for(const key of [edge(a,b),edge(b,c),edge(c,a)]) uses.set(key,(uses.get(key)||0)+1);
  }
  for(const [key,total] of uses) if(total===1) {
    const a=Math.floor(key/count), b=key%count;
    if(Math.abs(p[a]+p[b])<.26 || p[a+1]+p[b+1]<.30) continue;
    if(!rim.has(a)) rim.set(a,[]);
    if(!rim.has(b)) rim.set(b,[]);
    rim.get(a).push(b); rim.get(b).push(a);
  }
  function midpoint(a,b) {
    const key=edge(a,b);
    if (edges.has(key)) return edges.get(key);
    const i=source[a], j=source[b];
    const wing=rim.get(i)?.includes(j);
    const crown=Math.abs(p[i]+p[j])<.22 && p[i+1]+p[j+1]>.70;
    if (!wing && !crown) return -1;
    const dx=p[j]-p[i], dy=p[j+1]-p[i+1], dz=p[j+2]-p[i+2];
    if (crown && dx*dx+dy*dy+dz*dz < .012**2) return -1;
    const id=p.length/3;
    edges.set(key,id);
    for (const {size,data} of fields) for(let k=0;k<size;k++) data.push((data[size*a+k]+data[size*b+k])*.5);
    if(wing) {
      // The normals describe the flat membrane. Follow the scallop itself with a four-point curve.
      const prev=rim.get(i).find(v=>v!==j), next=rim.get(j).find(v=>v!==i);
      for(let k=0;k<3;k++) {
        const start=p[i+k], end=p[j+k];
        const before=prev===undefined ? 2*start-end : p[prev+k];
        const after=next===undefined ? 2*end-start : p[next+k];
        p[3*id+k]+=(start+end-before-after)/16;
      }
      return id;
    }
    // Cubic Hermite midpoint, with the edge projected into the tangent plane at each end.
    const slope=k=>dx*n[k]+dy*n[k+1]+dz*n[k+2];
    const left=slope(i), right=slope(j);
    for(let k=0;k<3;k++) p[3*id+k]+=(right*n[j+k]-left*n[i+k])*.125;
    return id;
  }
  for(let i=0;i<indices.length;i+=3) {
    const a=indices[i], b=indices[i+1], c=indices[i+2];
    const ab=midpoint(a,b), bc=midpoint(b,c), ca=midpoint(c,a);
    if(ab<0 && bc<0 && ca<0) faces.push(a,b,c);
    else if(ab>=0 && bc>=0 && ca>=0) faces.push(a,ab,ca, ab,b,bc, ca,bc,c, ab,bc,ca);
    else if(ab>=0 && ca<0) split(a,b,c,ab,bc);
    else if(bc>=0 && ab<0) split(b,c,a,bc,ca);
    else split(c,a,b,ca,ab);
  }
  function split(a,b,c,ab,bc) {
    faces.push(a,ab,c);
    if(bc<0) faces.push(ab,b,c);
    else faces.push(ab,b,bc, ab,bc,c);
  }
  return [fields.map(a=>({...a,data:new Float32Array(a.data)})),new Uint16Array(faces)];
}
