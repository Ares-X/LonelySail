// A head or a hand takes long to carve, and the same man is met on several decks. Each is carved once, in his own space, and stamped wherever he sits.
import { MeshGeometry } from '../mesh-geometry.js';

const kept=new Map();

/** Carves a piece in short steps, unless it is done already. carve(mesh) is a generator; what it returns is kept as `mark`. */
export function* carving(name,carve) {
  if(!kept.has(name)){ const mesh=new MeshGeometry(); kept.set(name,{mesh,steps:carve(mesh)}); }
  const piece=kept.get(name);
  while(piece.steps){
    const {done,value}=piece.steps.next();
    if(done){
      piece.steps=null; piece.mark=value;
      for(const key of ['p','n','c','m','cut'])piece.mesh[key]=Float32Array.from(piece.mesh[key]);
    }
    yield;
  }
  return piece;
}
/** Runs a generator to its end at once and returns what it returns. */
export function finish(steps) {
  let step;
  do step=steps.next(); while(!step.done);
  return step.value;
}
/** The finished piece. */
export const cast=(name,carve)=>finish(carving(name,carve));

/** Works through generators a little at a time while the voyage has nothing better to do, so that nobody waits for a face. */
export function rehearse(works) {
  const next=deadline=>{
    const end=performance.now()+(deadline && !deadline.didTimeout ? Math.min(3,deadline.timeRemaining()) : 1);
    do if(works[0].next().done)works.shift(); while(works.length && performance.now()<end);
    if(works.length)later();
  };
  const later=()=>window.requestIdleCallback ? window.requestIdleCallback(next,{timeout:200}) : setTimeout(next,16);
  later();
}

const upright=[[1,0,0],[0,1,0],[0,0,1]];
/** Lays a piece into a mesh at a place, along three axes. Left-handed axes make a left hand of a right one. */
export function stamp(mesh,{mesh:{p,n,c,m,cut}},[x,y,z],[u,v,w]=upright) {
  const over=u[0]*(v[1]*w[2]-v[2]*w[1])+u[1]*(v[2]*w[0]-v[0]*w[2])+u[2]*(v[0]*w[1]-v[1]*w[0])<0;
  for(let i=0;i<m.length;i++){
    const at=over ? i-i%3+[0,2,1][i%3] : i, k=3*at, a=p[k],b=p[k+1],d=p[k+2], e=n[k],f=n[k+1],g=n[k+2];
    mesh.p.push(x+u[0]*a+v[0]*b+w[0]*d,y+u[1]*a+v[1]*b+w[1]*d,z+u[2]*a+v[2]*b+w[2]*d);
    mesh.n.push(u[0]*e+v[0]*f+w[0]*g,u[1]*e+v[1]*f+w[1]*g,u[2]*e+v[2]*f+w[2]*g);
    mesh.c.push(c[k],c[k+1],c[k+2]); mesh.m.push(m[at]); mesh.cut.push(cut[2*at],cut[2*at+1]);
  }
}
