/* ---------- render ---------- */
function drawFS() { gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3); }
function boatCommon(P, W, lanternPos) {
  setU(P,'uHorizonBias',Sky.horizonBias); setU(P,'uBolt',Storm.bolt);
  setU(P,'uSecondLamp',[0,0,0,0]);
  setU(P, 'uWaterCol',W.water); setU(P, 'uCloudBase', Sky.cloudBase); setU(P,'uPineDawn',Sky.pineDawn);
  setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uMoonDir', Sky.moonDir);
  setU(P, 'uCamPos', Cam.pos); setU(P, 'uCamXZ', [Cam.pos[0], Cam.pos[2]]); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uMoonCol', Sky.moonCol); setU(P, 'uAmbTop', Sky.ambTop); setU(P, 'uAmbBot', Sky.ambBot);
  setU(P, 'uFogCol', Sky.fogCol); setU(P, 'uFogDen', W.fog); setU(P, 'uFlash', Storm.flash); setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', [1.0, 0.6, 0.26]);
  setU(P, 'uLanternOn', S.lanternOn); setU(P, 'uWet', Boat.wet); setU(P, 'uVP', Cam.vp); setU(P, 'uT', S.t);
  setU(P, 'uBillow', 0); setU(P, 'uLuff', 0); setU(P, 'uBend', 0); setU(P, 'uFluke', 0);
}
const dryWash=new Float32Array(5*4).fill(-8), plainCanvas=[0,0];
// Freight is loaded into the hull model's local frame. One immutable mesh per
// parcel serves the water reflection, the sun shadow and the player's boat.
const freightMeshes=new Map();
function deckParcel(kind) {
  if (freightMeshes.has(kind)) return freightMeshes.get(kind);
  const b=new MeshBuilder(), wood=[.28,.14,.06], end=[.18,.082,.032];
  const rope=[.39,.28,.14], brass=[.36,.222,.078], rim=[.165,.113,.058];
  const cord=(a,c,r=.012)=>b.cyl(a,c,r,r,6,rope,0);
  // A lathed rim can turn inwards across the lip. Its slope supplies the
  // optical normals for the prism steps and the curved shoulders of a float.
  const stave=(y0,y1,r0,r1,color,mat=pearlFinish.bronze)=>{
    for (let j=0;j<32;j++) {
      const a=j*TAU/32,c=(j+1)*TAU/32;
      const point=(angle,y,r)=>[r*Math.cos(angle),y,r*Math.sin(angle)];
      const normal=angle=>norm3([(y1-y0)*Math.cos(angle),r0-r1,(y1-y0)*Math.sin(angle)]);
      const p=point(a,y0,r0),q=point(c,y0,r0),u=point(a,y1,r1),v=point(c,y1,r1),n=normal(a),m=normal(c);
      b.tri(p,u,v,color,mat,[n,n,m]); b.tri(p,v,q,color,mat,[n,m,m]);
    }
  };
  if (kind==='mail') {
    // Waxed chart case with a rolled seam, two tie straps and a sealed docket.
    b.box(-.25,0,-.16,.25,.115,.16,[.33,.125,.046],vesselMaterial.oilskin);
    b.box(-.26,.095,-.157,.26,.128,.045,[.50,.236,.075],vesselMaterial.oilskin);
    b.box(-.09,.128,-.072,.099,.136,.12,[.74,.64,.43],0);
    b.cyl([.04,.136,.078],[.04,.146,.078],.031,.027,12,[.38,.03,.018],0,true);
    for (const x of [-.17,.17]) {
      cord([x,.014,-.166],[x,.135,-.151]); cord([x,.135,-.151],[x,.130,.156]); cord([x,.130,.156],[x,.014,.163]);
    }
  } else {
    // Open-sided wooden carrier: the glass is visible between the uprights.
    b.box(-.30,.005,-.28,.30,.075,.28,wood,15);
    for (const x of [-.27,.27]) for (const z of [-.25,.25]) {
      b.box(x-.025,.014,z-.025,x+.025,.345,z+.025,end,15);
    }
    for (const z of [-.253,.253]) b.box(-.29,.158,z-.023,.29,.219,z+.023,wood,15);
    for (const x of [-.271,.271]) b.box(x-.024,.105,-.275,x+.024,.167,.275,wood,15);
    if (kind==='lens') {
      stave(.075,.154,.195,.230,rim); stave(.154,.184,.233,.235,brass);
      // Stepped facets catch different sky and sun angles on each glass prism.
      for (let i=0;i<7;i++) {
        const y=.184+i*.048, r=.190+.022*Math.sin(Math.PI*(i+.5)/7);
        stave(y,y+.033,r-.014,r+.008,[.38,.76,.64],vesselMaterial.parcelGlass);
        stave(y+.033,y+.048,r+.008,r-.014,[.39,.69,.52],vesselMaterial.parcelGlass);
      }
      stave(.520,.55,.22,.229,brass); stave(.55,.565,.229,.184,rim);
      stave(.565,.549,.184,.172,rim);
      // A shallow convex optical crown closes the drum, within its metal rim.
      for(let i=0;i<5;i++) {
        const r=.172*(1-i/5),next=.172*(1-(i+1)/5);
        const top=r=>.55+.077*Math.sqrt(Math.max(0,1-(r/.172)**2));
        stave(top(r),top(next),r,next,[.34,.68,.53],vesselMaterial.parcelGlass);
      }
      for (let i=0;i<14;i++) {
        const bail=a=>[.04,.548+.147*Math.sin(a),.20*Math.cos(a)];
        b.cyl(bail(i*Math.PI/14),bail((i+1)*Math.PI/14),.011,.011,7,rim,pearlFinish.bronze);
      }
      for (let j=0;j<4;j++) {
        const a=(j+.5)*TAU/4, x=.214*Math.cos(a),z=.214*Math.sin(a);
        b.cyl([x,.167,z],[x,.538,z],.012,.012,8,brass,pearlFinish.bronze);
      }
    } else {
      const radius=.222, middle=.298;
      const at=(lat,lon,r=radius)=>[r*Math.cos(lat)*Math.cos(lon),middle+r*Math.sin(lat),r*Math.cos(lat)*Math.sin(lon)];
      for (let i=0;i<12;i++) {
        const a=(i/12-.5)*Math.PI,c=((i+1)/12-.5)*Math.PI;
        stave(middle+radius*Math.sin(a),middle+radius*Math.sin(c),radius*Math.cos(a),radius*Math.cos(c),[.11,.54,.37],vesselMaterial.parcelGlass);
      }
      // Knotted diamond net hugs the sphere down to its supporting tray.
      for (let band=0;band<4;band++) for (let j=0;j<8;j++) {
        const a=(band-2)*.55,angle=(j+(band%2)*.5)*TAU/8;
        for (const sign of [-1,1]) {
          const to=angle+sign*TAU/16, half=at(a+.275,(angle+to)/2,radius+.007);
          cord(at(a,angle,radius+.007),half,.0075); cord(half,at(a+.55,to,radius+.007),.0075);
        }
      }
      stave(.512,.536,.053,.044,[.10,.29,.20],4);
    }
    for (const z of [-.24,.24]) {
      cord([-.325,.006,z],[0,.160,z+.03]); cord([0,.160,z+.03],[.325,.006,z]);
    }
  }
  const mesh=b.build(); freightMeshes.set(kind,mesh); return mesh;
}

