// Plane-wave boundary conditions on the incoming edge and the two open sides.
// Fast sweeping solves |grad phase| = k(depth); land is opaque to travel.
// Work is resumed by the coastal streamer's time budget, one row at a time.
function shoreWaveNumber(kDeep,depth){
  // The deep limit is exact offshore. Newton's method solves the finite-
  // depth dispersion relation k tanh(kh)=omega²/g without changing omega.
  if(kDeep*depth>10)return kDeep;
  let k=Math.max(kDeep,Math.sqrt(kDeep/depth));
  for(let i=0;i<4;i++){
    const th=Math.tanh(k*depth);
    k-=(k*th-kDeep)/(th+k*depth*(1-th*th));
  }
  return k;
}

// First arrivals in radians over the sampled bed. A positive depth is wet.
// The output channels are phase excess, shoaling gain and transported cap.
function* solveShoreField(depth,n,step,kDeep,output){
  const count=n*n;
  const kCell=new Float32Array(count),arrival=new Float64Array(count);
  const direct=new Float32Array(count),cap=new Float32Array(count);
  arrival.fill(Infinity);
  for(let j=0;j<n;j++){
    let transmission=1;
    for(let i=0;i<n;i++){
      const q=j*n+i;
      if(depth[q]>0){
        kCell[q]=shoreWaveNumber(kDeep,Math.max(.55,depth[q]))*step;
        if(!i || !j || j===n-1)arrival[q]=i*step*kDeep;
      }
      // A headland removes the direct beam. Oblique energy can still
      // arrive around its flanks along the paths solved below.
      transmission=Math.min(transmission,.30+.70*smooth(.1,3.5,depth[q]));
      direct[q]=transmission;
    }
    yield;
  }
  // Use the upwind root of (t-a)^2+(t-b)^2 = (k*step)^2 when both
  // neighbours contribute. The one-sided root also works by a vertical cliff.
  for(let cycle=0;cycle<8;cycle++){
    let changed=false;
    for(const sx of [1,-1])for(const sz of [1,-1]){
      for(let row=1;row<n-1;row++){
        const j=sz>0?row:n-1-row;
        for(let col=1;col<n;col++){
          const i=sx>0?col:n-col,q=j*n+i,f=kCell[q];
          if(!f)continue;
          const a=Math.min(arrival[q-1],i+1<n?arrival[q+1]:Infinity);
          const b=Math.min(arrival[q-n],arrival[q+n]),lo=Math.min(a,b);
          if(!Number.isFinite(lo))continue;
          const delta=Math.abs(a-b);
          const t=delta>=f?lo+f:.5*(a+b+Math.sqrt(2*f*f-delta*delta));
          if(t<arrival[q]-1e-7){arrival[q]=t;changed=true;}
        }
        yield;
      }
    }
    if(!changed)break;
  }
  // Transport the breaker cap from earlier arrivals. Across a uniform
  // sandbar it can only fall. In a cove actual lateral inflow can refill it.
  const order=Uint16Array.from({length:count},(_,i)=>i);
  order.sort((a,b)=>arrival[a]-arrival[b]);
  for(let h=0;h<count;h++){
    const q=order[h],i=q%n,j=Math.floor(q/n),d=depth[q],t=arrival[q],p=4*q;
    if(Number.isFinite(t)){
      const left=i?arrival[q-1]:Infinity,right=i+1<n?arrival[q+1]:Infinity;
      const up=j?arrival[q-n]:Infinity,down=j+1<n?arrival[q+n]:Infinity;
      const ax=left<=right?q-1:q+1,az=up<=down?q-n:q+n;
      const wx=Math.max(0,t-Math.min(left,right)),wz=Math.max(0,t-Math.min(up,down));
      const incoming=!i || !j || j===n-1 || !(wx+wz)?32:
        ((wx?wx*cap[ax]:0)+(wz?wz*cap[az]:0))/(wx+wz);
      cap[q]=Math.min(incoming,.42*d);
      const k=kCell[q]/step,kd=k*Math.max(.55,d);
      const group=kd>8?1:1+2*kd/Math.sinh(2*kd);
      output[p]=Math.max(0,t-i*step*kDeep);
      output[p+1]=clamp(Math.sqrt(k/(kDeep*group)),.75,1.6)*direct[q];
      output[p+2]=cap[q];
    }
    if((h&127)===127)yield;
  }
  // Beneath the first dry texel retain the nearest wet phase for bilinear
  // interpolation at the waterline. Its zero cap extinguishes the wave.
  for(let j=0;j<n;j++){
    for(let i=0;i<n;i++){
      const q=j*n+i;
      if(Number.isFinite(arrival[q]))continue;
      let sum=0,neighbors=0;
      for(let z=Math.max(0,j-1);z<=Math.min(n-1,j+1);z++)
        for(let x=Math.max(0,i-1);x<=Math.min(n-1,i+1);x++){
          const near=z*n+x;
          if(Number.isFinite(arrival[near])){sum+=output[4*near];neighbors++;}
        }
      if(neighbors)output[4*q]=sum/neighbors;
    }
    yield;
  }
}

