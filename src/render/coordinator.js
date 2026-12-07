// Both renderers consume the same completed simulation step. The snapshot is
// borrowed synchronously; adapters must not advance its clocks or edit it.
function voyageRenderFrame() {
  return {width:RT.w, height:RT.h, simT:S.simT, camera:Cam, waves:Waves,
    sky:Sky, weather:Weather.cur, boat:Boat, vessel, cloudOff:S.cloudOff, windTravel:S.windTravel,
    harbourScene:candidateHarbourScene()};
}

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  scenePresented = true;
  bootRoot.dataset.boot = 'ready';
  if (recoveredVoyage || rendererResume?.action || rendererResume?.departing) {
    try {
      const state = {...history.state};
      delete state.loneSailPosition;
      if (rendererResume) state.loneSailRenderer = {...rendererResume, action:null, departing:false};
      history.replaceState(state, '');
    } catch {}
    if (recoveredVoyage) UI.toast('已接回中断时的船位');
    if (useGameWebGL && rendererResume?.action) queueMicrotask(() => resumeRendererAction(rendererResume.action));
  }
  bootRoot.removeAttribute('data-departing');
  window.removeEventListener('error', startupError);
  bootStatus('海面就绪', 1, 1);
}

function render(omit, timer) {
  if (useGameWebGL) {
    if (renderGameWebGL(omit, timer) && !gl.isContextLost()) markScenePresented();
    return;
  }
  if (!voyageRenderer || runtimeHalted) return;
  resize();
  voyageRenderer.render(voyageRenderFrame());
}

function voyageRendererReady() {
  if (runtimeHalted) return;
  window.GAME = {warm, step, render, Cam, Boat, Weather, Sky, Waves, Fish, Fishing, Birds, Whales, Islands, Schools, S, WMap, Globe, SeaRegions, Chart};
  if (byId('fleet').open) showDockModels();
  if (QS.has('test')) {
    running = false;
    resize();
  } else {
    startVoyageLoop();
  }
}

// The classic renderer submits harbour meshes inside the game's WebGL frame graph.
// On a failed port draw the game can submit the same mesh to the same attachments.
function disableClassicHarbour(error) {
  const adapter = classicHarbourRenderer;
  classicHarbourRenderer = null;
  rendererInfo.actual = 'legacy';
  rendererInfo.revision = null;
  rendererInfo.capabilities = {sceneColor:COLOR_FORMAT_NAME};
  rendererInfo.fallbackReason = 'Three WebGLRenderer: ' + (error?.message || error);
  try { adapter?.dispose(); }
  catch (disposeError) { console.warn('harbour renderer disposal', disposeError); }
}

function startHarbourScene() {
  rendererInfo.actual = 'legacy';
  rendererInfo.capabilities = {sceneColor:COLOR_FORMAT_NAME};
  if (classicHarbourFactory) {
    try {
      classicHarbourRenderer = classicHarbourFactory.createClassicHarbourRenderer(classicHarbourOptions());
      rendererInfo.actual = 'classic';
      rendererInfo.revision = classicHarbourRenderer.capabilities.threeRevision;
      rendererInfo.capabilities = {...classicHarbourRenderer.capabilities, sceneColor:COLOR_FORMAT_NAME};
    } catch (error) { disableClassicHarbour(error); }
  }
  voyageRendererReady();
}

async function startVoyageRenderer() {
  if (useGameWebGL) {
    startGameWebGL(startHarbourScene);
    return;
  }
  const adapter = voyageRenderer;
  try {
    if (pendingRendererLoss) throw Error(pendingRendererLoss);
    const limit = adapter.capabilities.maxTextureDimension2D;
    if (limit) RT.maxExtent = [limit, limit];
    resize();
    bootStatus('正在绘制海面');
    await adapter.firstFrame(voyageRenderFrame());
    if (runtimeHalted) return;
    rendererInfo.actual = adapter.backend === 'webgpu' ? 'webgpu' : 'three-webgl2';
    markScenePresented();
    voyageRendererReady();
  } catch (error) {
    const retry = adapter.backend === 'webgpu' ? 'forceWebGL' : 'legacy';
    await restartWithRenderer(retry, '首帧失败 · ' + error.message);
  }
}