function drawVessel(P, parts = vessel, state = Boat, filtered = false) {
  setU(P,'uHullWash',state.hullWash || dryWash);
  setU(P,'uWashStation',1/waterplanes.get(state.ship)[0].z);
  const model = state.model, apparent = state.apparent;
  setU(P, 'uModel', model); setU(P, 'uApparent', apparent); setU(P, 'uRigKind', -1);
  gl.bindVertexArray(parts.hull.vao);
  const hullCount=filtered ? parts.hull.solidCount : parts.hull.count;
  // The wearer's own hood stays in reflections, shadows and external views.
  if (filtered && state===Boat && Cam.atCrewEye && parts.headSpan) {
    const [start,end]=parts.headSpan;
    gl.drawArrays(gl.TRIANGLES,0,start);
    gl.drawArrays(gl.TRIANGLES,end,hullCount-end);
  } else gl.drawArrays(gl.TRIANGLES,0,hullCount);
  const cargo=state===Boat && Ledger.state?.freight.cargo;
  if (cargo && cargo.owner===Freight.owner) {
    const parcel=deckParcel(cargo.kind==='mail'?'mail':cargo.origin==='home'?'lens':'float');
    setU(P,'uModel',M4.mul(model,M4.trs(parts.cargoBed,0,0,0)));
    gl.bindVertexArray(parcel.vao); gl.drawArrays(gl.TRIANGLES,0,parcel.count);
  }
  for (const part of parts.helmParts) {
    const angle = state.rudder * part.gain;
    const [x,y,z] = part.pivot;
    const pivot = part.axis === 'link'
      ? [x + Math.sin(angle)*part.arm, y, z + (Math.cos(angle)-1)*part.arm] : part.pivot;
    const helm = M4.trs(pivot, part.axis === 'rudder' ? angle : 0, 0, part.axis === 'wheel' ? angle : 0);
    setU(P, 'uModel', M4.mul(model, helm));
    gl.bindVertexArray(part.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, part.mesh.count);
    if(part.sleeve){
      part.sleeve.pose(angle,helm);
      setU(P,'uModel',model);gl.bindVertexArray(part.sleeve.vao);
      gl.drawElements(gl.TRIANGLES,part.sleeve.count,gl.UNSIGNED_SHORT,0);
    }
  }
  const dye=state.canvasDye || Shipyard.dyes[Shipyard.fit(state.ship.id).dye];
  for (const [i,sail] of parts.sails.entries()) {
    // Take the upper canvas in first, leaving the courses drawing in a rising wind.
    const area = sailArea(sail,state);
    const load = state.sailLoads?.[i];
    const jib = sail.rig === 'jib' || sail.rig === 'lateen', square = sail.rig === 'square';
    const yaw = square ? state.yard : jib ? 0 : state.boom;
    const mast = M4.trs([0, 0, sail.z], yaw, 0, 0);
    setU(P, 'uModel', M4.mul(model,mast));
    setU(P, 'uRigKind', square ? 2 : jib ? 1 : sail.rig === 'claw' ? 4 : sail.rig === 'gaff' ? 5 : state.ship.id === 'junk' ? 3 : 0);
    setU(P, 'uReef', [sail.footY, area]);
    if (sail.rig === 'gaff') {
      setU(P, 'uGaffFoot', sail.foot); setU(P, 'uGaffHead', sail.head);
      setU(P, 'uGaffShift', gaffHeadShift(sail, area));
    }
    setU(P, 'uJib', jib ? [state.jib*(sail.sheetTravel ?? 1), sail.headZ, sail.headY] : [sail.tackZ || 0,0,0]);
    setU(P, 'uBillow', (load?.billow ?? (jib ? state.jibBillow : state.billow)) * area);
    setU(P, 'uLuff', (load?.luff ?? (jib ? state.jibLuff : state.luff)) * area);
    setU(P, 'uSailFlow', load ? [load.twist*area,load.phase,load.crossFlow] : [0,0,0]);
    if(sail.gaskets) setU(P,'uGaskets',sail.gaskets);
    setU(P, 'uSailSize', sail.cutSize);
    setU(P, 'uCanvasMetres', sail.clothSize || plainCanvas);
    setU(P, 'uCanvasColor', (jib ? dye.jib : dye.cloth) || sail.color);
    setU(P, 'uClothSeed', sail.z*.91+sail.footY*.67);
    gl.bindVertexArray(sail.mesh.vao); gl.drawArrays(gl.TRIANGLES, 0, sail.mesh.count);
  }
  setU(P, 'uRigKind', -1); setU(P, 'uModel', model);
  drawRunningRig(P,parts,state,filtered);

}
// A dry-dock view uses the sailing mesh and rig, with its own pose, lens and light.
function drawDockedShip(ship, framebuffer, width, height) {
  const parts = vesselMeshes(ship);
  const state = {ship, model: M4.ident(), boom: -.25, jib: -.12, yard: -1.04,
    area: 1, spill: 0, billow: ship.squareRig ? .42 : -.42, jibBillow: -.42, luff: 0, jibLuff: 0, rudder: -.16, aws: 5, apparent: [-3, 4]};
  const span = Math.max(11.45, ship.length * 1.18);
  const target = [0, Math.max(3.50, ship.length * .37), ship.length * .026];
  const sun = norm3([-.60, 1, -.78]);
  const eye = add3(target, [-17, 10, -9.6]);
  const lightProj = M4.ident();
  lightProj[0] = lightProj[5] = 1 / span; lightProj[10] = -.04; lightProj[14] = -1;
  const lightVP = M4.mul(lightProj, M4.lookAt(add3(target, scale3(sun, 22)), target, [0, 1, 0]));
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO); gl.viewport(0, 0, shadowSize, shadowSize);
  gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  const caster = PR.shadow;
  gl.useProgram(caster.p); setU(caster, 'uVP', lightVP); setU(caster, 'uCamXZ', [0, 0]); setU(caster, 'uT', 1.7);
  drawVessel(caster, parts, state);
  gl.disable(gl.POLYGON_OFFSET_FILL);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const proj = M4.ident();
  // Leave room for yards and mastheads before fitting the finished silhouette into its card.
  const viewHeight=span*1.32;
  proj[0] = 2 * height / (width * viewHeight); proj[5] = -2 / viewHeight; proj[10] = -.04; proj[14] = -1; // top scanline first when read back
  const P = PR.boat;
  gl.useProgram(P.p);
  gl.uniform1i(P.u.uCoastSurface,6);
  setU(P, 'uVP', M4.mul(proj, M4.lookAt(eye, target, [0, 1, 0])));
  setU(P, 'uCamPos', eye); setU(P, 'uCamXZ', [eye[0], eye[2]]);
  setU(P, 'uSunDir', sun); setU(P, 'uSunCol', [1.03, .94, .83]);
  setU(P, 'uMoonDir', norm3([-.62, .45, .83])); setU(P, 'uMoonCol', [.24, .29, .34]);
  setU(P, 'uAmbTop', [.57, .60, .62]); setU(P, 'uAmbBot', [.24, .26, .28]);
  setU(P, 'uLightVP', lightVP); setU(P, 'uLanternPos', parts.lantern);
  setU(P, 'uHorizonBias', [0,0,0]); setU(P,'uSecondLamp',[0,0,0,0]);
  setU(P, 'uCloudBase', 950); setU(P, 'uT', 1.7);
  for (const u of ['uReflectionPass', 'uFogDen', 'uFlash', 'uLanternOn', 'uWet', 'uBend', 'uFluke']) setU(P, u, 0);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex); gl.uniform1i(P.u.uSkyReflection, 4);
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, shadowTex); gl.uniform1i(P.u.uBoatShadow, 5);
  gl.activeTexture(gl.TEXTURE0);
  drawVessel(P, parts, state);
}

// Render and transfer one card at a time without touching the voyage canvas.
let cancelDockModels;
function showDockModels() {
  if (startupPrograms || runtimeHalted || gl.isContextLost()) return;
  const panel = byId('fleet');
  const cards = [...panel.querySelectorAll('canvas')].filter(card =>
    card.dataset.drawn !== Shipyard.fit(card.parentNode.dataset.ship).dye);
  cancelDockModels?.();
  if (!cards.length || !panel.open) return;

  const width = cards[0].width * 2, height = cards[0].height * 2;
  const plate = document.createElement('canvas');
  plate.width = width; plate.height = height;
  const plateCtx = plate.getContext('2d');
  if (!plateCtx) return;
  const pixels = plateCtx.createImageData(width, height);
  const bytes = new Uint8Array(pixels.data.buffer);
  let frame, fbo, color, depth, pack, fence, pendingSince, paintedDye;

  function unbind() {
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }
  function finish() {
    cancelAnimationFrame(frame);
    cancelDockModels = undefined;
    if (gl.isContextLost()) return;
    unbind();
    if (fence) gl.deleteSync(fence);
    if (pack) gl.deleteBuffer(pack);
    if (depth) gl.deleteRenderbuffer(depth);
    if (color) gl.deleteRenderbuffer(color);
    if (fbo) gl.deleteFramebuffer(fbo);
  }
  function allocate() {
    fbo = gl.createFramebuffer(); color = gl.createRenderbuffer();
    depth = gl.createRenderbuffer(); pack = gl.createBuffer();
    if (!fbo || !color || !depth || !pack) throw Error('船坞预览无法分配画布');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    for (const [buffer, format, attachment] of [
      [color, gl.SRGB8_ALPHA8, gl.COLOR_ATTACHMENT0],
      [depth, gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT],
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error('船坞预览 framebuffer 0x' + status.toString(16));
  }
  function paintCard(card) {
    // Find the two silhouette edges per row. Intervening pixels cannot change the crop.
    let left = width, right = -1, top = height, bottom = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width * 4 + 3;
      let first = 0;
      while (first < width && bytes[row + first * 4] === 0) first++;
      if (first === width) continue;
      let last = width - 1;
      while (last > first && bytes[row + last * 4] === 0) last--;
      left = Math.min(left, first); right = Math.max(right, last);
      top = Math.min(top, y); bottom = y;
    }
    if (right < left) throw Error('船坞预览未收到船模像素');
    plateCtx.putImageData(pixels, 0, 0);
    const cropW = right - left + 1, cropH = bottom - top + 1;
    const scale = Math.min(card.width * .89 / cropW, card.height * .86 / cropH);
    const w = cropW * scale, h = cropH * scale, ctx = card.getContext('2d');
    if (!ctx) throw Error('船坞预览无法绘制卡片');
    ctx.clearRect(0, 0, card.width, card.height); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(plate, left, top, cropW, cropH, (card.width - w) / 2, (card.height - h) / 2, w, h);
  }
  function next() {
    if (!panel.open || !cards.length || runtimeHalted || gl.isContextLost()) { finish(); return; }
    const card = cards[0], id = card.parentNode.dataset.ship;
    try {
      if (!fbo) allocate();
      if (!fence) {
        paintedDye = Shipyard.fit(id).dye;
        drawDockedShip(FLEET.find(ship => ship.id === id), fbo, width, height);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
        // Respecify the store before each transfer to release Chrome's old readback shadow.
        gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.byteLength, gl.STREAM_READ);
        // The offset overload queues a GPU transfer. Fence the transfer as well as the draw.
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!fence) throw Error('船坞预览同步失败');
        gl.flush();
        pendingSince = performance.now();
        unbind();
      } else {
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.WAIT_FAILED ||
            (status === gl.TIMEOUT_EXPIRED && performance.now() - pendingSince > 30000)) {
          throw Error('船坞预览同步失败');
        }
        if (status !== gl.TIMEOUT_EXPIRED) {
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          const error = gl.getError();
          if (error) throw Error('船坞预览复制失败 0x' + error.toString(16));
          gl.deleteSync(fence); fence = null;
          if (paintedDye === Shipyard.fit(id).dye) {
            paintCard(card);
            card.dataset.drawn = paintedDye;
            cards.shift();
          }
        }
      }
    } catch (error) {
      finish();
      console.error('船坞预览', error);
      return;
    }
    if (cards.length) frame = requestAnimationFrame(next);
    else finish();
  }
  cancelDockModels = finish;
  frame = requestAnimationFrame(next);
}

