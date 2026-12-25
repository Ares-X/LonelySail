import { haltVoyage, runtimeHalted } from '../startup/runtime-status.js';
import {
  bootRoot, bootReadyStatus, graphicsRecoveryMode, bootWork, consumeRecoveredDeparture, getAssetsReady, isDepartureQueued, startupError, startupText
} from '../startup/cover-state.js';
import { COLOR_FORMAT_NAME, adapterInfo, graphics } from './context.js';
import { byId } from '../ui/dom.js';
import { QS } from '../voyage/catalog.js';
import { Cam } from '../voyage/camera.js';
import { RT, renderProfiles, resize } from './targets.js';
import { showDockModels } from './passes/dock-preview.js';
import { nearTreesCompiling } from './passes/near-trees.js';
import { startRenderer } from './startup.js';
import { createHarbourProps } from './scene/index.js';
import { drawVoyageFrame } from './frame.js';
import { coastMaterials } from './static-targets.js';
import { swimmerWork } from '../vessels/swimmer.js';
import { rehearse } from '../vessels/parts/casts.js';
import { standingWork } from '../vessels/standing-crew.js';
import { MailboatRenderer } from './passes/mailboat.js';
import { presentFirstFrame, scenePresented, recoveredVoyage, voyagePlaced } from '../voyage/state.js';
import { UI, clearGraphicsVoyage, frame, resetVoyageClock, stopAnimationLoop, refreshDepartureWeather, setSail, Snd } from '../voyage/aboard.js';

// The camp props keep their Three.js scene graph; render/props.js draws them.
const harbourRenderer=createHarbourProps();
let rendererReady=false;
const rendererInfo=Object.freeze({actual:graphics.api, capabilities:Object.freeze({sceneColor:COLOR_FORMAT_NAME})});
let departureResourcesReady=false;

function finishVoyageStartup() {
  if (!scenePresented || !departureResourcesReady || runtimeHalted || bootRoot.dataset.boot!=='loading') return;
  window.recordLonelySailDevice?.(adapterInfo.vendor+' '+adapterInfo.description,graphicsRecoveryMode);
  bootRoot.dataset.boot='ready';
  resetVoyageClock();
  if (recoveredVoyage) {
    clearGraphicsVoyage();
    UI.toast(startupText('positionRestored'));
  }
  if (isDepartureQueued()) setSail(true);
  consumeRecoveredDeparture();
  bootRoot.removeAttribute('data-departing');
  window.removeEventListener('error',startupError);
  bootReadyStatus();
}

function markScenePresented() {
  if (scenePresented || runtimeHalted) return;
  presentFirstFrame();
  rehearse([swimmerWork,MailboatRenderer.work,standingWork.tiller,standingWork.wheel]);
  bootRoot.setAttribute('data-scene-presented','');
  refreshDepartureWeather();
  bootWork('frame',1,1);
  finishVoyageStartup();
}

function render(omit, timer) {
  // The first picture shows the boat where its save left it, and a wood beside it with the trees standing.
  if (!scenePresented && (!voyagePlaced || nearTreesCompiling())) return false;
  resize();
  Cam.fitProjection(RT.w/RT.h);
  const presented=drawVoyageFrame(omit,timer);
  if (presented) {
    // Keep a texture decision between frames so the reflection and main view agree.
    harbourRenderer.cargo.updateDetail(Cam,RT.h,RT.profile!==renderProfiles.low);
    markScenePresented();
  }
  return presented;
}

function startVoyageRenderer(modelsReady, templeView) {
  // Recorded ambience can decode independently; the audio mixer keeps its synthetic beds.
  Snd.prepareFoley();
  let placed=0;
  bootWork('port',0,2);
  const port=[modelsReady, coastMaterials.prepared].map(ready=>ready.then(()=>bootWork('port',++placed,2)));
  const resources=Promise.all([getAssetsReady(), ...port]);
  resources.then(()=>{
    departureResourcesReady=true;
    finishVoyageStartup();
  }).catch(error=>{
    if (!runtimeHalted) haltVoyage(startupText('voyageResourcesFault'), error);
  });
  startRenderer(() => {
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
  }, templeView);
}

export { harbourRenderer, render, rendererInfo, rendererReady, startVoyageRenderer };
