// One normalized anatomical contract for native fish shapes. X is across,
// +Y is dorsal and +Z faces forward. The drawing transform applies the real
// specimen length once; no recipe changes the catalogue's gameplay shape.
export function sampleFishSection(rows,z){
  const ascending=rows[1][0]>rows[0][0];
  let i=1;
  while(i<rows.length-1 && (ascending?z>rows[i][0]:z<rows[i][0]))i++;
  const a=rows[i-1],b=rows[i],t=Math.max(0,Math.min(1,(z-a[0])/(b[0]-a[0])));
  return a.map((v,j)=>v+(b[j]-v)*t);
}

export function buildFishSkeleton(recipe,near){
  const lod=recipe.lods[near?0:1];
  const sections=lod.keep?recipe.sections.filter((_,i,rows)=>lod.keep(i,rows.length)):recipe.sections;
  // Each topology emits the named centers and fin seats as actual vertices
  // in its own hull/membranes. The anatomy is shared; not every tail is a fan.
  return {sections,sectionOriginZ:recipe.sectionOriginZ,anchors:recipe.anchors,fins:recipe.fins,tail:recipe.tail,lod};
}