// A clear horizon contains only the charted reefs. Regional fog, downpours and
// storm fronts uncover the offshore fields. This gate also drives the deep-water trace.
function elderWeather(w) {
  return Math.max(smooth(.26,.50,w.fogA),smooth(.40,.86,w.rain),smooth(.46,.87,w.storm));
}
function elderRangeFade(site,dist) {
  // A nearby ship can meet the eye from outside the immersed body.
  const scale=site.scale;
  const near=site.sleeper?smooth(.48*scale,.98*scale,dist):smooth(.90*scale,2.08*scale,dist);
  return near*(1-smooth(2700,4500,dist));
}
// Skin landmarks in the same local frame as the raymarched brow, shoulder and back.
const sleeperFixations=[[-.49,.68,.27],[-.10,.64,.24],[-.35,.42,.29]];
const dagonFixations=[[-.48,.61,.19],[.14,.48,.28],[.67,.49,.17]];
const ElderGaze={
  reducedMotion:matchMedia('(prefers-reduced-motion: reduce)'), level:0, time:0,
  site:null, samples:[], visible:null, pressure:0, watch:0, steady:0, dir:[0,0,1],
  focus:[.5,.5], field:[.5,.5,.3,.25], lastField:[.5,.5,.3,.25],
  query:null, pending:null, testedAt:-Infinity, capturedAt:-Infinity, aspect:0,
  consider(site,presence,points,width,height){
    if(presence<.018 || presence<=this.pressure) return;
    const m=Cam.vp, eye=Cam.pos, samples=[];
    let weight=0, sx=0, sy=0, depth=0, best=0;
    for(const p of points){
      const dx=p[0]-eye[0], dz=p[2]-eye[2], y=p[1]-(dx*dx+dz*dz)*7.848e-8;
      const cw=m[3]*p[0]+m[7]*y+m[11]*p[2]+m[15];
      if(cw<=0) continue;
      const u=(m[0]*p[0]+m[4]*y+m[8]*p[2]+m[12])/cw;
      const v=(m[1]*p[0]+m[5]*y+m[9]*p[2]+m[13])/cw;
      const notice=1-smooth(.52,1.,Math.max(Math.abs(u),Math.abs(v)));
      if(notice<=.01) continue;
      const focusWeight=notice*(site===sleeperBank && p===points[0] ? 1+2.5*SleeperPassage.eyeContact : 1);
      samples.push(p); weight+=focusWeight; sx+=focusWeight*u; sy+=focusWeight*v; depth+=focusWeight*cw;
      best=Math.max(best,notice);
    }
    if(presence*best<=this.pressure) return;
    this.site=site; this.pressure=presence*best; this.samples=samples;
    const focal=.5*weight/(depth*Math.tan(Cam.fov*.5));
    this.field=[.5+.5*sx/weight,.5+.5*sy/weight,
      clamp(focal*width*RT.h/RT.w,.025,.53),clamp(focal*height,.025,.43)];
  },
  update(dt,w){
    this.time+=dt;
    const prior=this.site;
    this.site=null; this.pressure=0;
    const weather=elderWeather(w), eye=Cam.pos, aspect=RT.w/RT.h;
    if(underway && !TempleView.active && !document.hidden){
      for(const site of elderBanks){
        if(weather<.005) break;
        const body=site.sleeper?SleeperPassage:site;
        const x=Globe.dx(body.x-Waves.originX), z=body.z-Waves.originZ, k=site.scale;
        const dist=Math.hypot(x-eye[0],z-eye[2]);
        const presence=weather*elderRangeFade(site,dist)*(1-.75*smooth(760,2700,dist))
                       *(site.sleeper?1-.32*Sky.fogReach:.90);
        if(presence<.018 || presence<=this.pressure) continue;
        const probes=site.sleeper ? sleeperFixations : dagonFixations;
        const points=probes.map(([a,b,c])=>[x+k*(body.cos*a+body.sin*c),k*b,z+k*(body.cos*c-body.sin*a)]);
        if(site.sleeper){
          const e=body.eye;
          points[0]=[Globe.dx(e[0]-Waves.originX),e[1],e[2]-Waves.originZ];
        }
        this.consider(site,presence,points,k*(site.sleeper ? .83 : 1.18),k*.51);
      }
      const tx=Globe.dx(tabletSite.x-Waves.originX), tz=tabletSite.z-Waves.originZ;
      const range=Math.hypot(tx-eye[0],tz-eye[2]);
      if(range<180 && tabletSite.reliefSamples){
        const points=tabletSite.reliefSamples.map(([x,y,z])=>[tx+x,y,tz+z]);
        this.consider(tabletSite,.49*(1-smooth(65,180,range)),points,5.6,7.8);
      }
      if(ReefSwimmers.heads.length){
        const points=[];
        let nearest=95;
        for(const head of ReefSwimmers.heads){
          const dx=eye[0]-head[0], dy=eye[1]-head[1], dz=eye[2]-head[2];
          const dist=Math.hypot(dx,dy,dz);
          if(dist>=95) continue;
          nearest=Math.min(nearest,dist);
          // Probe just in front of the wet brow. The hull, reef and waves still mask it.
          const bias=.22/Math.max(.5,dist);
          points.push([head[0]+dx*bias,head[1]+dy*bias+.07,head[2]+dz*bias]);
        }
        const presence=(.31+.10*smooth(1,4,points.length))*ReefSwimmers.night*(1-smooth(29,95,nearest));
        this.consider(devilReef,presence,points,2.4,1.2);
      }
    }
    if(this.site && document.querySelector('dialog[open]')) this.site=null;
    if(this.site!==prior) this.visible=null;
    const seen=this.site && this.visible===this.site;
    const meeting=seen && this.site===sleeperBank ? SleeperPassage.eyeContact*this.pressure : 0;
    this.watch+=(meeting-this.watch)*-Math.expm1(-dt/(meeting>this.watch?1.8:2.6));
    const target=seen?this.pressure:0;
    this.level+=(target-this.level)*-Math.expm1(-dt/(target>this.level?3.2:2.25));
    if(!target && this.level<.003) this.level=0;
    const follow=-Math.expm1(-dt/(seen ? .30 : 1.25));
    for(let i=0;i<2;i++) this.focus[i]+=((seen?this.field[i]:.5)-this.focus[i])*follow;
    const still=dot3(this.dir,Cam.dir)>Math.cos(.23*dt);
    this.steady=seen && still && this.site===prior?this.steady+dt:0;
    this.dir=Cam.dir;
    if(!this.level || this.reducedMotion.matches || TempleView.active || Math.abs(aspect-this.aspect)>.05*this.aspect)
      this.capturedAt=-Infinity;
  },
  testDepth(){
    // The main opaque pass already contains islands, the sea, hull and sails.
    // Poll a previous query without waiting for the GPU or reading pixels back.
    if(this.pending && gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){
      if(this.pending===this.site) this.visible=gl.getQueryParameter(this.query,gl.QUERY_RESULT)?this.site:null;
      this.pending=null;
    }
    if(!this.site || this.pending || this.time-this.testedAt<.16) return;
    this.testedAt=this.time; this.pending=this.site;
    this.query ||= gl.createQuery();
    const p=PR.glow;
    gl.useProgram(p.p); gl.bindVertexArray(emptyVAO);
    setU(p,'uVP',Cam.vp); setU(p,'uEye',Cam.pos); setU(p,'uBeam',[0,0,0]);
    setU(p,'uSize',clamp(RT.h*.008,2,9));
    gl.colorMask(false,false,false,false);
    gl.beginQuery(gl.ANY_SAMPLES_PASSED,this.query);
    for(const point of this.samples){setU(p,'uP',point); gl.drawArrays(gl.POINTS,0,1);}
    gl.endQuery(gl.ANY_SAMPLES_PASSED); gl.colorMask(true,true,true,true);
  },
  remember(){
    if(this.reducedMotion.matches || this.steady<.5 || this.level<.28 || this.pressure<.34
        || this.time-this.capturedAt<.38) return;
    if(!this.texture){
      this.texture=makeTex(192,128,false); this.framebuffer=makeFBO(this.texture,'凝视残像 RGBA8');
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,this.framebuffer); gl.viewport(0,0,192,128);
    gl.useProgram(PR.retina.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,RT.sceneTex);
    gl.uniform1i(PR.retina.u.uScene,0); drawFS();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.bindTexture(gl.TEXTURE_2D,this.texture); gl.generateMipmap(gl.TEXTURE_2D);
    this.lastField=this.field.slice(); this.lastDir=Cam.dir; this.aspect=RT.w/RT.h;
    this.capturedAt=this.time;
  },
  bind(p){
    const moving=!this.reducedMotion.matches, age=this.time-this.capturedAt;
    const echo=moving && age<7?this.level*(1-smooth(2.2,7,age))
      *smooth(.004,.13,1-dot3(this.lastDir,Cam.dir)):0;
    const phase=this.time;
    const breath=moving ? .49+.30*Math.sin(phase*1.42+.67*Math.sin(phase*.48))+.16*Math.sin(phase*2.18+.8) : .45;
    setU(p,'uGaze',[this.level,breath,moving?1:0,echo]);
    setU(p,'uWatch',this.watch); setU(p,'uFixation',this.focus); setU(p,'uRetinalField',this.lastField);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D,this.texture || RT.sceneTex); gl.uniform1i(p.u.uRetina,3);
  }
};
function drawVeils(vp, eye, mirrored, weather) {
  if (weather < .005) return;
  const w=Weather.cur;
  for (const site of elderBanks) {
    const body=site.sleeper?SleeperPassage:site;
    const x=Globe.dx(body.x-Waves.originX), z=body.z-Waves.originZ, scale=site.scale;
    const dx=eye[0]-x,dz=eye[2]-z,dist=Math.hypot(dx,dz);
    // On entering the bank the outline dissolves before a hull could reach it.
    const fade=elderRangeFade(site,dist);
    if (fade*weather<.005 || !inView(vp,x,z,scale*2.2,scale*1.55)) continue;
    const co=body.cos, si=body.sin, y=-dist*dist*7.848e-8, p=site.sleeper?PR.sleeper:PR.deepOne;
    gl.useProgram(p.p); gl.bindVertexArray(emptyVAO);
    setU(p,'uVP',vp); setU(p,'uAnchor',[x,y,z]); setU(p,'uTurn',[co,si]); setU(p,'uScale',scale);
    setU(p,'uLocalEye',[(co*dx-si*dz)/scale,(eye[1]-y)/scale,(si*dx+co*dz)/scale]);
    setU(p,'uOverhead',Sky.zen); setU(p,'uMist',Sky.fogCol); setU(p,'uFogDen',w.fog); setU(p,'uRain',w.rain);
    setU(p,'uWeather',weather); setU(p,'uFlash',Storm.flash); setU(p,'uPassFade',fade); setU(p,'uFogReach',site.sleeper?Sky.fogReach:0);
    const age=S.simT+site.phase;
    setU(p,'uT',age);
    if(site.sleeper){
      const bankX=Globe.dx(body.x-site.x)/scale, bankZ=(body.z-site.z)/scale;
      setU(p,'uReefAir',[site.cos*bankX-site.sin*bankZ,site.sin*bankX+site.cos*bankZ,
                         body.cos*site.cos+body.sin*site.sin,body.sin*site.cos-body.cos*site.sin]);
      // All passes sample simulation time. Evaluate these rhythms once per draw,
      // outside the ray marcher; neither camera motion nor the fog drives a limb.
      const breath=age*.36-.8, turn=age*.25-2.9, stroke=age*.57-6.5;
      setU(p,'uMantlePulse',[.8*Math.sin(breath)-.2*Math.sin(2*breath+.4),
                             .8*Math.sin(breath-.73)-.2*Math.sin(2*breath-1.06)]);
      setU(p,'uHeadJoint',[Math.sin(body.lookPitch),1-Math.cos(body.lookPitch),
                           Math.sin(body.lookYaw),1-Math.cos(body.lookYaw)]);
      setU(p,'uWingFold',[.79*Math.sin(breath-.76)+.21*Math.sin(turn-1.05),
                          .76*Math.sin(breath-1.57)+.24*Math.sin(turn-1.6)]);
      setU(p,'uArmStroke',[Math.sin(stroke),Math.sin(stroke-1.12),
                           Math.sin(stroke*.78+2.18),Math.sin(stroke*.78+.93)]);
    }
    setU(p,'uDrift',[Math.sin(Waves.windAng-body.yaw),Math.cos(Waves.windAng-body.yaw)]);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(!site.sleeper);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE); gl.cullFace(mirrored?gl.BACK:gl.FRONT);
    gl.drawArrays(gl.TRIANGLES,0,36);
    gl.cullFace(gl.BACK); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.depthMask(true);
  }
}

function templeDaylight() {
  return smooth(-.12,.36,Sky.sunDir[1])*(1-.44*Weather.cur.dark);
}
function drawUndersea(x, z) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms || RT.sceneFBO); gl.viewport(0,0,RT.w,RT.h);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
  let P = PR.undersea; gl.useProgram(P.p);
  setU(P,'uInvVP',Cam.invVProt); setU(P,'uEye',[Cam.pos[0]-x,Cam.pos[1],Cam.pos[2]-z]);
  setU(P,'uVP',Cam.vp); setU(P,'uCamPos',Cam.pos);
  setU(P,'uDay',templeDaylight()); setU(P,'uElderWeather',elderWeather(Weather.cur));
  setU(P,'uT',S.simT); drawFS();
  P = PR.plankton; gl.useProgram(P.p); setU(P,'uVP',Cam.vp); setU(P,'uSite',[x,z]);
  setU(P,'uT',S.t); setU(P,'uPixels',RT.h);
  setU(P,'uLight',.08+templeDaylight()*(1-.68*elderWeather(Weather.cur)));
  gl.bindVertexArray(emptyVAO); gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE);
  gl.drawArrays(gl.POINTS,0,1650); gl.disable(gl.BLEND); gl.depthMask(true);
}

