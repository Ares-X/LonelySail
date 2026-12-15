import { M4 } from '../core/math.js';

// One fixed lip vertex or a choice of two authored lip vertices. A posed
// mesh passes its live position buffer; a static mesh keeps only the marked
// values, rounded once like its uploaded Float32 positions.
export function retainFishMouth(geometryPositions,vertices) {
  const positions=new Float32Array(vertices.length*3);
  for(const [i,vertex] of vertices.entries()){
    for(let axis=0;axis<3;axis++)positions[i*3+axis]=geometryPositions[vertex*3+axis];
  }
  return {positions,vertices:vertices.map((_,slot)=>slot),head:fishHead(geometryPositions)};
}

// Use the marked vertex in the actual draw data, post-deform for a live mesh.
// The draw matrix already applies length; reading a slot never poses the fish.
export function readFishSurfacePoint(positions,vertex,model,out=[0,0,0]) {
  const i=vertex*3;
  out[0]=positions[i];out[1]=positions[i+1];out[2]=positions[i+2];
  return M4.xform(model,out,out);
}

// Keep only the outer bounds of short slices of the head. Build these once,
// while positions are available. The mouth is on the rigid side of the stroke.
export function fishHead(p) {
  const slices=[];
  for(let i=0;i<p.length;i+=3){
    const z=p[i+2];
    if(z<.18)continue;
    const x=p[i],y=p[i+1],k=Math.floor(z*50);
    const b=slices[k]??={z,x0:x,x1:x,y0:y,y1:y};
    b.z=Math.max(z,b.z);
    b.x0=Math.min(b.x0,x);b.x1=Math.max(b.x1,x);
    b.y0=Math.min(b.y0,y);b.y1=Math.max(b.y1,y);
  }
  return slices.filter(Boolean).reverse();
}

// In the plane containing the leader and the fish's long axis, a taut line
// follows the convex outline from lip to cheek until it clears the animal.
export function leaderTurns({head,positions,vertices},model,slot,from,lip) {
  const length2=model[0]**2+model[1]**2+model[2]**2;
  const axis=k=>((from[0]-lip[0])*model[k]+(from[1]-lip[1])*model[k+1]+(from[2]-lip[2])*model[k+2])/length2;
  const back=-axis(8);
  if(back<=0)return [];
  const dx=axis(0),dy=axis(4),radial=Math.hypot(dx,dy);
  const x=radial?dx/radial:1,y=radial?dy/radial:0;
  const i=3*vertices[vertices.length===1?0:slot],mx=positions[i],my=positions[i+1],mz=positions[i+2];
  const path=[[0,0]];
  function add(d,r){
    while(path.length>1){
      const [u,v]=path.at(-2),[a,b]=path.at(-1);
      if((b-v)*(d-a)>(r-b)*(a-u))break;
      path.pop();
    }
    path.push([d,r]);
  }
  for(const b of head){
    const d=mz-b.z-.001;
    if(d>=back)break;
    const r=((x>0?b.x1:b.x0)-mx)*x+((y>0?b.y1:b.y0)-my)*y+.001;
    if(r>path.at(-1)[1])add(d,r);
  }
  add(back,radial);
  return path.slice(1,-1).map(([d,r])=>M4.xform(model,[mx+r*x,my+r*y,mz-d]));
}
