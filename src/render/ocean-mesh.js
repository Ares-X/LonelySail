import { NW } from '../shaders/sky.js';
import { Waves } from '../world/waves.js';
import { HullWater } from '../world/hull-water.js';
import { TAU, angWrap, smooth } from '../core/math.js';
import { destroyAfterSubmit, draw, makeMesh, setU } from './gpu.js';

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
  const mesh=makeMesh([{loc:0,size:3,data:vertices}],indices);
  mesh.vertexCount=vertexCount;
  const visibleEnds=new Int32Array(OCEAN_WEDGES);
  const lengths=new Int32Array(OCEAN_WEDGES+1),starts=new Int32Array(OCEAN_WEDGES+1);
  mesh.draw=(P,state,cx,cz,camera)=>{
    // The fine grid goes first: it hides the open mesh sunk beneath it (ocean.vert.wgsl).
    setU(P,'uSeaCentre',[cx,cz,Math.max(.034,TAU/sectors)]);
    drawHullGrid(P,state);
    setU(P,'uCenter',[cx,cz]);
    let n=1;
    starts[0]=0; lengths[0]=mesh.count;
    if(camera && oceanVisibleEnds(camera,cx,cz,radii,cos,sin,nearRing,wedgeWidth,wedgeSize,visibleEnds)){
      // Adjacent wedges that are visible to the horizon remain one draw.
      lengths[0]=nearSize;
      for(let w=0;w<OCEAN_WEDGES;w++){
        if(!visibleEnds[w])continue;
        const begin=nearSize+w*wedgeSize;
        if(starts[n-1]+lengths[n-1]===begin)lengths[n-1]+=visibleEnds[w];
        else{starts[n]=begin;lengths[n++]=visibleEnds[w];}
      }
    }
    for(let i=0;i<n;i++)draw(P,mesh,state,starts[i],lengths[i]);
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
