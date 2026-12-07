import { spectatorMode } from '../startup/page-mode.js';
import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';
import {
  bootRoot, bootStatus, bootWork, consumeRecoveredDeparture, getAssetsReady, isDepartureQueued, startupError
} from '../startup/cover-state.js';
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
import { frame, presentFirstFrame, resetVoyageClock, scenePresented, stopAnimationLoop } from '../startup/frame-loop.js';
import { refreshDepartureWeather } from '../startup/departure-preview.js';
import { setSail } from '../startup/voyage.js';
import { Snd } from '../audio/soundscape.js';
import { coastMaterials } from './static-targets.js';

let harbourRenderer;
let rendererReady=false, rendererInfo=null;
let departureResourcesReady=false;
const bootTrace=QS.get('boottrace')==='1';

function traceBoot(stage) {
  if (!bootTrace) return;
  try { performance.mark('ls.boot.'+stage); }
  catch { /* Diagnostics must not interfere with startup. */ }
}

function finishVoyageStartup() {
  if (!scenePresented || !departureResourcesReady || runtimeHalted || bootRoot.dataset.boot!=='loading') return;
  bootRoot.dataset.boot='ready';
  traceBoot('ready');
  resetVoyageClock();
  if (recoveredVoyage) {
    clearGraphicsVoyage();
    UI.toast('已接回中断时的船位');
  }
  if (isDepartureQueued()) setSail(true);
  consumeRecoveredDeparture();
  bootRoot.removeAttribute('data-departing');
  window.removeEventListener('error',startupError);
  bootStatus('海面就绪',1,1);
}

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  presentFirstFrame();
  bootRoot.setAttribute('data-scene-presented','');
  traceBoot('first-scene');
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
  harbourRenderer = createHarbourRenderer(harbourRendererOptions());
  const capabilities = harbourRenderer.capabilities;
  rendererInfo = Object.freeze({
    actual:'three-webgl2', revision:capabilities.threeRevision,
    capabilities:Object.freeze({...capabilities, sceneColor:COLOR_FORMAT_NAME})
  });
}

function startVoyageRenderer(modelsReady) {
  traceBoot('start');
  const branches=[getAssetsReady(), modelsReady, coastMaterials.prepared, Snd.prepareFoley()];
  const resources=Promise.all(branches);
  resources.then(()=>{
    departureResourcesReady=true;
    finishVoyageStartup();
  }).catch(error=>{
    if (!runtimeHalted) haltVoyage('航行资源未能载入。请检查网络后刷新页面。', error.stack || String(error));
  });
  if (bootTrace) {
    const names=['assets','models','coast','foley'];
    branches.forEach((branch,index)=>{
      const name=names[index];
      branch.then(()=>traceBoot(name+'.resolved'),()=>traceBoot(name+'.rejected'));
    });
  }
  startGameWebGL(() => {
    initializeHarbourRenderer();
    traceBoot('renderer-initialized');
    if (byId('fleet').open) showDockModels();
    if (QS.has('test')) {
      stopAnimationLoop();
      resize();
      // Manual drivers take the helm after the same resources as an interactive voyage.
      resources.then(()=>{
        if (runtimeHalted) return;
        bootRoot.setAttribute('data-manual-frames','');
        rendererReady=true;
      },()=>{});
    } else {
      rendererReady=true;
      requestAnimationFrame(frame);
    }
  });
}

export { harbourRenderer, initializeHarbourRenderer, render, rendererInfo, rendererReady, startVoyageRenderer };
