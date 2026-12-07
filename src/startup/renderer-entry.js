// Runs before the classic game: a canvas can only ever belong to one graphics API.
// Only these authored routes have their defining scenery in the prototype.
// Plain harbour departures and open-water voyages can use either backend.
const experimentRoutes = ['01','02','03','04','05','07','09','11','12','13'];
const sceneId = bootQuery.get('scene');
const modernRequest = requestedRenderer === 'webgpu' || requestedRenderer === 'forceWebGL';
let nativeSceneReason = null;
if (modernRequest) {
  if (sceneId && !experimentRoutes.includes(sceneId)) nativeSceneReason = 'native route: ' + sceneId;
  else if (!sceneId && bootQuery.get('encounter') === 'rlyeh') nativeSceneReason = 'native encounter: rlyeh';
}
const initialRenderer = graphicsRecoveryMode || nativeSceneReason ? 'legacy' : (rendererResume?.next || requestedRenderer);
const needsRendererPreparation = initialRenderer !== 'legacy';
let classicHarbourFactory = null, classicHarbourRenderer = null;
let voyageRenderer = null;
let pendingRendererLoss;
let useGameWebGL = true;
const rendererInfo = window.LoneSailRenderer = {
  requested: requestedRenderer, actual: null,
  fallbackReason: rendererResume?.reason || (requestedRenderer === 'legacy' ? null :
    graphicsRecoveryMode ? 'graphics-safe' : nativeSceneReason),
  capabilities: {}, revision: null
};

async function prepareVoyageRenderer() {
  if (initialRenderer === 'classic') {
    try { classicHarbourFactory = await loadClassicHarbourRenderer(); }
    catch (error) { rendererInfo.fallbackReason = 'Three WebGLRenderer: ' + error.message; }
    return;
  }
  let factory;
  try {
    factory = await loadThreeExperiment();
  } catch (error) {
    rendererInfo.fallbackReason = 'Three.js: ' + error.message;
    return;
  }
  const attempts = initialRenderer === 'webgpu' ? ['webgpu', 'forceWebGL'] : ['forceWebGL'];
  for (const requested of attempts) {
    const target = document.getElementById('c');
    let adapter, lost;
    try {
      adapter = await factory.createRenderer({canvas:target, requested, onLost(reason) {
        lost = String(reason);
        if (adapter && voyageRenderer === adapter) {
          if (typeof requestLegacyGraphics === 'function') requestLegacyGraphics(lost);
          else pendingRendererLoss = lost;
        }
      }});
      if (lost) throw Error(lost);
      voyageRenderer = adapter;
      useGameWebGL = false;
      rendererInfo.capabilities = adapter.capabilities;
      rendererInfo.revision = adapter.capabilities.threeRevision;
      if (requested === 'webgpu' && adapter.backend !== 'webgpu')
        rendererInfo.fallbackReason = 'Three.js selected WebGL2';
      return;
    } catch (error) {
      try { await adapter?.dispose(); }
      catch (disposeError) { console.warn('renderer disposal', disposeError); }
      rendererInfo.fallbackReason = [rendererInfo.fallbackReason, requested + ': ' + error.message].filter(Boolean).join(' / ');
      // A failed init may already have acquired a context on this element.
      target.replaceWith(target.cloneNode(false));
    }
  }
}
