// The fixed pier, floating lighter and lighthouse are opaque surface objects.
// Both backends submit them at the same place after the ocean / coastal scenery.
// The native island-only depth prepass and the later lamp-glow pass stay separate.
function classicHarbourOptions() {
  return {
    canvas, gl, vertexShader:VS_BOAT, fragmentShader:sceneFragmentSource(FS_BOAT),
    meshes:[...harbourScenePorts.map(port=>port.mesh),lightMesh],
    initializeProgram(p) {
      const u=loadUniformLocations(p);
      if (!HAS_FLOAT) gl.uniformBlockBinding(p,gl.getUniformBlockIndex(p,'ColorStorage'),colorStorageBinding);
      gl.useProgram(p);
      gl.uniform1i(u.uSkyReflection,4);
      gl.uniform1i(u.uBoatShadow,5);
      gl.uniform1i(u.uCoastSurface,6);
      gl.uniform1i(u.uIslandReliefMap,14);
      gl.uniform1i(u.uLastReliefMap,15);
      return {p,u};
    }
  };
}

const warmHarbourLight=[1,.59,.22], greenHarbourLight=[.19,1,.60], towerLight=[1,.79,.48];
const unlitSecondLamp=[0,0,0,0];

function lightHarbourPort(object) {
  const floating=object.port.id==='home', fitted=!!Ledger.state?.freight?.lensInstalled;
  const escort=FogVoyage.live;
  // Before the lens is fitted the escort can earn a single guiding oil wick.
  const wick=!floating && !fitted && escort?.stage==='escort' && escort.leg===FogWater.routes[escort.route].length-1;
  const light=object.light;
  light.colour=floating||wick ? warmHarbourLight : greenHarbourLight;
  const signal=fitted&&!floating ? Freight.lampSignal() : 0;
  light.intensity=floating || fitted ? S.lanternOn+signal : (wick ? .72*S.lanternOn : 0);
  const second=object.lamps[1];
  if (second) {
    for (let axis=0;axis<3;axis++) light.secondLamp[axis]=second[axis];
    light.secondLamp[3]=fitted ? light.intensity : 0;
  }
}

function bindHarbourObject(P,object) {
  const {model,light}=object;
  setU(P,'uModel',model); setU(P,'uLanternCol',light.colour);
  setU(P,'uLanternOn',light.intensity); setU(P,'uLanternPos',light.lamp);
  setU(P,'uSecondLamp',light.secondLamp);
}

function bindClassicHarbourPass(P,pass) {
  // Same shader and texture slots as the native vessel material. State that
  // the native program already owns has to be populated on Three's program.
  gl.useProgram(P.p);
  const W=Weather.cur;
  boatCommon(P,W,pass.lanternPos);
  setU(P,'uVP',pass.vp); setU(P,'uCamPos',pass.eye);
  setU(P,'uLightVP',pass.lightVP); setU(P,'uReflectionPass',+pass.mirrored);
  setU(P,'uApparent',Boat.apparent); setU(P,'uRigKind',-1);
  setU(P,'uWashStation',1/waterplanes.get(Boat.ship)[0].z);
  setU(P,'uHullWash',Boat.hullWash || dryWash);
  setU(P,'uBreakerReach',.36+.65*Math.min(Waves.Hs,3.8));
  setU(P,'uWet',W.rain*.65);
  gl.uniform1i(P.u.uSurfaceReady,+coastMaterials.ready);
}

function drawHarbourPass(P,objects,pass) {
  if (classicHarbourRenderer) {
    try {
      classicHarbourRenderer.drawPass({
        objects,framebuffer:pass.framebuffer,width:pass.width,height:pass.height,mirrored:pass.mirrored,
        writePassUniforms:program=>bindClassicHarbourPass(program,pass),
        writeObjectUniforms:bindHarbourObject
      });
      if (objects.length) gl.useProgram(P.p);
      return;
    } catch (error) {
      disableClassicHarbour(error);
      // The material is opaque and uses LEQUAL. Replaying these objects onto
      // the existing attachments also recovers a partially submitted pass.
      gl.bindFramebuffer(gl.FRAMEBUFFER,pass.framebuffer);
      gl.viewport(0,0,pass.width,pass.height);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
      gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.activeTexture(gl.TEXTURE0);
      gl.clearColor(0,0,0,pass.mirrored?0:1); gl.useProgram(P.p);
    }
  }
  for (const object of objects) {
    bindHarbourObject(P,object);
    gl.bindVertexArray(object.mesh.vao);
    gl.drawArrays(gl.TRIANGLES,0,object.mesh.count);
  }
}

// Reused synchronously by both colour passes. Each record has its own model
// and stable instance key. The signal lamps also illuminate the berth's cargo.
const harbourPassObjects=[];
function drawHarbourObjects(P,pass,lights) {
  const {vp,eye,frameTime,mirrored}=pass, objects=harbourPassObjects;
  objects.length=0;
  pass.framebuffer=mirrored ? RT.mirrorFBO : RT.ms || RT.sceneFBO;
  pass.width=mirrored ? RT.mirrorW : RT.w;
  pass.height=mirrored ? RT.mirrorH : RT.h;
  for (const port of harbourScenePorts) {
    if (!visibleHarbourPort(port,eye,vp,frameTime)) continue;
    lightHarbourPort(port);
    objects.push(port);
    ShoreSalvage.collectRack(port,objects);
    if (!mirrored) for (const [i,p] of port.lamps.entries()) {
      const intensity=i===0 ? port.light.intensity : port.light.secondLamp[3];
      if (intensity>.05) lights.push({harbour:true,p,colour:port.light.colour,intensity});
    }
  }
  for (const beacon of lights) {
    if (beacon.harbour || beacon.vessel) continue;
    const [x,y,z]=beacon.p, bearing=Math.atan2(eye[0]-x,eye[2]-z);
    beacon.fl=Math.pow(Math.max(0,Math.cos((S.t+beacon.ph)*.8-bearing)),12);
    objects.push({key:beacon.key,name:'灯塔',mesh:lightMesh,model:M4.trs(beacon.p,0,0,0),
      light:{colour:towerLight,lamp:[x,y+lighthouseLensY,z],intensity:S.lanternOn*(.045+3.1*beacon.fl),secondLamp:unlitSecondLamp}});
  }
  drawHarbourPass(P,objects,pass);
}
