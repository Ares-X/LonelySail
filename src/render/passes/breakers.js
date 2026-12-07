import { gl, parallelCompile } from '../context.js';
import { TAU, add3, scale3, smooth } from '../../core/math.js';
import { makeVAO, sceneProgram, setU } from '../webgl.js';
import { SWELL_BANDS } from '../../shaders/sky.js';
import { FS_SPINDRIFT } from '../../shaders/weather.js';
import { BREAKER_LIMIT, BREAKER_RIBS, BREAKER_ROWS, BreakerEvents } from '../../world/breaker-events.js';
import { FS_BREAKER_LIP, VS_BREAKER_LIP, VS_BREAKER_SPRAY } from '../../shaders/breakers.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { emptyVAO } from '../scene-resources.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/simulation.js';
import { inView } from './surface-objects.js';
import { CampShore } from '../../camping/shore.js';

/* ---------- Breaking wave surface sheets ---------- */
const breakerLips = {
  mesh:null, program:null, spray:null, pending:null, count:0, lastVisible:0,
  crest: new Float32Array(BREAKER_LIMIT*4),
  motion: new Float32Array(BREAKER_LIMIT*4),
  center: [0,0],
  makeMesh() {
    const vertices=[], indices=[], stride=BREAKER_ROWS+1;
    for (let i=0;i<=BREAKER_RIBS;i++) {
      for (let j=0;j<=BREAKER_ROWS;j++) vertices.push(i/BREAKER_RIBS,j/BREAKER_ROWS);
    }
    // Both tiers share one vertex buffer. The medium index range skips every other rib and row.
    for (const step of [1,2]){
      for (let i=0;i<BREAKER_RIBS;i+=step) for (let j=0;j<BREAKER_ROWS;j+=step) {
        const a=i*stride+j, b=a+stride*step;
        indices.push(a,b,a+step,a+step,b,b+step);
      }
    }
    this.mesh=makeVAO([{loc:0,size:2,data:new Float32Array(vertices)}],new Uint16Array(indices));
    if(!this.mesh.vao || !this.mesh.ib || !this.mesh.bufs[0])throw Error('Incomplete breaker geometry');
  },
  ready() {
    if(this.mesh)return true;
    if(this.failed)return false;
    try {
      if(!this.pending){
        this.pending=[];
        this.program=sceneProgram(VS_BREAKER_LIP,FS_BREAKER_LIP,'breaking wave lips',this.pending);
        this.spray=sceneProgram(VS_BREAKER_SPRAY,FS_SPINDRIFT,'released crest droplets',this.pending);
      }
      if(parallelCompile && this.pending.some(link=>!gl.getProgramParameter(link.p,parallelCompile.COMPLETION_STATUS_KHR)))return false;
      for(const link of this.pending)link.finish();
      this.pending=null;this.makeMesh();
      return true;
    } catch(error){
      this.release();this.failed=true;console.warn('Wave lips unavailable',error);return false;
    }
  },
  release(){
    if(this.mesh){
      gl.deleteVertexArray(this.mesh.vao); gl.deleteBuffer(this.mesh.ib); gl.deleteBuffer(this.mesh.bufs[0]);
    }
    // Parallel compilation may still own attached shader objects on a quality change.
    if(this.pending)for(const {p} of this.pending)for(const shader of gl.getAttachedShaders(p) || [])gl.deleteShader(shader);
    if(this.program)gl.deleteProgram(this.program.p);
    if(this.spray)gl.deleteProgram(this.spray.p);
    this.mesh=this.program=this.spray=this.pending=null;
    this.count=0;
  },
  draw(w, oceanCenter, timer) {
    this.count=0;
    if (RT.profile.sectors<192 || RT.w<700 || CampShore.active) {
      if(this.program)this.release();
      return;
    }
    BreakerEvents.collect(w,S.simT);
    if (!BreakerEvents.count) {
      if(this.program && S.simT-this.lastVisible>25)this.release();
      return;
    }
    const medium=RT.profile.sectors<320;
    let count=0;
    for (let i=0;i<BreakerEvents.count;i++) {
      const event=BreakerEvents.events[i];
      if(medium && event.seed<.52)continue;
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
    if (!count) {
      if(this.program && S.simT-this.lastVisible>25)this.release();
      return;
    }
    this.lastVisible=S.simT;
    if(!this.ready())return;
    this.count=count;
    const p=this.program;
    timer?.begin('breakerLips');
    this.bindEvents(p);
    setU(p,'uOceanCenter',oceanCenter);
    setU(p,'uAngularPitch',TAU/RT.profile.sectors);
    setU(p,'uCamPos',Cam.pos); setU(p,'uWaterCol',w.water); setU(p,'uSSSCol',w.sss);
    setU(p,'uSunDir',Sky.sunDir); setU(p,'uSunCol',Sky.sunCol); setU(p,'uSkyCol',Sky.ambTop);
    setU(p,'uFogCol',Sky.fogCol); setU(p,'uFogDen',w.fog);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.bindVertexArray(this.mesh.vao);
    const full=6*BREAKER_RIBS*BREAKER_ROWS;
    gl.drawElementsInstanced(gl.TRIANGLES,medium?full/4:full,gl.UNSIGNED_SHORT,medium?2*full:0,count);
    gl.disable(gl.BLEND);
    timer?.end();
  },
  bindEvents(p) {
    gl.useProgram(p.p); Waves.bind(p);
    setU(p,'uVP',Cam.vp);
    setU(p,'uCrestSpeed',Waves.om[SWELL_BANDS]/Waves.k[SWELL_BANDS]);
    gl.uniform4fv(p.u.uCrest,this.crest,0,this.count*4);
    gl.uniform4fv(p.u.uMotion,this.motion,0,this.count*4);
  },
  drawSpray(w,timer) {
    if (!this.count) return;
    const p=this.spray;
    timer?.begin('breakerSpray');
    this.bindEvents(p);
    setU(p,'uWind',[Math.sin(Waves.windAng)*w.wind,Math.cos(Waves.windAng)*w.wind]);
    setU(p,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov)); setU(p,'uAspect',RT.w/RT.h);
    setU(p,'uTint',add3(scale3(Sky.ambTop,2.25),scale3(add3(Sky.sunCol,Sky.moonCol),.60)));
    gl.uniform1i(p.u.uCloudNoise,7);
    gl.bindVertexArray(emptyVAO);
    gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    const stride=RT.profile.sectors<320?2:1;
    setU(p,'uDropStride',stride);
    gl.drawArraysInstanced(gl.POINTS,0,32/stride,this.count);
    gl.disable(gl.BLEND);
    timer?.end();
  }
};

export { breakerLips };
