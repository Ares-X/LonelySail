/* ---------- Breaking wave surface sheets ---------- */
const breakerLips = {
  mesh: null, program: null, spray: null, count: 0,
  crest: new Float32Array(BREAKER_LIMIT*4),
  motion: new Float32Array(BREAKER_LIMIT*4),
  center: [0,0],
  init() {
    const vertices=[], indices=[], stride=BREAKER_ROWS+1;
    for (let i=0;i<=BREAKER_RIBS;i++) {
      for (let j=0;j<=BREAKER_ROWS;j++) vertices.push(i/BREAKER_RIBS,j/BREAKER_ROWS);
    }
    for (let i=0;i<BREAKER_RIBS;i++) {
      for (let j=0;j<BREAKER_ROWS;j++) {
        const a=i*stride+j, b=a+stride;
        indices.push(a,b,a+1,a+1,b,b+1);
      }
    }
    this.mesh=makeVAO([{loc:0,size:2,data:new Float32Array(vertices)}],new Uint16Array(indices));
    this.program=sceneProgram(VS_BREAKER_LIP,FS_BREAKER_LIP,'breaking wave lips');
    this.spray=sceneProgram(VS_BREAKER_SPRAY,FS_SPINDRIFT,'released crest droplets');
  },
  draw(w, oceanX, oceanZ) {
    this.count=0;
    if (!BreakerEvents.enabled || RT.w<700 || RT.profile?.sectors<192) return;
    BreakerEvents.collect(w,S.simT);
    if (!BreakerEvents.count) return;
    let count=0;
    for (let i=0;i<BreakerEvents.count;i++) {
      const event=BreakerEvents.events[i];
      BreakerEvents.section(event,.5,S.simT,this.center);
      const x=this.center[0]-Waves.originX, z=this.center[1]-Waves.originZ;
      const range=Math.hypot(x-Cam.pos[0],z-Cam.pos[2]);
      const visible=event.strength*smooth(9,19,range)*(1-smooth(108,129,range));
      if (visible<.02 || !inView(Cam.vp,x,z,event.halfSpan+6,12)) continue;
      const n=count++*4;
      // The shader bends sections independently around the uncurved centre.
      const meander=.58*Math.sin(TAU*(.5+event.seed));
      this.crest[n]=x-event.dx*meander; this.crest[n+1]=z-event.dz*meander;
      this.crest[n+2]=event.halfSpan; this.crest[n+3]=S.simT-event.born;
      this.motion[n]=event.dx; this.motion[n+1]=event.dz;
      this.motion[n+2]=visible; this.motion[n+3]=event.seed;
    }
    if (!count) return;
    this.count=count;
    const p=this.program;
    this.bindEvents(p);
    setU(p,'uOceanCenter',[oceanX,oceanZ]);
    setU(p,'uGridPitch',[TAU/(RT.profile?.sectors || 320),RT.profile?.farSpacing || .034]);
    setU(p,'uCamPos',Cam.pos); setU(p,'uWaterCol',w.water); setU(p,'uSSSCol',w.sss);
    setU(p,'uSunDir',Sky.sunDir); setU(p,'uSunCol',Sky.sunCol); setU(p,'uSkyCol',Sky.ambTop);
    setU(p,'uFogCol',Sky.fogCol); setU(p,'uFogDen',w.fog);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES,6*BREAKER_RIBS*BREAKER_ROWS,gl.UNSIGNED_SHORT,0,count);
    gl.disable(gl.BLEND);
  },
  bindEvents(p) {
    gl.useProgram(p.p); Waves.bind(p);
    setU(p,'uVP',Cam.vp);
    setU(p,'uCrestSpeed',Waves.om[SWELL_BANDS]/Waves.k[SWELL_BANDS]);
    gl.uniform4fv(p.u.uCrest,this.crest,0,this.count*4);
    gl.uniform4fv(p.u.uMotion,this.motion,0,this.count*4);
  },
  drawSpray(w) {
    if (!this.count) return;
    const p=this.spray;
    this.bindEvents(p);
    setU(p,'uWind',[Math.sin(Waves.windAng)*w.wind,Math.cos(Waves.windAng)*w.wind]);
    setU(p,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov)); setU(p,'uAspect',RT.w/RT.h);
    setU(p,'uTint',add3(scale3(Sky.ambTop,2.25),scale3(add3(Sky.sunCol,Sky.moonCol),.60)));
    gl.uniform1i(p.u.uCloudNoise,7);
    gl.bindVertexArray(emptyVAO);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.POINTS,0,32,this.count);
    gl.disable(gl.BLEND);
  }
};
if (BreakerEvents.enabled) breakerLips.init();