// Render the sky radiance field independently of display resolution or camera rotation.
const skyCapture = { time: -Infinity, x: 0, z: 0, sun: [0,0,0], cloud: 0, flash: 0 };
function updateShowerAtlas(){
  const cache=showerCapture;
  if(Weather.nearestShower>=32000 || Weather.skyMix[2]>.998 || Sky.squall>.999){
    cache.ready=false; return;
  }
  const x=Cam.pos[0]+Waves.originX,z=Cam.pos[2]+Waves.originZ;
  const age=S.t-cache.time;
  const relocated=Math.hypot(Globe.dx(x-cache.x),z-cache.z,Cam.pos[1]-cache.y)>48;
  const refresh=!cache.ready || age<0 || age>1.2 || relocated || dot3(Sky.sunDir,cache.sun)<.9995;
  // Natural motion is a few metres between strips. A new voyage, a jump in
  // the clock, or a changed eye position rebuilds all bearings immediately.
  const width=SHOWER_WIDTH/SHOWER_STRIPS;
  if(refresh || age>=.045){
    const strip=cache.strip, layer=refresh?0:1-cache.layer[strip];
    gl.bindFramebuffer(gl.FRAMEBUFFER,showerFBO[layer]);
    gl.viewport(0,0,SHOWER_WIDTH,SHOWER_HEIGHT);
    if(!refresh){gl.enable(gl.SCISSOR_TEST);gl.scissor(strip*width,0,width,SHOWER_HEIGHT);}
    const P=PR.shower; gl.useProgram(P.p); common(P); drawFS();
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(refresh){
      cache.layer.fill(0);
      cache.changed.fill(-Infinity);
    } else {
      cache.layer[strip]=layer;
      cache.changed[strip]=S.t;
    }
    Object.assign(cache,{time:S.t,x,z,y:Cam.pos[1],sun:Sky.sunDir.slice(),strip:refresh?0:(strip+1)%SHOWER_STRIPS,ready:true});
  }
  // The fade finishes before the strip's shortest possible refresh cycle
  // (.045 s × 16). Presentation reads the two captures directly.
  for(let strip=0;strip<SHOWER_STRIPS;strip++){
    const progress=smooth(0,.32,S.t-cache.changed[strip]);
    cache.blend[strip]=cache.layer[strip]?progress:1-progress;
  }
}
function updateSkyReflection(timer) {
  const x = Cam.pos[0] + Waves.originX, z = Cam.pos[2] + Waves.originZ;
  const age = S.t - skyCapture.time;
  if (age >= 0 && age < 1/12 && dot3(Sky.sunDir, skyCapture.sun) > .999998 && Math.abs(Weather.cur.cloud - skyCapture.cloud) < .015 &&
      Math.abs(Storm.flash - skyCapture.flash) < .08 && Math.hypot(x - skyCapture.x, z - skyCapture.z) < 12) return;
  timer?.begin('skyReflection');
  // The probe is cached between frames. Decode its RGB with its last captured range.
  if (!HAS_FLOAT) setStorageRange(storageScale[1], storageScale[1]);
  gl.bindFramebuffer(gl.FRAMEBUFFER, reflectionFBO); gl.viewport(0,0,reflectionW,reflectionH);
  gl.useProgram(PR.reflection.p); common(PR.reflection); drawFS();
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex); gl.generateMipmap(gl.TEXTURE_2D);
  Object.assign(skyCapture, {time:S.t, x, z, sun:Sky.sunDir, cloud:Weather.cur.cloud, flash:Storm.flash});
  timer?.end();
}

// A conservative box must overlap all six clip planes of the requested view.
// Island boxes are centered on the sea; birds pass their altitude explicitly.
function inView(vp, x, z, radius, height, y=0) {
  for (let axis = 0; axis < 3; axis++) for (let sign = -1; sign <= 1; sign += 2) {
    const nx=vp[3]+sign*vp[axis], ny=vp[7]+sign*vp[axis+4], nz=vp[11]+sign*vp[axis+8];
    const farCorner=nx*x+ny*y+nz*z+vp[15]+sign*vp[axis+12]+radius*(Math.abs(nx)+Math.abs(nz))+height*Math.abs(ny);
    if (farCorner < 0) return false;
  }
  return true;
}

function buildTrialBuoy(port) {
  const b = new MeshBuilder(), iron = [.105,.091,.072], oak = [.32,.193,.09];
  const paint = port ? [.69,.104,.038] : [.85,.76,.52];
  const barrel = [[-.83,.42],[-.50,.65],[.09,.73],[.57,.66],[.82,.50]];
  // Curved staves have individual faces and a narrow dark seam at each joint.
  function stavePoint(angle, ring) {
    return [ring[1]*Math.cos(angle),ring[0],ring[1]*Math.sin(angle)];
  }
  for (let i=0; i<16; i++) {
    const a=i*TAU/16, end=(i+1)*TAU/16;
    const shade=.80+.19*Math.sin(i*2.39);
    for (let j=1; j<barrel.length; j++) {
      const lo=barrel[j-1], hi=barrel[j], seam=end-.019;
      const color=scale3(j<3 ? oak : paint,shade*(j===1?.54:1));
      b.quad(stavePoint(a,lo),stavePoint(a,hi),stavePoint(seam,hi),stavePoint(seam,lo),color,15);
      b.quad(stavePoint(seam,lo),stavePoint(seam,hi),stavePoint(end,hi),stavePoint(end,lo),iron,0);
    }
  }
  const ring=(y0,y1,r0,r1,col,mat=0)=>b.cyl([0,y0,0],[0,y1,0],r0,r1,16,col,mat,true);
  ring(-.25,-.15,.70,.71,iron);
  ring(.49,.56,.681,.671,iron);
  ring(.80,.84,.517,.497,oak,15);
  ring(.84,3.86,.115,.057,oak,15);
  ring(1.32,1.83,.108,.099,paint);
  if (port) {
    // The red mark carries the bronze passage bell below its lamp.
    const bronze=[.48,.30,.105];
    b.cyl([0,1.70,0],[.39,1.70,0],.045,.045,6,iron,0);
    b.cyl([.34,1.64,0],[.34,1.48,0],.06,.12,9,bronze,2);
    b.cyl([.34,1.48,0],[.34,1.40,0],.12,.19,9,bronze,2);
    b.cyl([.34,1.46,0],[.34,1.36,0],.025,.035,6,iron,0);
  }
  // A caged oil light below the halyard keeps the entrance legible at night.
  ring(1.96,2.04,.20,.235,iron);
  ring(2.04,2.35,.19,.16,[.63,.45,.21],3);
  ring(2.35,2.45,.24,.13,iron);
  for (let i=0;i<6;i++) {
    const a=i*TAU/6, x=Math.cos(a), z=Math.sin(a);
    b.cyl([.20*x,2.03,.20*z],[.175*x,2.35,.175*z],.014,.014,5,iron,0);
  }
  for (const y of [2.70,3.78]) ring(y,y+.054,.085,.085,[.41,.31,.17],2);
  // The free tip and both hems use the vessel pennant's wind deformation.
  const length=2.05, top=3.80, hoist=1.05;
  const vertex=(t,hem)=>[0,top-hoist*(.47*t+hem*(1-t)),-length*t];
  for (let j=0;j<16;j++) {
    const a=j/16, c=(j+1)/16, color=j===2 || j===3 ? (port?[.88,.74,.46]:[.51,.104,.038]) : paint;
    b.tri(vertex(a,0),vertex(c,0),vertex(a,1),color,14,[[a,length,0],[c,length,0],[a,length,1]]);
    if (j<15) b.tri(vertex(c,0),vertex(c,1),vertex(a,1),color,14,[[c,length,0],[c,length,1],[a,length,1]]);
  }
  return b.build();
}
const trialBuoys = {
  prepare() {
    if (!this.meshes) this.meshes=[buildTrialBuoy(true),buildTrialBuoy(false)];
  },
  draw(P, gate, lanternPos) {
    if (!gate) return;
    if (this.gate!==gate || this.time!==S.simT) {
      this.gate=gate; this.time=S.simT;
      const centerX=Boat.x + Globe.dx(gate.x - (Waves.originX+Boat.x)), centerZ=gate.z-Waves.originZ;
      this.models=[1,-1].map(side=>{
        const x=centerX + side*gate.dz*gate.half, z=centerZ - side*gate.dx*gate.half;
        // Sample across the barrel footprint so short wavelets do not flick its mast.
        const l=Waves.height(x-.64,z), r=Waves.height(x+.64,z), f=Waves.height(x,z+.64), a=Waves.height(x,z-.64);
        return M4.trs([x,(l+r+f+a)*.25,z],0,-.68*Math.atan2(f-a,1.28),.68*Math.atan2(r-l,1.28));
      });
    }
    setU(P,'uApparent',Boat.tw);
    for (let i=0;i<2;i++) {
      const m=this.meshes[i];
      setU(P,'uT',S.t + i*.37);
      setU(P,'uModel',this.models[i]);
      setU(P,'uLanternPos',M4.xform(this.models[i],[0,2.18,0]));
      gl.bindVertexArray(m.vao); gl.drawArrays(gl.TRIANGLES,0,m.count);
    }
    setU(P,'uT',S.t); setU(P,'uApparent',Boat.apparent); setU(P,'uLanternPos',lanternPos);
  }
};

