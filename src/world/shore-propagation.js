/* ---------- A local straight-ray trial for the leading swell band ---------- */
const ShorePropagation={
  texture:null, data:null, sites:[], uniforms:new Float32Array(4*SHORE_RAY_LAYERS),
  sample:new Float32Array(4),
  // At fixed angular frequency, solve k*tanh(k*h)=kDeep. Shallow phase
  // speed then approaches sqrt(g*h) without imposing that speed offshore.
  waveNumber(kDeep,depth){
    let low=kDeep, high=Math.max(2*kDeep,4*Math.sqrt(kDeep/depth));
    for(let i=0;i<20;i++){
      const k=.5*(low+high);
      if(k*Math.tanh(k*depth)<kDeep)low=k;
      else high=k;
    }
    return .5*(low+high);
  },
  bake(I,layer,bed,size,bedSpan){
    if(!shorePropagationEnabled)return;
    if(!this.data)this.data=new Float32Array(4*SHORE_RAY_SIZE**2*SHORE_RAY_LAYERS);
    const [dx,dz]=Waves.dir[0], kDeep=Waves.k[0];
    const span=2.4*I.R;
    this.sites[layer]={x:I.x,z:I.z,span};
    const step=span/SHORE_RAY_SIZE;
    for(let j=0;j<SHORE_RAY_SIZE;j++){
      const across=(j+.5)*step-span*.5;
      let lag=0, previous=0, cap=512;
      for(let i=0;i<SHORE_RAY_SIZE;i++){
        const along=(i+.5)*step-span*.5;
        const x=dx*along+dz*across, z=dz*along-dx*across;
        const u=clamp((x/bedSpan+.5)*size-.5,0,size-1);
        const v=clamp((z/bedSpan+.5)*size-.5,0,size-1);
        const ix=Math.min(Math.floor(u),size-2), iz=Math.min(Math.floor(v),size-2);
        const at=iz*size+ix;
        // Use the same sampled terrain as the shore optics.
        const h=-lerp(lerp(bed[at],bed[at+1],u-ix),
                      lerp(bed[at+size],bed[at+size+1],u-ix),v-iz);
        const depth=Math.max(.7,h), k=this.waveNumber(kDeep,depth), kd=k*depth;
        const excess=k-kDeep;
        if(i)lag+=.5*(previous+excess)*step;
        previous=excess;
        const groupRatio=kd>8?1:1+2*kd/Math.sinh(2*kd);
        const shoaling=clamp(Math.sqrt(k/(kDeep*groupRatio)),.75,1.6);
        // Keep the minimum travel-path amplitude limit after a shallow bank.
        // .42 is a prototype breaker cap, not a universal wave-height law.
        cap=Math.min(cap,.42*Math.max(0,h));
        const p=4*((layer*SHORE_RAY_SIZE+j)*SHORE_RAY_SIZE+i);
        this.data[p]=lag; this.data[p+1]=shoaling; this.data[p+2]=cap;
      }
    }
  },
  upload(){
    if(!this.data)return;
    this.texture=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,gl.RGBA32F,SHORE_RAY_SIZE,SHORE_RAY_SIZE,SHORE_RAY_LAYERS);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,0,SHORE_RAY_SIZE,SHORE_RAY_SIZE,SHORE_RAY_LAYERS,
      gl.RGBA,gl.FLOAT,this.data);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY,null);
  },
  bind(P){
    if(!P.u.uShoreTravel)return;
    this.sites.forEach((site,i)=>{
      const p=4*i;
      this.uniforms[p]=Globe.dx(site.x-Waves.originX); this.uniforms[p+1]=site.z-Waves.originZ;
      this.uniforms[p+2]=site.span; this.uniforms[p+3]=+!!this.texture;
    });
    gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D_ARRAY,this.texture); gl.activeTexture(gl.TEXTURE0);
    gl.uniform1i(P.u.uShoreTravel,14); gl.uniform4fv(P.u.uShoreRays,this.uniforms);
  },
  at(x,z,out){
    const [dx,dz]=Waves.dir[0], size=SHORE_RAY_SIZE;
    for(let layer=0;layer<this.sites.length;layer++){
      const site=this.sites[layer];
      const lx=x-Globe.dx(site.x-Waves.originX), lz=z-(site.z-Waves.originZ);
      const u=(dx*lx+dz*lz)/site.span+.5, v=(dz*lx-dx*lz)/site.span+.5;
      const edge=Math.min(u,v,1-u,1-v);
      if(edge<=.035)continue;
      const sx=clamp(u*size-.5,0,size-1), sz=clamp(v*size-.5,0,size-1);
      const ix=Math.min(Math.floor(sx),size-2), iz=Math.min(Math.floor(sz),size-2);
      const at=4*((layer*size+iz)*size+ix), row=4*size;
      for(let c=0;c<3;c++)out[c]=lerp(lerp(this.data[at+c],this.data[at+c+4],sx-ix),
        lerp(this.data[at+c+row],this.data[at+c+row+4],sx-ix),sz-iz);
      out[3]=smooth(.035,.19,edge);
      return true;
    }
    return false;
  },
  correction(x,z){
    const v=this.sample;
    if(!this.at(x,z,v))return 0;
    const [dx,dz]=Waves.dir[0], raw=Waves.A[0], shape=Waves.shape[0]*Waves.nearBound[0];
    const phase=Waves.k[0]*(dx*x+dz*z)+Waves.ph[0];
    const next=phase+v[0]*v[3], a=lerp(raw,Math.min(raw*v[1],v[2]),v[3]);
    const s=Math.sin(phase), c=Math.cos(phase), sn=Math.sin(next), cn=Math.cos(next);
    return a*(sn+shape*(.82*(sn*sn-cn*cn)-1.36*sn*cn))
        - raw*(s+shape*(.82*(s*s-c*c)-1.36*s*c));
  }
};
