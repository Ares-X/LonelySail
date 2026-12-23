// Bake the shape into the existing vessel stream. The material number selects
// the shader's grain direction and wetting. All tints are in linear light.
export function addGeometry(mesh, geometry, tint, material) {
  const {position,normal,color,cut}=geometry.index ? geometry.toNonIndexed().attributes : geometry.attributes;
  const p=position.array, n=normal.array, c=color?.array;
  for(let i=0;i<p.length;i+=3){
    mesh.p.push(p[i],p[i+1],p[i+2]);
    mesh.n.push(n[i],n[i+1],n[i+2]);
    if(c)mesh.c.push(c[i]*tint[0],c[i+1]*tint[1],c[i+2]*tint[2]);
    else mesh.c.push(...tint);
    mesh.m.push(material);
  }
  if(cut){
    padCuts(mesh,mesh.count-p.length/3);
    for(const v of cut.array)mesh.cut.push(v);
  }
}

// Only aged timber and rope carry a cut. The vertices before `count` that have none read zeros.
export function padCuts(mesh, count=mesh.count) {
  mesh.cut ||= [];
  while(mesh.cut.length<2*count)mesh.cut.push(0);
}
