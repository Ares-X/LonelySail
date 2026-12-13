import { TAU, add3, cross3, dot3, norm3, scale3 } from '../core/math.js';
import { pearlCordMaterial } from './materials.js';

export class MeshGeometry {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; }
  tri(a, b, c, col, mat, nrm) {
    const n = nrm || norm3(cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const smooth = Array.isArray(n[0]), shaded = Array.isArray(col[0]);
    for (let i=0;i<3;i++) {
      const point=i===0?a:i===1?b:c, normal=smooth?n[i]:n, color=shaded?col[i]:col;
      this.p.push(point[0],point[1],point[2]);
      this.n.push(normal[0],normal[1],normal[2]);
      this.c.push(color[0],color[1],color[2]);
      this.m.push(mat);
    }
  }
  quad(a, b, c, d, col, mat) { this.tri(a, b, c, col, mat); this.tri(a, c, d, col, mat); }
  // grid of points P[i][j] with colours C[i][j]; smooth normals
  grid(P, C, mat, flip) {
    const rows = this.gridRows(P, C, mat, flip);
    while (!rows.next().done) { /* finish all rows for a synchronous mesh */ }
  }
  *gridRows(P, C, mat, flip) {
    const ni = P.length, nj = P[0].length;
    // Full rings repeat their first point for the colour/UV seam. Share only the
    // normal sums at those edges; separate patches (e.g. plank faces) stay sharp.
    const coincident = (a,b) => Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]),Math.abs(a[2]-b[2])) < 1e-8;
    const wrapI = ni > 3 && P[0].every((v,j) => coincident(v,P[ni-1][j]));
    const wrapJ = nj > 3 && P.every(row => coincident(row[0],row[nj-1]));
    const N = P.map(row => {
      const sums = row.map(() => [0,0,0]);
      if (wrapJ) sums[nj-1] = sums[0];
      return sums;
    });
    if (wrapI) N[ni-1] = N[0];
    const addFace = (a,b,c,na,nb,nc) => {
      const face = cross3([b[0]-a[0],b[1]-a[1],b[2]-a[2]], [c[0]-a[0],c[1]-a[1],c[2]-a[2]]);
      for (const sum of [na,nb,nc]) {
        sum[0] += face[0]; sum[1] += face[1]; sum[2] += face[2];
      }
    };
    for (let i = 0; i < ni - 1; i++) {
      yield;
      for (let j = 0; j < nj - 1; j++) {
        const a=P[i][j], b=P[i+1][j], c=P[i+1][j+1], d=P[i][j+1];
        const na=N[i][j], nb=N[i+1][j], nc=N[i+1][j+1], nd=N[i][j+1];
        addFace(a,b,c,na,nb,nc);
        addFace(a,c,d,na,nc,nd);
      }
    }
    const sign = flip ? -1 : 1;
    for (let i = 0; i < ni; i++) {
      yield;
      N[i] = N[i].map(sum => {
        const length = Math.hypot(...sum);
        return length ? scale3(sum,sign/length) : [0,sign,0];
      });
    }
    // A mesh with explicit patch topology can write its own index order after the same normal accumulation.
    if (this.writeIndexedGrid) return yield* this.writeIndexedGrid(P, N, C, mat, flip);
    for (let i = 0; i < ni - 1; i++) {
      yield;
      for (let j = 0; j < nj - 1; j++) {
        const a=P[i][j], b=P[i+1][j], c=P[i+1][j+1], d=P[i][j+1];
        const ca=C[i][j], cb=C[i+1][j], cc=C[i+1][j+1], cd=C[i][j+1];
        const na=N[i][j], nb=N[i+1][j], nc=N[i+1][j+1], nd=N[i][j+1];
        if (flip) {
          this.tri(a,c,b,[ca,cc,cb],mat,[na,nc,nb]);
          this.tri(a,d,c,[ca,cd,cc],mat,[na,nd,nc]);
        } else {
          this.tri(a,b,c,[ca,cb,cc],mat,[na,nb,nc]);
          this.tri(a,c,d,[ca,cc,cd],mat,[na,nc,nd]);
        }
      }
    }
  }
  box(x0, y0, z0, x1, y1, z1, col, mat) {
    const v = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
    this.quad(v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1), col, mat); this.quad(v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0), col, mat);
    this.quad(v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0), col, mat); this.quad(v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1), col, mat);
    this.quad(v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0), col, mat); this.quad(v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1), col, mat);
  }
  cyl(a, b, r0, r1, seg, col, mat, capped = false) {
    const ax = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const t = norm3(cross3(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), u = cross3(ax, t);
    const cord=mat===pearlCordMaterial, turns=cord ? Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/(4*r0) : 0;
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * TAU, a1 = (i + 1) / seg * TAU;
      const d0 = add3(scale3(t, Math.cos(a0)), scale3(u, Math.sin(a0))), d1 = add3(scale3(t, Math.cos(a1)), scale3(u, Math.sin(a1)));
      const p00 = add3(a, scale3(d0, r0)), p01 = add3(a, scale3(d1, r0)), p10 = add3(b, scale3(d0, r1)), p11 = add3(b, scale3(d1, r1));
      const first=cord ? [[i/seg,0,col[0]],[(i+1)/seg,0,col[0]],[(i+1)/seg,turns,col[0]]] : col;
      const second=cord ? [first[0],first[2],[i/seg,turns,col[0]]] : col;
      this.tri(p00,p01,p11,first,mat,[d0,d1,d1]); this.tri(p00,p11,p10,second,mat,[d0,d1,d0]);
      if (capped) {
        this.tri(a,p01,p00,col,mat,scale3(ax,-1));
        this.tri(b,p10,p11,col,mat,ax);
      }
    }
  }
  cord(points, radius, tone, sides=6) {
    // Transport one cross-section along the rope so bends share vertices and yarn phase.
    let lastRing, lastAxis, turns=0;
    const delta=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
    for(let i=0;i<points.length;i++){
      const p=points[i], before=points[Math.max(0,i-1)], after=points[Math.min(points.length-1,i+1)];
      const tangent=norm3(delta(after,before));
      const seed=lastAxis || (Math.abs(tangent[1])<.9?[0,1,0]:[1,0,0]);
      const axis=norm3(delta(seed,scale3(tangent,dot3(seed,tangent)))), across=cross3(tangent,axis);
      const ring=[];
      turns+=Math.hypot(...delta(p,before))/(4*radius);
      for(let k=0;k<=sides;k++){
        const a=TAU*k/sides, n=add3(scale3(axis,Math.cos(a)),scale3(across,Math.sin(a)));
        ring.push({p:add3(p,scale3(n,radius)),n,uv:[k/sides,turns,tone]});
      }
      if(lastRing) for(let k=0;k<sides;k++){
        const a=lastRing[k],b=lastRing[k+1],c=ring[k+1],d=ring[k];
        this.tri(a.p,b.p,c.p,[a.uv,b.uv,c.uv],pearlCordMaterial,[a.n,b.n,c.n]);
        this.tri(a.p,c.p,d.p,[a.uv,c.uv,d.uv],pearlCordMaterial,[a.n,c.n,d.n]);
      }
      lastRing=ring; lastAxis=axis;
    }
  }
  stay(...segment) {
    (this.stays ||= []).push(segment);
  }
  get count() { return this.m.length; }
  appendStayTriangles() {
    for (const segment of this.stays || []) this.cyl(...segment);
  }
}
