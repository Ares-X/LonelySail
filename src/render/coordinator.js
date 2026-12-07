let harbourRenderer;

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  scenePresented = true;
  bootRoot.dataset.boot = 'ready';
  if (recoveredVoyage) {
    clearGraphicsVoyage();
    UI.toast('已接回中断时的船位');
  }
  consumeRecoveredDeparture();
  bootRoot.removeAttribute('data-departing');
  window.removeEventListener('error', startupError);
  bootStatus('海面就绪', 1, 1);
}

function render(omit, timer) {
  if (drawVoyageFrame(omit,timer) && !gl.isContextLost()) markScenePresented();
}

function startVoyageRenderer() {
  startGameWebGL(() => {
    harbourRenderer = VoyageScene.createHarbourRenderer(harbourRendererOptions());
    const capabilities = harbourRenderer.capabilities;
    const info = Object.freeze({
      actual:'three-webgl2', revision:capabilities.threeRevision,
      capabilities:Object.freeze({...capabilities, sceneColor:COLOR_FORMAT_NAME})
    });
    Object.defineProperty(window,'LonelySailRenderer',{value:info, enumerable:true});
    window.GAME = {warm, step, render, Cam, Boat, Weather, Sky, Waves, Fish, Fishing, Birds, Whales, Islands, Schools, S, WMap, Globe, SeaRegions, Chart};
    if (byId('fleet').open) showDockModels();
    if (QS.has('test')) {
      running = false;
      resize();
      // QA drives the helm and chooses when to present the first frame.
      bootRoot.setAttribute('data-manual-frames','');
    } else {
      requestAnimationFrame(frame);
    }
  });
}
