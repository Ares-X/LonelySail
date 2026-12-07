let harbourRenderer;

let departureResourcesReady=false;

function finishVoyageStartup() {
  if (!scenePresented || !departureResourcesReady || runtimeHalted || bootRoot.dataset.boot!=='loading') return;
  bootRoot.dataset.boot='ready';
  resetVoyageClock();
  if (recoveredVoyage) {
    clearGraphicsVoyage();
    UI.toast('已接回中断时的船位');
  }
  if (queuedDeparture) setSail(true);
  consumeRecoveredDeparture();
  bootRoot.removeAttribute('data-departing');
  window.removeEventListener('error',startupError);
  bootStatus('海面就绪',1,1);
}

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  scenePresented=true;
  bootRoot.setAttribute('data-scene-presented','');
  refreshDepartureWeather();
  bootWork('renderer','海面就绪',1,1);
  finishVoyageStartup();
}

function render(omit, timer) {
  const presented=drawVoyageFrame(omit,timer) && !gl.isContextLost();
  if (presented && !spectatorMode) markScenePresented();
  return presented;
}

function initializeHarbourRenderer() {
  harbourRenderer = VoyageScene.createHarbourRenderer(harbourRendererOptions());
  const capabilities = harbourRenderer.capabilities;
  const info = Object.freeze({
    actual:'three-webgl2', revision:capabilities.threeRevision,
    capabilities:Object.freeze({...capabilities, sceneColor:COLOR_FORMAT_NAME})
  });
  Object.defineProperty(window,'LonelySailRenderer',{value:info, enumerable:true});
}

function startVoyageRenderer() {
  const resources=Promise.all([window.voyageAssetsReady, coastMaterials.prepared, Snd.prepareFoley()]);
  resources.then(()=>{
    departureResourcesReady=true;
    finishVoyageStartup();
  }).catch(error=>{
    if (!runtimeHalted) haltVoyage('航行资源未能载入。请检查网络后刷新页面。', error.stack || String(error));
  });
  startGameWebGL(() => {
    initializeHarbourRenderer();
    const game={warm,step,render,Cam,Boat,Weather,Sky,Waves,Fish,Fishing,Birds,Whales,Islands,Schools,S,WMap,Globe,SeaRegions,Chart};
    if (byId('fleet').open) showDockModels();
    if (QS.has('test')) {
      running=false;
      resize();
      // Test drivers supply their own frames once the same assets are ready.
      resources.then(()=>{
        if (runtimeHalted) return;
        bootRoot.setAttribute('data-manual-frames','');
        window.GAME=game;
      },()=>{});
    } else {
      window.GAME=game;
      requestAnimationFrame(frame);
    }
  });
}