const ShorePropagation={
  sites:[], jobs:[], texture:null, data:null, sample:new Float64Array(4),
  uniforms:new Float32Array(4*SHORE_RAY_LAYERS), originX:NaN, originZ:NaN,
  minX:Infinity,maxX:-Infinity,minZ:Infinity,maxZ:-Infinity,
  waveNumber:shoreWaveNumber,
  queue(I,layer,bed,bedSize,bedSpan){
    if(!this.texture){
      this.data=new Float32Array(4*SHORE_RAY_SIZE**2*SHORE_RAY_LAYERS);
      const old=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
      this.texture=gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture);
      gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA16F,SHORE_RAY_SIZE,SHORE_RAY_SIZE,SHORE_RAY_LAYERS);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY,old);
    }
    const site={x:I.x,z:I.z,span:2.4*I.R,ready:false,start:0};
    this.sites[layer]=site;this.originX=NaN;
    this.jobs.push(this.bake(site,layer,bed,bedSize,bedSpan));
    scheduleCoastWork();
  },
  step(){
    if(this.jobs[0].next().done)this.jobs.shift();
  },
  *bake(site,layer,bed,bedSize,bedSpan){
    const n=SHORE_RAY_SIZE,count=n*n,dx=Waves.dir[0][0],dz=Waves.dir[0][1];
    const kDeep=Waves.k[0],step=site.span/n;
    const depth=new Float32Array(count);
    const output=this.data.subarray(4*layer*count,4*(layer+1)*count);
    for(let j=0;j<n;j++){
      for(let i=0;i<n;i++){
        const q=j*n+i,along=(i+.5-n*.5)*step,across=(j+.5-n*.5)*step;
        const u=clamp(((dx*along+dz*across)/bedSpan+.5)*bedSize-.5,0,bedSize-1);
        const v=clamp(((dz*along-dx*across)/bedSpan+.5)*bedSize-.5,0,bedSize-1);
        const bx=Math.min(Math.floor(u),bedSize-2),bz=Math.min(Math.floor(v),bedSize-2);
        const p=bz*bedSize+bx;
        depth[q]=-lerp(lerp(bed[p],bed[p+1],u-bx),lerp(bed[p+bedSize],bed[p+bedSize+1],u-bx),v-bz);
      }
      yield;
    }
    yield* solveShoreField(depth,n,step,kDeep,output);
    const previous=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,layer,n,n,1,gl.RGBA,gl.FLOAT,output);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,previous);
    site.start=scenePresented?S.simT:-Infinity;site.ready=true;
  },
  locate(){
    if(this.originX===Waves.originX && this.originZ===Waves.originZ)return;
    this.originX=Waves.originX;this.originZ=Waves.originZ;
    this.minX=this.minZ=Infinity;this.maxX=this.maxZ=-Infinity;
    for(const site of this.sites){
      site.localX=Globe.dx(site.x-this.originX);site.localZ=site.z-this.originZ;
      const radius=.67*site.span;
      this.minX=Math.min(this.minX,site.localX-radius);this.maxX=Math.max(this.maxX,site.localX+radius);
      this.minZ=Math.min(this.minZ,site.localZ-radius);this.maxZ=Math.max(this.maxZ,site.localZ+radius);
    }
  },
  bind(P){
    if(!P.u.uShoreTravel)return;
    this.locate();
    for(let i=0;i<this.sites.length;i++){
      const s=this.sites[i],p=4*i;
      this.uniforms[p]=s.localX;this.uniforms[p+1]=s.localZ;this.uniforms[p+2]=1/s.span;
      this.uniforms[p+3]=s.ready?smooth(0,1,S.simT-s.start):0;
    }
    gl.activeTexture(gl.TEXTURE14);gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture);gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(P.u.uShoreTravel,14);gl.uniform4fv(P.u.uShoreRays,this.uniforms);
  },
  at(x,z,out){
    this.locate();
    if(x<this.minX || x>this.maxX || z<this.minZ || z>this.maxZ)return false;
    const [dx,dz]=Waves.dir[0],n=SHORE_RAY_SIZE;
    for(let layer=0;layer<this.sites.length;layer++){
      const s=this.sites[layer];
      if(!s.ready)continue;
      const lx=(x-s.localX)/s.span,lz=(z-s.localZ)/s.span;
      const u=dx*lx+dz*lz+.5,v=dz*lx-dx*lz+.5;
      const edge=Math.min(u,v,1-u,1-v);
      if(edge<=.035)continue;
      const px=u*n-.5,pz=v*n-.5,ix=Math.floor(px),iz=Math.floor(pz);
      const p=4*((layer*n+iz)*n+ix),row=4*n;
      for(let c=0;c<3;c++)out[c]=lerp(lerp(this.data[p+c],this.data[p+c+4],px-ix),
        lerp(this.data[p+c+row],this.data[p+c+row+4],px-ix),pz-iz);
      out[3]=smooth(.035,.19,edge)*smooth(0,1,S.simT-s.start);
      return true;
    }
    return false;
  },
  correction(x,z){
    const v=this.sample;
    if(!this.at(x,z,v))return 0;
    const [dx,dz]=Waves.dir[0],raw=Waves.A[0],shape=Waves.shape[0]*Waves.nearBound[0];
    const phase=Waves.k[0]*(dx*x+dz*z)+Waves.ph[0];
    const next=phase+v[0]*v[3],a=lerp(raw,Math.min(raw*v[1],v[2]),v[3]);
    const s=Math.sin(phase),c=Math.cos(phase),sn=Math.sin(next),cn=Math.cos(next);
    return a*(sn+shape*(.82*(sn*sn-cn*cn)-1.36*sn*cn))-
      raw*(s+shape*(.82*(s*s-c*c)-1.36*s*c));
  }
};