const sceneryBatches=[];
function drawSurfaceObjects(vp, eye, lightVP, lanternPos, frameTime, mirrored, omit, depthOnly=false) {
  const W = Weather.cur, lights = [];
  let batchCount=0;
  let P = depthOnly ? PR.islDepth : PR.isl;
  gl.useProgram(P.p);
  const breakerReach=.36+.65*Math.min(Waves.Hs,3.8);
  if(!depthOnly){
    common(P,eye); setU(P,'uCamPos',eye);
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D_ARRAY,coastMaterials.texture);
    gl.uniform1i(P.u.uCoastSurface,6); gl.uniform1i(P.u.uSurfaceReady,+coastMaterials.ready);
    gl.activeTexture(gl.TEXTURE0);
    setU(P,'uHorizonBias',Sky.horizonBias); setU(P,'uBreakerReach',breakerReach); setU(P,'uWet',W.rain);
  }
  setU(P,'uVP',vp); setU(P,'uCamXZ',[eye[0],eye[2]]); setU(P,'uReflectionPass',+mirrored);
  const viewScale=.5/Math.tan(Cam.fov/2);
  const mainFocalPixels=RT.h*viewScale, focalPixels=mirrored?RT.mirrorH*.84*viewScale:mainFocalPixels;
  for (const I of Islands.active) {
    const lx=I.x-Waves.originX, lz=I.z-Waves.originZ;
    if (!inView(vp,lx,lz,I.R*1.65+5,I.H*1.9+100)) continue;
    const d=Math.hypot(lx-eye[0],lz-eye[2]);
    setU(P,'uSilt',I.silt ? 1 : 0);
    setU(P,'uSandCay',I.sandCay ? 1 : 0);
    setU(P,'uLimestone',I.kind === 'arch' ? 1 : 0);
    setU(P,'uKeeperCape',I.kind === 'lighthouse' ? 1 : 0);
    setU(P,'uNeedleCoast',I.kind === 'needles' ? 1 : 0);
    setU(P,'uPineCoast',I.kind === 'pines' ? 1 : 0);
    setU(P,'uWorldCoast',I.glacier?3:I.iceCap?(I.landGroup==='south-ice'?2.25:2):I.grove?1:0);
    setU(P,'uBedrock',I.bedrock || [0,0,0]);
    setU(P,'uIsl',[lx,lz,I.R,I.H]); setU(P,'uIslA2',I.a); setU(P,'uIslP',I.p);
    setU(P,'uIslS',I.s); setU(P,'uIslType',I.type); setU(P,'uWarm',I.warm);
    const radiusPixels = I.R * focalPixels / Math.max(d - I.R, 1);
    const lod=radiusPixels<36 ? 2 : radiusPixels<210 || mirrored ? 1 : 0;
    const ice=I.iceCap && polarSceneryView(I,I.R*mainFocalPixels/Math.max(d-I.R,1),frameTime);
    setU(P,'uIceParentMix',ice?ice.parentMix:0);
    let m=ice ? ice.mesh : I.surveyMeshes ? I.surveyMeshes[lod] :
      lod===2 ? islHorizon : lod===1 ? islLo : islHi;
    let surveyLevel=0, hasSurvey=false;
    if(I.bedrock){
      const survey=coastalSurvey(I), nearEdge=Math.max(d-I.R*1.35,I.R*.35);
      const cellPixels=survey.span/survey.cells*focalPixels/nearEdge;
      const mainPixels=survey.span/survey.cells*mainFocalPixels/nearEdge;
      // Begin filling the next survey before new vertices become visible.
      surveyLevel=mainPixels<.38?2:mainPixels<1.?1:0;
      hasSurvey=bindCoastalSurvey(P,I,surveyLevel,frameTime);
      if(hasSurvey){
        // In the mirror the eye is below the waterline and sees both sides
        // of clipped shoreline triangles. The main view sees the upward face.
        if(!mirrored){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);}
        drawReliefPatches(P,I,lx,lz,vp,coastalDetail(cellPixels));
        if(!mirrored)gl.disable(gl.CULL_FACE);
      }else m=islHorizon;
    }else{
      bindCoastalSurvey(P,I,0,frameTime);
    }
    if(I.landGroup && !I.bedrock && !I.grove && !I.iceCap){
      const coastDistance=d-I.R*1.42;
      m=coastDistance>5200 ? islHorizon : coastDistance>1600 || mirrored ? islLo : mainlandCoast;
    }
    if(!hasSurvey){ gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES,m.count,m.indexType,0); }
    if(depthOnly)continue;
    const batch=sceneryBatches[batchCount] ||= {meshes:[], model:M4.ident()};
    const props=batch.meshes;
    props.length=0;
    if(I.landGroup && I.bedrock && I.R>1250 && d<I.R*1.65+1800)
      collectMainlandBanks(I,lx,lz,eye,vp,props);
    // Mangrove foliage changes the skyline well beyond the range at which
    // the thin roots resolve. Keep the same crowns in both colour passes.
    if(I.grove && d<2300){
      if(!I.groveWood)prepareGroveWood(I,true);
      props.push(I.groveWood);
    }
    const sceneryRange=I.grove?Math.min(24000,32*focalPixels+I.R):8000;
    if (I.scenery && d<sceneryRange) {
      const relief=I.kind===tabletSite.kind && d<900 && nearbyScenery.get(tabletSite.id)?.mesh;
      props.push(relief || I.scenery);
    }
    else if(!I.scenery && I.bedrock && I.R<=1250 && (I.sandCay?d<I.R+970:I.H>10 && d<I.R+3400)){
      const scrub=nearbyScenery.get(I.s) ||
        requestScenery(I.s,I.x,I.z,I.R+(I.sandCay?1800:4500),buildScrubMesh(I));
      if(scrub.mesh?.count)props.push(scrub.mesh);
    }
    if(props.length){
      batch.island=I;batch.surveyLevel=surveyLevel;
      batch.model[12]=lx;batch.model[14]=lz;batchCount++;
    }
    if (I.light) lights.push({p:[lx+I.light.lx,I.light.h,lz+I.light.lz], ph:I.light.ph, d});
  }
  if(depthOnly)return;
  P=PR.boat; gl.useProgram(P.p); boatCommon(P,W,lanternPos);
  gl.uniform1i(P.u.uCoastSurface,6);gl.uniform1i(P.u.uSurfaceReady,+coastMaterials.ready);
  setU(P,'uBreakerReach',breakerReach);
  setU(P,'uVP',vp); setU(P,'uCamPos',eye); setU(P,'uReflectionPass',+mirrored);
  gl.uniform1i(P.u.uBoatShadow,5); gl.uniform1i(P.u.uSkyReflection,4); setU(P,'uLightVP',lightVP);
  const cabinWick=Boat.ship.id==='junk' && Cabin.lit;
  if(cabinWick) {
    const wick=M4.xform(Boat.model,junkShelter.wick);
    const flame=1+.055*Math.sin(S.t*7.1)+.029*Math.sin(S.t*14.6);
    setU(P,'uSecondLamp',[...wick,flame*lerp(1.12,.42,Sky.night)]);
  }
  drawVessel(P,vessel,Boat,!mirrored);
  if(cabinWick) setU(P,'uSecondLamp',[0,0,0,0]);
  Anchorage.draw(P);
  const convoyLamp=FogWater.draw(P,vp,eye,FogVoyage.companion,!mirrored);
  if (convoyLamp) {
    if (!mirrored && convoyLamp.intensity>.05) lights.push(convoyLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  const mailLamp=MailboatWater.draw(P,vp,eye,typeof OffshoreMail==='undefined'?null:OffshoreMail.live);
  if (mailLamp) {
    if (!mirrored) lights.push(mailLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  trialBuoys.draw(P,SailTrial.currentGate,lanternPos);
  const packetLamp=MailRelay.draw(P,vp,eye);
  if (packetLamp) {
    if (!mirrored && packetLamp.intensity>.05) lights.push(packetLamp);
    setU(P,'uLanternPos',lanternPos); setU(P,'uLanternOn',S.lanternOn); setU(P,'uLanternCol',[1,.6,.26]);
  }
  ShoreSalvage.draw(P);
  setU(P,'uModel',M4.ident()); setU(P,'uWet',W.rain*.55);
  if (Birds.soup.count && omit!==Birds) { gl.bindVertexArray(Birds.soup.mesh.vao); gl.drawArrays(gl.TRIANGLES,0,Birds.soup.count); }
  setU(P,'uWet',1);
  if (Fishing.phase !== 'off' || Schools.surfacing.length) FishingVisual.draw(P,mirrored,vp,eye);
  if(Fish.count){Fish.draw(vp,eye,mirrored);gl.useProgram(P.p);}
  if(ReefSwimmers.bodies.length){ReefSwimmers.draw(vp,eye,mirrored);gl.useProgram(P.p);}
  for (const whale of Whales.list) {
    if (whale===omit) continue;
    setU(P,'uWhaleGlow',whale.glow || 0);
    setU(P,'uModel',whale.model); setU(P,'uBend',whale.bend); setU(P,'uFluke',whale.fluke);
    gl.bindVertexArray(whaleMesh.vao); gl.drawArrays(gl.TRIANGLES,0,whaleMesh.count);
  }
  setU(P,'uBend',0); setU(P,'uFluke',0); setU(P,'uWet',W.rain*.65);
  for(let i=0;i<batchCount;i++){
    const batch=sceneryBatches[i];
    bindCoastalSurvey(P,batch.island,batch.surveyLevel,frameTime);
    setU(P,'uModel',batch.model);
    for(const mesh of batch.meshes){
      gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.count);
    }
    batch.meshes.length=0;
  }
  setU(P,'uReliefSurvey',[0,0,0,0]);
  gl.activeTexture(gl.TEXTURE0);
  // Fixed pier and moored lighter participate in the normal reflection pass.
  // Warm running lamp at home, paired green leading lights after the lens arrives.
  for(const port of HARBOURS){
    const work=harbourWorks[port.id], floating=port.id==='home';
    const x=Globe.dx(port.x-Waves.originX)+work.x,z=port.z-Waves.originZ+work.z;
    if(Math.hypot(x-eye[0],z-eye[2])>1200 || !inView(vp,x,z,work.gangway+11,13)) continue;
    const h=floating?Waves.height(x,z):0;
    const roll=floating?clamp((Waves.height(x+2,z)-Waves.height(x-2,z))/4,-.13,.13):0;
    const pitch=floating?clamp((Waves.height(x,z-6)-Waves.height(x,z+6))/12,-.13,.13):0;
    const model=M4.trs([x,h,z],0,pitch,roll);
    const fitted=!!Ledger.state?.freight?.lensInstalled;
    const escort=FogVoyage.live;
    // Before the lens delivery the keeper puts one low oil wick in the near
    // pier housing for the returning fishing boat. The paired greens stay earned.
    const wick=!floating && !fitted && escort?.stage==='escort' && escort.leg===FogWater.routes[escort.route].length-1;
    const colour=floating||wick?[1,.59,.22]:[.19,1,.60];
    const lamps=work.lamps.map(p=>M4.xform(model,p));
    const signal=fitted&&!floating?Freight.lampSignal():0;
    const intensity=floating || fitted ? S.lanternOn+signal : (wick ? .72*S.lanternOn : 0);
    const secondary=fitted?intensity:0;
    setU(P,'uModel',model);setU(P,'uLanternCol',colour);setU(P,'uLanternOn',intensity);
    setU(P,'uLanternPos',lamps[0]); setU(P,'uSecondLamp',lamps[1]?[...lamps[1],secondary]:[0,0,0,0]);
    gl.bindVertexArray(work.mesh.vao);gl.drawArrays(gl.TRIANGLES,0,work.mesh.count);
    ShoreSalvage.drawRack(P,port,work,model);
    if(!mirrored) for(let i=0;i<lamps.length;i++){
      const power=i===0?intensity:secondary;
      if(power>.05) lights.push({harbour:true,p:lamps[i],colour,intensity:power});
    }
  }
  setU(P,'uSecondLamp',[0,0,0,0]);
  setU(P,'uLanternCol',[1,.79,.48]);
  for (const light of lights) {
    if(light.harbour || light.vessel) continue;
    const bearing=Math.atan2(eye[0]-light.p[0],eye[2]-light.p[2]);
    // One sweep per revolution. The coast bears a faint pilot between flashes.
    light.fl=Math.pow(Math.max(0,Math.cos((S.t+light.ph)*.8-bearing)),12);
    setU(P,'uLanternPos',[light.p[0],light.p[1]+lighthouseLensY,light.p[2]]);
    setU(P,'uModel',M4.trs(light.p,0,0,0)); setU(P,'uLanternOn',S.lanternOn*(.045+3.1*light.fl));
    gl.bindVertexArray(lightMesh.vao); gl.drawArrays(gl.TRIANGLES,0,lightMesh.count);
  }
  return lights;
}

function drawFilteredRigging(W, lightVP, lantern) {
  const p=PR.rigging; gl.useProgram(p.p);
  boatCommon(p,W,lantern);
  if(Boat.ship.id==='black-pearl') setU(p,'uWet',Boat.wet*.19);
  setU(p,'uModel',Boat.model); setU(p,'uLightVP',lightVP);
  gl.uniform1i(p.u.uBoatShadow,5); gl.uniform1i(p.u.uSkyReflection,4);
  setU(p,'uViewport',[RT.w,RT.h]); setU(p,'uFocalPixels',.5*RT.h/Math.tan(Cam.fov*.5));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  for (const strokes of [vessel.hull.stays,vessel.runningRig.strokes]) {
    if (!strokes) continue;
    gl.bindVertexArray(strokes.vao); gl.drawArraysInstanced(gl.TRIANGLES,0,6,strokes.count);
  }
  gl.disable(gl.BLEND);
}
function drawSpindrift(W, timer) {
  const dryWind=smooth(7.8,14.3,W.wind);
  const stormWind=smooth(6.8,11.25,W.wind)*Math.max(smooth(.16,.61,W.rain),smooth(.36,.75,W.storm),smooth(.33,.65,W.fogA));
  const saltation=Math.max(.035*smooth(6.3,8.8,W.wind)+.965*dryWind*dryWind,stormWind);
  const strength=saltation*smooth(.46,1.80,Waves.windSeaHeight);
  if (strength < .008) return;
  timer?.begin('spindrift');
  const P = PR.spindrift;
  gl.useProgram(P.p); Waves.bind(P);
  setU(P,'uVP',Cam.vp); setU(P,'uCamPos',Cam.pos);
  // Keep sub-metre release positions precise even far from the departure port.
  const gridX=Math.floor(Waves.originX/15), gridZ=Math.floor(Waves.originZ/15);
  setU(P,'uOrigin',[Waves.originX-gridX*15,Waves.originZ-gridZ*15]);
  setU(P,'uGridId',[gridX%131072,gridZ%131072]);
  setU(P,'uWind',[Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  setU(P,'uT',S.simT); setU(P,'uSeaHeight',Waves.Hs); setU(P,'uWindSpeed',W.wind);
  setU(P,'uStrength',strength); setU(P,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov)); setU(P,'uAspect',RT.w/RT.h);
  const tint=add3(scale3(Sky.ambTop,2.25),scale3(add3(Sky.sunCol,Sky.moonCol),.60));
  setU(P,'uTint',add3(tint,scale3([.66,.74,.86],Storm.flash)));
  gl.uniform1i(P.u.uCloudNoise,7); gl.bindVertexArray(emptyVAO);
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  const small=RT.w<700, aerosolLimit=small?30:48;
  const aerosolCount=Math.min(aerosolLimit,RT.profile.aerosol);
  const drops=Math.min(small?72:132,RT.profile.drops);
  setU(P,'uAerosolCount',aerosolCount); setU(P,'uDropStart',aerosolLimit);
  gl.drawArraysInstanced(gl.POINTS,0,aerosolCount+drops,21*21*2);
  timer?.end();
}

const nearShowerCells=new Float32Array(24);
function drawSeaMist(W, timer) {
  const fogBank=smooth(.12,.76,W.fogA), rainAir=smooth(.12,.94,W.rain);
  const moisture=Math.max(fogBank,rainAir);
  const humid=smooth(.02,.46,moisture);
  const reefSpray=Sky.mythBank*(1-Sky.mythReef)*smooth(.45,1.35,Waves.Hs);
  const spray=smooth(lerp(10.5,5.3,humid),lerp(20,16,humid),W.wind)*smooth(.6,2.8,Waves.Hs);
  const rainTransport=Weather.rainTransport();
  const eyeX=Globe.dx(Waves.originX+Cam.pos[0]-Weather.showerX);
  const eyeZ=Waves.originZ+Cam.pos[2]-Weather.showerZ;
  let nearCount=0;
  if(rainTransport[1]>.002) for(let i=0;i<Weather.showers.length;i+=4){
    const radius=Weather.showers[i+2], reach=radius/SHOWER_INV_WIDTH+NEAR_RAIN_LIMIT;
    const x=Weather.showers[i]-eyeX, z=Weather.showers[i+1]-eyeZ;
    if(Weather.showers[i+3]>.01 && x*x+z*z<reach*reach){
      const slot=4*nearCount++;
      nearShowerCells[slot]=x;
      nearShowerCells[slot+1]=z;
      nearShowerCells[slot+2]=radius;
      nearShowerCells[slot+3]=Weather.showers[i+3];
    }
  }
  if (spray*.6+moisture+reefSpray < .045 && !nearCount && rainTransport[0]<.000001) return false;
  timer?.begin('seaMist');
  resolveSea(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
  // A turn only moves the eye. Update the island's projected skyline when
  // the sun has moved by about one metre at the far edge of its shadow.
  if(Sky.pineDawn>.001 && dot3(Sky.sunDir,pineShadowSun)<.999994){
    gl.bindFramebuffer(gl.FRAMEBUFFER,pineShadowFBO); gl.viewport(0,0,pineShadowSize,pineShadowSize);
    const bake=PR.pineShadow; gl.useProgram(bake.p); setU(bake,'uLight',Sky.sunDir);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,pineIsland.mistHeights);
    gl.uniform1i(bake.u.uPineHeights,2); drawFS(); pineShadowSun=Sky.sunDir.slice();
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistFBO); gl.viewport(0,0,RT.mistW,RT.mistH);
  let P=PR.mist; gl.useProgram(P.p);
  setU(P,'uFogBank',[Globe.dx(sleeperBank.x-Waves.originX),sleeperBank.z-Waves.originZ,Sky.bankCloud,Sky.fogReach]);
  setU(P,'uTabletSpray',[Globe.dx(tabletSite.x-Waves.originX),tabletSite.z-Waves.originZ,reefSpray]);
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,RT.sceneDepth);gl.uniform1i(P.u.uDepth,0);
  gl.uniform1i(P.u.uNoise,7);
  const pineX=Globe.dx(pineIsland.x-Waves.originX), pineZ=pineIsland.z-Waves.originZ;
  setU(P,'uPineMist',[pineX,pineZ,Sky.pineDawn]);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,pineShadowTex); gl.uniform1i(P.u.uPineShadow,2);
  const clip=[Cam.proj[10],Cam.proj[14]];
  setU(P,'uProjZ',clip);setU(P,'uInvRotationVP',Cam.invVProt);setU(P,'uEye',Cam.pos);setU(P,'uForward',Cam.dir);
  setU(P,'uWorldOrigin',[Waves.originX%147456,Waves.originZ%147456]); setU(P,'uTravel',S.windTravel);
  setU(P,'uWind',[Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  const stillFog=smooth(.43,.82,W.fogA)*(1-smooth(.08,.42,W.rain))*(1-smooth(6,12,W.wind));
  setU(P,'uMist',[spray,fogBank,rainAir]);
  setU(P,'uRainTransport',rainTransport);
  if(nearCount) gl.uniform4fv(P.u.uNearShowers,nearShowerCells);
  gl.uniform1i(P.u.uNearShowerCount,nearCount);
  setU(P,'uRainCloudOff',S.cloudOff);
  setU(P,'uRainCloudWind',[Math.sin(Waves.windAng)*W.wind/16,Math.cos(Waves.windAng)*W.wind/16]);
  setU(P,'uRainAmbient',Sky.ambTop);
  setU(P,'uRainFog',Sky.fogCol);
  setU(P,'uRainNight',Sky.night);
  setU(P,'uCoastalFog',[Sky.bankCloud,stillFog]);setU(P,'uSea',Waves.Hs);
  for(let i=0;i<3;i++)setU(P,'uSwell'+i,Waves.uW.subarray(i*4,i*4+4));
  setU(P,'uPhase',[Waves.ph[0],Waves.ph[1],Waves.ph[2]]);
  const amb=Sky.ambTop, fog=Sky.fogCol, flash=Storm.flash;
  setU(P,'uSunDir',Sky.sunDir); setU(P,'uMoonDir',Sky.moonDir); setU(P,'uCloudBase',Sky.cloudBase);
  setU(P,'uSunCol',Sky.sunCol); setU(P,'uMoonCol',Sky.moonCol);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,reflectionTex); gl.uniform1i(P.u.uSkyReflection,4);
  setU(P,'uShade',add3(scale3(fog,.28),scale3(amb,.27)));
  setU(P,'uLit',add3(scale3(fog,.91),scale3(amb,1.05)));
  setU(P,'uMistBolt',[Math.sin(Storm.bolt[0]),Math.cos(Storm.bolt[0]),flash]);
  drawFS();
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.mistComposite);gl.viewport(0,0,RT.w,RT.h);
  P=PR.mistUp;gl.useProgram(P.p);gl.uniform1i(P.u.uDepth,0);setU(P,'uProjZ',clip);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,RT.mistTex);gl.uniform1i(P.u.uMistImage,1);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);drawFS();
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,RT.sceneFBO);gl.enable(gl.DEPTH_TEST);gl.disable(gl.BLEND);
  timer?.end();
  return true;
}
function sceneStorageRange(W) {
  const direct = smooth(.02,.20,Sky.sunDir[1]) * (1-smooth(.30,.78,Math.max(W.fogA,W.rain)));
  // A flash can cross the clipping threshold even under a dense rain deck.
  return 1.25+6.75*Math.max(direct,clamp(Storm.flash,0,1));
}
let wildlifeFrameTime = -1;
function render(omit, timer) {
  if(startupPrograms || runtimeHalted) return;
  resize();
  const W = Weather.cur;
  const templeX = Globe.dx(templeSite.x-Waves.originX), templeZ = templeSite.z-Waves.originZ;
  if (TempleView.active) {
    if (!HAS_FLOAT) setStorageRange(1.25);
    drawUndersea(templeX,templeZ);
    timer?.begin('postProcess');
    finishScene(W);
    timer?.end();
    return;
  }
  // Catch-up steps still advance every animal and water contact. Both views
  // share the final poses, including when a test or photo renders twice.
  if (wildlifeFrameTime !== S.simT || Schools.survey!==Fishing.shoals) {
    Fish.prepareInstances(); Schools.prepareUniforms();
    wildlifeFrameTime = S.simT;
  }
  WMap.update();
  StarTide.update(W);
  const templeVis = 1-smooth(150,230,Math.hypot(Cam.pos[0]-templeX,Cam.pos[2]-templeZ));
  const weatherVeil=elderWeather(W);
  gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_3D, cloudNoise);
  gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, WMap.tex); gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  if (!HAS_FLOAT) setStorageRange(sceneStorageRange(W));
  timer?.begin('showerAtlas');
  updateShowerAtlas();
  timer?.end();
  gl.activeTexture(gl.TEXTURE12); gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerLight);
  gl.activeTexture(gl.TEXTURE13); gl.bindTexture(gl.TEXTURE_2D_ARRAY,showerDepth);
  gl.activeTexture(gl.TEXTURE0);
  updateSkyReflection(timer);
  const lightDir = Sky.sunDir[1] >= Sky.moonDir[1] ? Sky.sunDir : Sky.moonDir;
  const lightProj = M4.ident();
  const span = Math.max(10, Boat.ship.length * 1.2);
  lightProj[0]=lightProj[5]=1/span; lightProj[10]=-2/180; lightProj[14]=-1;
  const target=[Boat.x,Boat.y+Boat.ship.length*.48,Boat.z];
  const lightVP=M4.mul(lightProj,M4.lookAt(add3(target,scale3(lightDir,35)),target,[0,1,0]));
  if (lightDir[1] > 0) {
    timer?.begin('vesselShadow');
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO); gl.viewport(0, 0, shadowSize, shadowSize);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    const caster=PR.shadow; gl.useProgram(caster.p);
    setU(caster,'uVP',lightVP); setU(caster,'uCamXZ',[Boat.x,Boat.z]); setU(caster,'uT',S.t);
    drawVessel(caster);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    timer?.end();
  }
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex);
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, shadowTex);
  const lanternPos = M4.xform(Boat.model, vessel.lantern);
  const flip = M4.ident(); flip[5] = -1;
  const wide = M4.ident(); wide[0] = wide[5] = .84;
  const mirrorVP = M4.mul(wide, M4.mul(Cam.vp, flip));
  Birds.build(Cam.vp, mirrorVP);
  timer?.begin('sceneReflection');
  gl.bindFramebuffer(gl.FRAMEBUFFER, RT.mirrorFBO); gl.viewport(0,0,RT.mirrorW,RT.mirrorH);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const mirrorEye=[Cam.pos[0],-Cam.pos[1],Cam.pos[2]];
  const coastFrameTime=performance.now();
  drawSurfaceObjects(mirrorVP, mirrorEye, lightVP, lanternPos, coastFrameTime, true);
  DriftIce.prepare();
  DriftIce.draw(mirrorVP,mirrorEye,true);
  drawVeils(mirrorVP,mirrorEye,true,weatherVeil);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D,RT.mirrorTex); gl.generateMipmap(gl.TEXTURE_2D);
  timer?.end();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, RT.ms || RT.sceneFBO); gl.viewport(0, 0, RT.w, RT.h);
  gl.disable(gl.BLEND); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  // Resolve the opaque island depths before shading water or the overlapping
  // ridges behind them, including multisample coverage along the shoreline.
  // Use the same survey fade, geomorph and clip plane in both draws.
  gl.colorMask(false,false,false,false);
  drawSurfaceObjects(Cam.vp,Cam.pos,lightVP,lanternPos,coastFrameTime,false,omit,true);
  gl.colorMask(true,true,true,true);
  timer?.begin('ocean');
  let P = PR.ocean; gl.useProgram(P.p); common(P);
  gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_2D,StarTide.tex || seaFilm); gl.uniform1i(P.u.uSwimmerMap,10);
  setU(P,'uSwimmerArea',[StarTide.cx-Waves.originX,StarTide.cz-Waves.originZ,1/StarTide.span,StarTide.visible]);
  SeaRegions.relativeBounds();
  gl.uniform4f(P.u.uInkBasin,Globe.dx(inkSeaMark.x-Waves.originX),inkSeaMark.z-Waves.originZ,
    1/inkSeaMark.along,1/inkSeaMark.across);
  gl.uniform4fv(P.u.uSeaArea,nearSeaBounds);
  if(P.u.uFarSeaArea) gl.uniform4fv(P.u.uFarSeaArea,distantSeaBounds);
  if(P.u.uSeaShape) gl.uniform4fv(P.u.uSeaShape,SeaRegions.shapes.subarray(0,P.u.uFarSeaArea?32:16));
  gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_2D,seaFilm); gl.uniform1i(P.u.uSeaFilm,9);
  // Keep the rain depth on unit 13 for the water, land and sky draws that follow.
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D,waveDetail); gl.uniform1i(P.u.uWaveDetail,1);
  gl.activeTexture(gl.TEXTURE0); gl.uniform1i(P.u.uBoatShadow, 5);
  gl.uniform1i(P.u.uSceneReflection,8); setU(P,'uReflectionVP',mirrorVP);
  setU(P,'uTrenchDay',templeDaylight()); setU(P,'uElderWeather',weatherVeil);
  setU(P, 'uTempleVis', templeVis); setU(P, 'uTempleXZ', [templeX,templeZ]);
  setU(P, 'uLightVP', lightVP); setU(P, 'uWindDir', [Math.sin(Waves.windAng),Math.cos(Waves.windAng)]);
  const oceanX=Math.round(Cam.pos[0]/.4)*.4,oceanZ=Math.round(Cam.pos[2]/.4)*.4;
  setU(P, 'uVP', Cam.vp); setU(P,'uCenter',[oceanX,oceanZ]);
  Waves.bind(P);
  setU(P, 'uWaterCol', W.water); setU(P, 'uSSSCol', W.sss); setU(P, 'uBioCol', BIO); setU(P, 'uShallow', W.shallow);
  setU(P, 'uLanternPos', lanternPos); setU(P, 'uLanternCol', scale3([1.0, 0.6, 0.26], 1.3 * S.lanternOn));
  const breakingWind = Waves.breakingWind;
  const fogSea=Sky.bankCloud*smooth(7.0,11.8,breakingWind);
  const spilling=smooth(7.0,13.8,breakingWind)*smooth(1.3,3.1,Waves.Hs)*smooth(.20,.78,W.storm);
  const shoalBreak=Sky.mythBank*smooth(.60,1.75,Waves.Hs)*smooth(1.5,6.4,breakingWind);
  setU(P, 'uGaleSea', [Math.max(smooth(8,16.5,breakingWind),fogSea*.92,spilling,shoalBreak*.90),
    Math.max(smooth(.20,.90,W.storm),fogSea*.83,shoalBreak*.66)]);
  const daySea=smooth(-.025,.17,Sky.sunDir[1])*(1-smooth(.18,.57,W.storm))*(1-smooth(.32,.83,W.fogA));
  setU(P,'uDaySea',[daySea,smooth(.55,6.9,W.wind),smooth(.43,.92,W.cloud)]);
  setU(P,'uGustWater',[Waves.originX%512-S.gust.shiftX,Waves.originZ%512-S.gust.shiftZ,
    W.storm,smooth(.8,4.2,W.wind)*(1-.43*smooth(11,24,W.wind))]);
  setU(P, 'uDetail', 1); setU(P, 'uFoamTh', lerp(-.6, .55, smooth(2, 16, breakingWind))); setU(P, 'uFoamAmt', Waves.foamAmount);
  setU(P, 'uStreak', smooth(11, 20, W.wind)); setU(P, 'uBio', W.bio * smooth(-0.02, -0.12, Sky.sunDir[1])); setU(P, 'uRain', W.rain);
  setU(P, 'uWaveH', Math.max(Waves.Hs * 0.5, 0.05)); setU(P, 'uRough', 0.02 * smooth(1, 8, W.wind) + W.rain * 0.06 + 0.04 * smooth(10, 18, W.wind));
  setU(P, 'uMirror', smooth(0.5, 0.12, Waves.Hs) * 0.85); setU(P, 'uWorldT', S.simT); setU(P, 'uWindTravel', [S.windTravel[0]%4096,S.windTravel[1]%4096]);
  gl.uniform4fv(P.u.uTrail, Trail.u); gl.uniform4uiv(P.u.uTrailFlow, Trail.flow); setU(P, 'uTrailN', Trail.n); setU(P, 'uTrailBounds', Trail.bounds);
  setU(P, 'uAftTaper', Boat.ship.sternTaper); setU(P,'uWaistRise',Boat.ship.waistRise || 0); setU(P, 'uCoaming', Boat.ship.coaming || 0);
  setU(P, 'uHullSize', [Boat.ship.beam/2.24, Boat.ship.depth, Boat.ship.length/7, Boat.ship.hullOffset]);
  setU(P, 'uBoatInv', Boat.inv); setU(P, 'uBoatPos', [Boat.x, Boat.y, Boat.z]);
  if(Boat.ship.hullOffset) setU(P,'uBridgeDeck',vessel.sprayPlatform);
  gl.uniform4fv(P.u.uBowHead,bowHead);
  gl.uniform2fv(P.u.uSternHead,Trail.sternHead);
  const IU = Islands.uniforms();
  gl.activeTexture(gl.TEXTURE11); gl.bindTexture(gl.TEXTURE_2D_ARRAY,shoreSurvey); gl.uniform1i(P.u.uShoreSurvey,11);
  gl.uniform1iv(P.u.uSurveyLayer,IU.survey); gl.activeTexture(gl.TEXTURE0);
  if (P.u.uIslA) { gl.uniform4fv(P.u.uIslA, IU.A); gl.uniform4fv(P.u.uIslB, IU.B); gl.uniform4fv(P.u.uIslC, IU.C); } setU(P, 'uIslN', IU.n);
  if (P.u.uSchool) gl.uniform4fv(P.u.uSchool, Schools.u);
  const swimmer=FishingVisual.waterAnimal();
  if(swimmer){
    const shape=swimmer.species.shape,width=FishingVisual.forms[shape]?.[0]??.186;
    setU(P,'uSwimmerLight',[swimmer.visibility ?? 1,swimmer.swim===undefined?0:
      clamp(1.35*swimmer.roll+.22*Math.sin(swimmer.swim),-1,1)]);
    setU(P,'uHookFish',[...swimmer.p,swimmer.length]);
    setU(P,'uHookHeading',[Math.sin(swimmer.yaw),Math.cos(swimmer.yaw),width,
      shape==='eel' ? -(swimmer.amplitude ?? (Fishing.phase==='landed'?.08:.14))
        : Number(shape==='marlin'||shape==='swordfish'||shape==='needle')]);
  }else setU(P,'uHookFish',[0,0,0,0]);
  setU(P, 'uWhale', Whales.shadow());
  setU(P,'uWhaleGlow',Whales.nearGlow);setU(P,'uWhaleImpact',Whales.impact);
  oceanMesh.draw(oceanX,oceanZ);
  timer?.end();
  DriftIce.draw(Cam.vp,Cam.pos,false);
  LanternJellies.draw(W);
  const lights = drawSurfaceObjects(Cam.vp, Cam.pos, lightVP, lanternPos, coastFrameTime, false, omit);
  // Opaque depth now rejects expensive sky/cloud samples behind the water and land.
  gl.depthMask(false);
  timer?.begin('sky');
  P = PR.sky; gl.useProgram(P.p); common(P);
  setU(P, 'uInvVP', Cam.invVProt); setU(P, 'uCamPos', [0,0,0]); drawFS();
  timer?.end();
  ElderGaze.testDepth();
  drawVeils(Cam.vp,Cam.pos,false,weatherVeil);
  const beacon = S.lanternOn;
  drawFilteredRigging(W,lightVP,lanternPos);
  const sceneResolved = drawSeaMist(W, timer);
  drawSpindrift(W, timer);
  // glows
  gl.enable(gl.BLEND); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
  if (beacon > .05 || lights.some(light=>light.harbour || light.vessel)) {
    P = PR.glow; gl.useProgram(P.p); setU(P, 'uVP', Cam.vp); setU(P, 'uEye',Cam.pos);
    const haze=Math.max(W.fogA,.7*W.rain), focal=.5*RT.h/Math.tan(Cam.fov*.5);
    setU(P,'uHaze',haze); setU(P,'uFocal',focal); setU(P,'uBeam',[0,0,0]);
    gl.bindVertexArray(emptyVAO);
    const toEye=Cam.pos.map((v,i)=>v-lanternPos[i]), range=Math.hypot(...toEye);
    // Place the wick at the near face of its glass, still behind any intervening rail or sail.
    setU(P,'uP',add3(lanternPos,scale3(toEye,.12/Math.max(range,.12))));
    setU(P,'uSize',Math.min(.09*RT.h,3.+focal*(.41+.28*haze)/Math.max(1.,range)));
    setU(P,'uCol',scale3([1.,.46,.14],beacon*.44*Math.exp(-range*W.fog)));
    gl.drawArrays(gl.POINTS,0,1);
    for (const L of lights) {
      if(L.harbour || L.vessel){
        const delta=Cam.pos.map((value,axis)=>value-L.p[axis]),d=Math.hypot(...delta);
        setU(P,'uP',add3(L.p,scale3(delta,.32/Math.max(1,d))));
        setU(P,'uSize',clamp(4+focal*.86/Math.max(1,d),5,32));
        setU(P,'uCol',scale3(L.colour,L.intensity*2.8*Math.exp(-d*W.fog)));
        gl.drawArrays(gl.POINTS,0,1);
        continue;
      }
      const gp=[L.p[0],L.p[1]+lighthouseLensY,L.p[2]];
      const towardEye=norm3([Cam.pos[0]-gp[0],Cam.pos[1]-gp[1],Cam.pos[2]-gp[2]]);
      if (L.d<2500) {
        const bearing=(S.t+L.ph)*.8, reach=310/(1.+W.fog*210.);
        setU(P,'uP',gp); setU(P,'uBeam',[reach*Math.sin(bearing),-.012*reach,reach*Math.cos(bearing)]);
        setU(P,'uCol',scale3([1.,.80,.57],beacon*(.025+.13*haze)*Math.exp(-L.d*W.fog)));
        gl.drawArrays(gl.POINTS,0,48);
        setU(P,'uBeam',[0,0,0]);
      }
      setU(P,'uP',add3(gp,scale3(towardEye,1.4)));
      const opticPixels=RT.h*.56/(Math.tan(Cam.fov*.5)*Math.max(20,L.d));
      setU(P,'uSize',Math.max(2,Math.min(12,opticPixels)+(4.+(18.+7.*haze)*Math.sqrt(L.fl))*RT.h/900));
      setU(P,'uCol',scale3([1,.79,.48],beacon*(.08+4.2*L.fl)*Math.exp(-L.d*W.fog*.8)));
      gl.drawArrays(gl.POINTS, 0, 1);
    }
  }
  if (W.rain > .001) {
    gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    P=PR.rain;gl.useProgram(P.p);setU(P,'uVP',Cam.vp);setU(P,'uCamPos',Cam.pos);
    const sheltered=Boat.ship.id==='junk' && (Cabin.active || Cabin.shift);
    setU(P,'uSheltered',+!!sheltered);
    if(sheltered) setU(P,'uShelterFromWorld',Boat.inv);
    setU(P,'uT',S.simT%256);setU(P,'uRain',W.rain);
    setU(P,'uViewport',[RT.w,RT.h]);setU(P,'uFocal',.5*RT.h/Math.tan(.5*Cam.fov));
    setU(P,'uTravel',[(S.windTravel[0]%4096)*4,(S.windTravel[1]%4096)*4]);
    setU(P,'uWindV',[Boat.tw[0]*.56,Boat.tw[1]*.56]);
    Waves.bind(P);
    const count=13200*Math.pow(W.rain,.82)*RT.profile.rain;
    setU(P,'uCol',scale3(mix3(Sky.ambTop,Sky.fogCol,.55),1.22));
    setU(P,'uRainKey',mix3(Sky.sunDir,Sky.moonDir,Sky.night));
    setU(P,'uRainDirect',add3(Sky.sunCol,Sky.moonCol));
    const bearing=Storm.bolt[0];
    setU(P,'uRainBolt',[Math.sin(bearing)*.982,.189,Math.cos(bearing)*.982,Storm.flash]);
    setU(P,'uCount',count);
    gl.bindVertexArray(emptyVAO);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,576+Math.ceil(count));
  }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const bio = W.bio * smooth(-0.02, -0.12, Sky.sunDir[1]);
  const sprayDirect=scale3(add3(Sky.sunCol,Sky.moonCol),1-bio);
  const diffuse=add3(scale3(Sky.ambTop,1.1*(1-bio)),scale3(BIO,bio*2.5));
  const mistColor=add3(diffuse,scale3(sprayDirect,.5));
  const sprayAmbient=add3(add3(diffuse,scale3(Sky.fogCol,.14+2.2*W.storm)),scale3([.58,.68,.85],Storm.flash));
  const sprayLight=add3(sprayAmbient,scale3(sprayDirect,.5));
  if (Spray.sheetCount) {
    P = PR.bowSheets; gl.useProgram(P.p); setU(P, 'uVP', Cam.vp); setU(P, 'uCol', sprayLight);
    setU(P,'uWater',mix3(scale3(Sky.ambTop,.40),W.water,.35));
    gl.bindVertexArray(Spray.sheetVAO); gl.bindBuffer(gl.ARRAY_BUFFER, Spray.sheetBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, Spray.sheets, 0, Spray.sheetCount * 16);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 20 * 7 * 6, Spray.sheetCount);
  }
  Fish.drawRings(sprayLight);
  Spray.drawOverBow(sprayAmbient,sprayDirect);
  Whales.drawBreaths(omit);
  P = PR.pts; gl.useProgram(P.p); setU(P, 'uVP', Cam.vp); setU(P, 'uCamPos', Cam.pos); setU(P, 'uPixH', RT.h / (2 * Math.tan(Cam.fov / 2)));
  setU(P,'uWhaleImpact',Whales.impact);
  setU(P, 'uViewport', [RT.w, RT.h]);
  setU(P, 'uCol', mistColor); setU(P, 'uBowCol', sprayLight);
  gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Spray.p);
  gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[1]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Spray.sz);
  gl.bindBuffer(gl.ARRAY_BUFFER, Spray.mesh.bufs[2]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, Spray.v);
  gl.bindVertexArray(Spray.mesh.vao); gl.drawArrays(gl.POINTS, 0, SPRAY_N);
  gl.disable(gl.BLEND); gl.depthMask(true);
  timer?.begin('postProcess');
  finishScene(W,sceneResolved);
  timer?.end();
}
function resolveSea(mask) {
  // Single-sample drivers already drew into the composite textures.
  if (!RT.ms) return;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER,RT.ms); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER,RT.sceneFBO);
  gl.blitFramebuffer(0,0,RT.w,RT.h,0,0,RT.w,RT.h,mask,gl.NEAREST);
}
function finishScene(W,sceneResolved=false) {
  let P;
  const sun=Sky.sunDir;
  const cloudBreaks=smooth(.15,.54,W.cloud)*(1-smooth(.68,.97,W.cloud));
  const humidAir=.18+.60*cloudBreaks+.72*W.skyFog;
  const air=!TempleView.active && sun[1]>.018
      ? .00029*humidAir*smooth(.018,.085,sun[1])*(1-smooth(.30,.85,W.rain)) : 0;
  if (!sceneResolved) {
    resolveSea(gl.COLOR_BUFFER_BIT|(air>0?gl.DEPTH_BUFFER_BIT:0));
  }
  gl.disable(gl.DEPTH_TEST);
  ElderGaze.remember();
  const B = RT.bl;
  gl.bindFramebuffer(gl.FRAMEBUFFER, B[0].f); gl.viewport(0, 0, B[0].w, B[0].h);
  P = PR.bright; gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.sceneTex); gl.uniform1i(P.u.uTex, 0); setU(P, 'uTh', 1.1 / Sky.expo); drawFS();
  P = PR.down; gl.useProgram(P.p);
  for (let i = 1; i < B.length; i++) { gl.bindFramebuffer(gl.FRAMEBUFFER, B[i].f); gl.viewport(0, 0, B[i].w, B[i].h); gl.bindTexture(gl.TEXTURE_2D, B[i - 1].t); gl.uniform1i(P.u.uTex, 0); drawFS(); }
  P = PR.up; gl.useProgram(P.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = B.length - 1; i > 0; i--) { gl.bindFramebuffer(gl.FRAMEBUFFER, B[i - 1].f); gl.viewport(0, 0, B[i - 1].w, B[i - 1].h); gl.bindTexture(gl.TEXTURE_2D, B[i].t); gl.uniform1i(P.u.uTex, 0); setU(P, 'uW', 0.85); drawFS(); }
  gl.disable(gl.BLEND);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, RT.w, RT.h);
  P = PR.comp; gl.useProgram(P.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, RT.sceneTex); gl.uniform1i(P.u.uScene, 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B[0].t); gl.uniform1i(P.u.uBloom, 1);
  ElderGaze.bind(P);
  setU(P,'uAir',air);
  gl.uniform1i(P.u.uDepth,2); gl.uniform1i(P.u.uSkyReflection,4);
  if(air>0){
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D,RT.sceneDepth);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D,reflectionTex);
    setU(P,'uInvRotationVP',Cam.invVProt); setU(P,'uForward',Cam.dir);
    setU(P,'uProjZ',[Cam.proj[10],Cam.proj[14]]); setU(P,'uCloudBase',Sky.cloudBase);
    setU(P,'uSunDir',sun); setU(P,'uShaftLight',scale3(Sky.sunCol,.105+.18*(1-smooth(.12,.60,sun[1]))));
  }
  gl.activeTexture(gl.TEXTURE0);
  setU(P, 'uExpo', Sky.expo); setU(P, 'uBloomK', 0.06); setU(P, 'uSat', W.sat);
  setU(P, 'uLift', W.lift); setU(P, 'uGain', W.gain);
  drawFS();
  // Independently rendered shipyard cards use unit exposure.
  if (!HAS_FLOAT) setStorageRange(1);
  if(!scenePresented && !runtimeHalted && !gl.isContextLost()){
    scenePresented=true;
    bootRoot.dataset.boot='ready';
    if (recoveredVoyage) {
      try {
        const state={...history.state};
        delete state.loneSailPosition;
        history.replaceState(state,'');
      } catch {}
      UI.toast('已接回中断时的船位');
    }
    bootRoot.removeAttribute('data-departing');
    window.removeEventListener('error',startupError);
    bootStatus('海面就绪',linkedPrograms+2,linkedPrograms+2);
  }
}
