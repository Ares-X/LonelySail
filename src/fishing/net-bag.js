import { M4, TAU, add3, clamp, cross3, dot3, lerp, norm3, scale3 } from '../core/math.js';
import { vesselMesh } from '../vessels/vessel-mesh.js';
import { updateBuffer } from '../render/gpu.js';
import { S } from '../voyage/state.js';

const minus=(a,b)=>a.map((v,i)=>v-b[i]);
/* ---------------- the landing net ---------------- */
const AROUND=44, DOWN=13, RIM=[.34,.57];
const hoop=a=>[RIM[0]*Math.cos(a),.10,RIM[1]*Math.sin(a)];
/** A knotted bag on the hoop. It hangs from the rim, trails when it is moved and takes the shape of what lies in it. */
export class NetBag {
  constructor() {
    const n=(AROUND+1)*(DOWN+1), index=[], uv=new Float32Array(n*3);
    this.p=new Float32Array(n*3); this.n=new Float32Array(n*3);
    for(let j=0;j<=DOWN;j++)for(let i=0;i<=AROUND;i++){
      // The mesh pattern is laid out in metres of twine along the bag, not across the hole.
      const k=3*(j*(AROUND+1)+i), v=j/DOWN;
      uv[k]=i/AROUND*66; uv[k+1]=26*v; uv[k+2]=v;
      if(j<DOWN && i<AROUND){const a=j*(AROUND+1)+i,b=a+AROUND+1;index.push(a,b,b+1,a,b+1,a+1);}
    }
    this.mesh=vesselMesh([{loc:0,size:3,data:this.p},{loc:1,size:3,data:this.n},{loc:2,size:3,data:uv},
      {loc:3,size:1,data:new Float32Array(n).fill(5)}],new Uint16Array(index));
    this.swing=[0,0,0]; this.speed=[0,0,0]; this.last=null; this.stamp=null;
  }
  /** Follow the rim for a step. The bag lags behind and swings through. */
  step(rim,dt,wet) {
    if(!this.last || dt<=0 || Math.hypot(...minus(rim,this.last))>1){this.last=rim;this.swing.fill(0);this.speed.fill(0);return;}
    const moved=minus(rim,this.last); this.last=rim;
    const stiff=wet?16:52, damp=wet?6:3.6;
    for(let i=0;i<3;i++){
      this.swing[i]=clamp(this.swing[i]-moved[i]*(wet?1:.8),-.34,.34);
      this.speed[i]+=dt*(-stiff*this.swing[i]-damp*this.speed[i]);
      this.swing[i]+=dt*this.speed[i];
    }
  }
  /** Shape the bag in the hoop's own frame. `load` is {at,axis,half} of the fish in world space, or null. */
  shape(model,scale,load,wet) {
    if(this.stamp===S.simT && this.scale===scale && this.model?.every((v,i)=>v===model[i]))return this.mesh;
    this.stamp=S.simT; this.scale=scale; this.model=model.slice();
    const inv=M4.inv(model), toLocal=v=>scale3(M4.xdir(inv,v),1/scale);
    const down=toLocal([0,-1,0]), depth=wet?.30:.44;
    const hang=add3(scale3(down,depth),toLocal(this.swing));
    let centre,axes;
    if(load){
      centre=scale3(M4.xform(inv,load.at),1/scale);
      const f=norm3(toLocal(load.axis)), s=norm3(cross3(Math.abs(f[1])>.9?[1,0,0]:[0,1,0],f)), u=cross3(f,s);
      axes=[[f,load.half[2]/scale],[u,load.half[1]/scale],[s,load.half[0]/scale]];
    }
    const under=load ? add3(centre,scale3(down,Math.max(load.half[0],load.half[1])/scale*.9)) : hang;
    const bottom=load ? under : hang, {p,n}=this;
    for(let j=0;j<=DOWN;j++){
      const v=j/DOWN, keep=Math.sqrt(Math.max(0,1-v**2.3)), sink=1-(1-v)**1.55;
      for(let i=0;i<=AROUND;i++){
        const a=TAU*i/AROUND, rim=hoop(a), k=3*(j*(AROUND+1)+i);
        // Slack twine hangs in shallow scallops between the lashings.
        const slack=.012*Math.sin(Math.PI*v)*Math.cos(11*a+4*v);
        let q=[lerp(bottom[0],rim[0],keep)*(1+slack),lerp(rim[1],bottom[1],sink),lerp(bottom[2],rim[2],keep)*(1+slack)];
        q=add3(q,scale3(toLocal(this.swing),.45*Math.sin(Math.PI*v)*(load?.5:0)));
        if(load && j){
          const r=minus(q,centre), c=axes.map(([d,h])=>dot3(r,d)/h), m=Math.hypot(...c);
          if(m<1.05){
            const out=1.05/Math.max(m,.02);
            q=axes.reduce((sum,[d,h],x)=>add3(sum,scale3(d,c[x]*h*out)),centre);
          }
        }
        p[k]=q[0];p[k+1]=q[1];p[k+2]=q[2];
      }
    }
    for(let j=0;j<=DOWN;j++)for(let i=0;i<=AROUND;i++){
      const at=(r,c)=>{const k=3*(clamp(r,0,DOWN)*(AROUND+1)+(c+AROUND)%AROUND);return [p[k],p[k+1],p[k+2]];};
      const normal=norm3(cross3(minus(at(j,i+1),at(j,i-1)),minus(at(j+1,i),at(j-1,i)))), k=3*(j*(AROUND+1)+i);
      n[k]=normal[0];n[k+1]=normal[1];n[k+2]=normal[2];
    }
    updateBuffer(this.mesh.buffers[0],p); updateBuffer(this.mesh.buffers[1],n);
    return this.mesh;
  }
}
export { RIM as netRim, hoop as netHoop };
