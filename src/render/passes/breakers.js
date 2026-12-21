import { inView, TAU, add3, scale3, smooth } from '../../core/math.js';
import { State, bindTexture, draw, drawPointInstances, makeMesh, setU } from '../gpu.js';
import { SWELL_BANDS } from '../../shaders/sky.js';
import { BREAKER_LIMIT, BREAKER_RIBS, BREAKER_ROWS, BreakerEvents } from '../../world/breaker-events.js';
import { Waves } from '../../world/waves.js';
import { Sky } from '../../world/sky.js';
import { PR } from '../programs.js';
import { cloudNoise } from '../static-targets.js';
import { RT } from '../targets.js';
import { Cam } from '../../voyage/camera.js';
import { S } from '../../voyage/state.js';
import { CampShore } from '../../voyage/aboard.js';

// One lattice of ribs and rows, in two tiers of the same vertex buffer: the medium index range skips every other rib and row.
function lipMesh() {
  const vertices=[], indices=[], stride=BREAKER_ROWS+1;
  for (let i=0;i<=BREAKER_RIBS;i++) {
    for (let j=0;j<=BREAKER_ROWS;j++) vertices.push(i/BREAKER_RIBS,j/BREAKER_ROWS);
  }
  for (const step of [1,2]){
    for (let i=0;i<BREAKER_RIBS;i+=step) for (let j=0;j<BREAKER_ROWS;j+=step) {
      const a=i*stride+j, b=a+stride*step;
      indices.push(a,b,a+step,a+step,b,b+step);
    }
  }
  return makeMesh([{loc:0,size:2,data:new Float32Array(vertices)}],new Uint16Array(indices));
}
const lattice=lipMesh();

/* ---------- Breaking wave surface sheets ---------- */
const breakerLips = {
  count:0,
  crest: new Float32Array(BREAKER_LIMIT*4),
  motion: new Float32Array(BREAKER_LIMIT*4),
  center: [0,0],
  draw(w, oceanCenter, timer) {
    this.count=0;
    if (RT.profile.sectors<192 || RT.w<700 || CampShore.active) return;
    BreakerEvents.collect(w,S.simT);
    if (!BreakerEvents.count) return;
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
    if (!count) return;
    this.count=count;
    const p=PR.breakerLips;
    timer?.begin('breakerLips');
    this.bindEvents(p);
    setU(p,'uOceanCenter',oceanCenter);
    setU(p,'uAngularPitch',TAU/RT.profile.sectors);
    setU(p,'uCamPos',Cam.pos); setU(p,'uWaterCol',w.water); setU(p,'uSSSCol',w.sss);
    setU(p,'uSunDir',Sky.sunDir); setU(p,'uSunCol',Sky.sunCol); setU(p,'uSkyCol',Sky.ambTop); setU(p,'uNight',Sky.night);
    setU(p,'uFogCol',Sky.fogCol); setU(p,'uFogDen',w.fog);
    const full=6*BREAKER_RIBS*BREAKER_ROWS;
    draw(p,lattice,State.blended,medium?full:0,medium?full/4:full,count);
    timer?.end();
  },
  bindEvents(p) {
    Waves.bind(p);
    setU(p,'uVP',Cam.vp);
    setU(p,'uCrestSpeed',Waves.om[SWELL_BANDS]/Waves.k[SWELL_BANDS]);
    setU(p,'uCrest',this.crest); setU(p,'uMotion',this.motion);
  },
  drawSpray(w,timer) {
    if (!this.count) return;
    const p=PR.breakerSpray;
    timer?.begin('breakerSpray');
    this.bindEvents(p);
    setU(p,'uWind',[Math.sin(Waves.windAng)*w.wind,Math.cos(Waves.windAng)*w.wind]);
    setU(p,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov)); setU(p,'uAspect',RT.w/RT.h);
    setU(p,'uTint',add3(scale3(Sky.ambTop,2.25),scale3(add3(Sky.sunCol,Sky.moonCol),.60)));
    bindTexture(p,'uCloudNoise',cloudNoise);
    const stride=RT.profile.sectors<320?2:1;
    setU(p,'uDropStride',stride);
    drawPointInstances(p,State.blended,32/stride,this.count);
    timer?.end();
  }
};

export { breakerLips };
