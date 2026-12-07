// Runs before the classic game: a canvas can only ever belong to one graphics API.
const requestedRenderer = ['webgpu', 'forceWebGL'].includes(bootQuery.get('renderer'))
  ? bootQuery.get('renderer') : 'legacy';
const previousRenderer = history.state?.loneSailRenderer;
const rendererResume = previousRenderer?.requested === requestedRenderer ? previousRenderer : null;
// The two authored underwater starts require native water-column rendering.
const nativeStart = ['19', '20'].includes(bootQuery.get('scene'));
const initialRenderer = graphicsRecoveryMode || nativeStart ? 'legacy' : (rendererResume?.next || requestedRenderer);
const needsRendererPreparation = initialRenderer === 'webgpu' || initialRenderer === 'forceWebGL';
let voyageRenderer = null;
let pendingRendererLoss;
let useLegacyGraphics = true;
const rendererInfo = window.LoneSailRenderer = {
  requested: requestedRenderer, actual: null,
  fallbackReason: rendererResume?.reason || (requestedRenderer === 'legacy' ? null :
    graphicsRecoveryMode ? 'graphics-safe' : nativeStart ? 'underwater scene' : null),
  capabilities: {}, revision: null
};

async function prepareVoyageRenderer() {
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
      useLegacyGraphics = false;
      rendererInfo.capabilities = adapter.capabilities;
      rendererInfo.revision = adapter.capabilities.threeRevision;
      if (requested === 'webgpu' && adapter.backend !== 'webgpu')
        rendererInfo.fallbackReason = 'Three.js selected WebGL2';
      return;
    } catch (error) {
      adapter?.dispose();
      rendererInfo.fallbackReason = [rendererInfo.fallbackReason, requested + ': ' + error.message].filter(Boolean).join(' / ');
      // A failed init may already have acquired a context on this element.
      target.replaceWith(target.cloneNode(false));
    }
  }
}
