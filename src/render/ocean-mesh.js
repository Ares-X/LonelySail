import { Waves } from '../world/waves.js';
import { HullWater } from '../world/hull-water.js';
import { TAU, smooth } from '../core/math.js';
import { destroyAfterSubmit, draw, makeMesh, setU } from './gpu.js';

/* ---------------- Ocean mesh ---------------- */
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
  for(let j=0;j<sectors;j++){
    indices[k++]=0;indices[k++]=1+(j+1)%sectors;indices[k++]=1+j;
  }
  for(let i=1;i<radii.length-1;i++){
    const a0=1+(i-1)*sectors, a1=a0+sectors;
    for(let j=0;j<sectors;j++){
      const next=(j+1)%sectors;
      indices[k++]=a0+j; indices[k++]=a0+next; indices[k++]=a1+j;
      indices[k++]=a0+next; indices[k++]=a1+next; indices[k++]=a1+j;
    }
  }
  const mesh=makeMesh([{loc:0,size:3,data:vertices}],indices);
  mesh.vertexCount=vertexCount;
  mesh.draw=(P,state,cx,cz)=>{
    // The fine grid goes first: it hides the open mesh sunk beneath it (ocean.vert.wgsl).
    setU(P,'uSeaCentre',[cx,cz,Math.max(.034,TAU/sectors)]);
    drawHullGrid(P,state);
    setU(P,'uCenter',[cx,cz]);
    draw(P,mesh,state);
  };
  return mesh;
}

// The sea around the hull, where the water it pushes is real geometry: ten centimetres a cell beside the hull,
// opening toward the rim of the window that water is solved in. Its vertices keep to a world grid as it follows.
const hullGrid={mesh:null,span:0};
function buildHullGrid(span, inner) {
  const axis=[0], rim=.7*span;
  let step=.1;
  while(axis.at(-1)<rim){
    if(axis.at(-1)>inner)step=Math.min(.4,step*1.035);
    axis.push(axis.at(-1)+step);
  }
  const scale=(rim-inner)/(axis.at(-1)-inner), half=axis.map(r=>r>inner ? inner+(r-inner)*scale : r);
  const line=[...half.slice(1).reverse().map(r=>-r),...half], n=line.length;
  const vertices=new Float32Array(3*n*n), indices=new Uint32Array(6*(n-1)*(n-1));
  let v=0,k=0;
  for(const z of line)for(const x of line){
    vertices[v++]=x; vertices[v++]=z; vertices[v++]=-smooth(.8,1,Math.max(Math.abs(x),Math.abs(z))/rim);
  }
  for(let i=0;i<n-1;i++)for(let j=0;j<n-1;j++){
    const a=i*n+j,c=a+n;
    indices[k++]=a;indices[k++]=c;indices[k++]=a+1; indices[k++]=a+1;indices[k++]=c;indices[k++]=c+1;
  }
  return makeMesh([{loc:0,size:3,data:vertices}],indices);
}
function drawHullGrid(P,state) {
  const {span,ship,at}=HullWater;
  if(!ship)return;
  if(hullGrid.span!==span){
    if(hullGrid.mesh){destroyAfterSubmit(hullGrid.mesh.buffers[0]);destroyAfterSubmit(hullGrid.mesh.index);}
    hullGrid.mesh=buildHullGrid(span,.78*ship.length+3);
    hullGrid.span=span;
  }
  // The finest cells stay centred on the hull itself, ahead of the middle of the window.
  const centre=[snap(at[0]-Waves.originX),snap(at[1]-Waves.originZ)];
  setU(P,'uFineGrid',[...centre,.7*span]);
  setU(P,'uCenter',centre);
  draw(P,hullGrid.mesh,state);
}
const snap=value=>Math.round(value/.4)*.4;

export { buildOcean };
