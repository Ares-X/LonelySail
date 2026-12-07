import { runtimeHalted } from '../startup/runtime-status.js';
import { bootRoot, bootStatus, consumeRecoveredDeparture, startupError } from '../startup/cover-state.js';
import { COLOR_FORMAT_NAME, gl } from './context.js';
import { byId } from '../ui/dom.js';
import { QS } from '../voyage/catalog.js';
import { createHarbourRenderer } from './scene/index.js';
import { recoveredVoyage } from '../voyage/routes.js';
import { resize } from './targets.js';
import { UI } from '../ui/hud.js';
import { harbourRendererOptions } from './harbour-pass.js';
import { showDockModels } from './passes/dock-preview.js';
import { startGameWebGL } from './startup.js';
import { drawVoyageFrame } from './frame.js';
import { clearGraphicsVoyage } from '../voyage/position.js';
import { frame, presentFirstFrame, scenePresented, stopAnimationLoop } from '../startup/frame-loop.js';

let harbourRenderer;
let rendererReady=false, rendererInfo=null;

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  presentFirstFrame();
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
    harbourRenderer = createHarbourRenderer(harbourRendererOptions());
    const capabilities = harbourRenderer.capabilities;
    rendererInfo = Object.freeze({
      actual:'three-webgl2', revision:capabilities.threeRevision,
      capabilities:Object.freeze({...capabilities, sceneColor:COLOR_FORMAT_NAME})
    });
    rendererReady=true;
    if (byId('fleet').open) showDockModels();
    if (QS.has('test')) {
      stopAnimationLoop();
      resize();
      // QA drives the helm and chooses when to present the first frame.
      bootRoot.setAttribute('data-manual-frames','');
    } else {
      requestAnimationFrame(frame);
    }
  });
}

export { harbourRenderer, render, rendererInfo, rendererReady, startVoyageRenderer };
