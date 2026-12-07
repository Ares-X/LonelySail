// The experiment covers the two departure ports and their charted headlands.
// Meshes stay in island-local metres; moving the floating origin only changes
// the transforms. The gameplay height function remains authoritative.
function buildHarbourGround(island) {
  const survey = island.bedrock && coastalSurvey(island,false);
  const cells = survey ? survey.cells / 2 : 96;
  const span = survey ? survey.span : 3.36 * island.R;
  const stride = cells + 1, spacing = span / cells, vertices = stride * stride;
  const positions = new Float32Array(vertices * 3), normals = new Float32Array(vertices * 3);
  const colors = new Float32Array(vertices * 3), indices = new Uint16Array(cells * cells * 6);
  for (let row = 0; row <= cells; row++) for (let col = 0; col <= cells; col++) {
    const x = (col - cells / 2) * spacing, z = (row - cells / 2) * spacing;
    const p = (row * stride + col) * 3;
    positions[p] = x;
    positions[p + 1] = islHeightJ(island,x,z);
    positions[p + 2] = z;
  }
  // Finite differences of those same soundings give a smooth shore normal.
  const rock = island.kind === 'needles' ? [.115,.12,.13] : [.29,.23,.17];
  const turf = [.105,.137,.063];
  for (let row = 0; row <= cells; row++) for (let col = 0; col <= cells; col++) {
    const v = row * stride + col, p = v * 3, h = positions[p + 1];
    const left = Math.max(0,col - 1), right = Math.min(cells,col + 1);
    const top = Math.max(0,row - 1), bottom = Math.min(cells,row + 1);
    const nx = (positions[(row*stride+left)*3+1] - positions[(row*stride+right)*3+1]) / ((right-left)*spacing);
    const nz = (positions[(top*stride+col)*3+1] - positions[(bottom*stride+col)*3+1]) / ((bottom-top)*spacing);
    const up = 1 / Math.hypot(nx,1,nz);
    normals[p]=nx*up; normals[p+1]=up; normals[p+2]=nz*up;
    const vegetation = island.kind === 'lighthouse' ? smooth(2,8,h)*smooth(.72,.96,up) : 0;
    for (let k=0;k<3;k++) colors[p+k]=lerp(rock[k],turf[k],vegetation);
    if (row === cells || col === cells) continue;
    const i = (row*cells+col)*6, b=v+1, c=v+stride, d=c+1;
    if (((row+col)&1) === 0) indices.set([v,c,d,v,d,b],i);
    else indices.set([v,c,b,b,c,d],i);
  }
  return {geometry:{positions,normals,colors,indices}};
}

// Port mesh data and collision fenders come from the same authored work. The
// native colour pass, its reflection and both Three renderers borrow this pose.
const harbourScenePorts = HARBOURS.map(port=>{
  const work=harbourWorks[port.id];
  const lamps=work.lamps.map(()=>[0,0,0]);
  return {key:port,name:port.name,port,work,mesh:work.mesh,model:M4.ident(),x:NaN,z:NaN,stamp:null,
    lamps,light:{lamp:lamps[0],secondLamp:[0,0,0,0]},rack:[]};
});

function visibleHarbourPort(object,eye,vp,stamp) {
  const {port,work,model}=object;
  const x=Globe.dx(port.x-Waves.originX)+work.x, z=port.z-Waves.originZ+work.z;
  if (Math.hypot(x-eye[0],z-eye[2])>1200 || (vp && !inView(vp,x,z,work.gangway+11,13))) return false;
  if (stamp!==object.stamp || x!==object.x || z!==object.z) {
    harbourModel(x,z,port.id==='home',model);
    for (const [i,local] of work.lamps.entries()) M4.xform(model,local,object.lamps[i]);
    object.stamp=stamp; object.x=x; object.z=z;
  }
  return true;
}
const harbourSceneIslands = useGameWebGL ? [] : Islands.landmarks
  .filter(island=>island.kind==='needles' || island.kind==='lighthouse')
  .map(island=>({island, objects:null, model:M4.ident()}));
const visibleHarbourObjects = [];

function candidateHarbourScene() {
  visibleHarbourObjects.length=0;
  for (const object of harbourScenePorts) {
    if (visibleHarbourPort(object,Cam.pos,null,S.simT)) visibleHarbourObjects.push(object);
  }
  for (const entry of harbourSceneIslands) {
    const {island,model}=entry;
    const x=Globe.dx(island.x-Waves.originX), z=island.z-Waves.originZ;
    if (Math.hypot(x-Cam.pos[0],z-Cam.pos[2])>2400) continue;
    if (!entry.objects) {
      entry.objects=[{model,mesh:buildHarbourGround(island)},{model,mesh:buildCapeScenery(island)}];
      if (island.light) {
        entry.tower={model:M4.ident(),mesh:buildLighthouse()};
        entry.objects.push(entry.tower);
      }
    }
    model[12]=x; model[14]=z;
    if (entry.tower) {
      const tower=entry.tower.model, light=island.light;
      tower[12]=x+light.lx; tower[13]=light.h; tower[14]=z+light.lz;
    }
    visibleHarbourObjects.push(...entry.objects);
  }
  return visibleHarbourObjects;
}
