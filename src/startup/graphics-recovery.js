import { Activity } from '../voyage/activity.js';
import { bootRoot, graphicsLossKey, graphicsRecoveryKey, graphicsRecoveryMode, savePendingDeparture, showError } from './cover-state.js';
import { adapterInfo, canvas, device, deviceLost } from '../render/context.js';
import { RT, RenderResolution } from '../render/targets.js';
import { haltVoyage } from './runtime-status.js';
import { startupText } from './player-text.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Ledger } from '../storage/ledger.js';
import { Freight } from '../harbour/freight.js';
import { saveGraphicsVoyage } from '../voyage/position.js';
import { rendererReady } from '../render/coordinator.js';
import { HarbourContracts } from '../harbour/contracts.js';
import { scenePresented } from '../voyage/state.js';
import { replaceHistory, writeSession } from '../storage/keys.js';

let graphicsRetryURL, graphicsRestarting=false;
async function restartGraphics() {
  if (graphicsRestarting) return;
  graphicsRestarting=true;
  const reload=()=>{
    const url=new URL(graphicsRetryURL || location.href);
    url.searchParams.set('graphics','safe');
    // Keep the current history entry and its pending departure/position.
    if (url.href!==location.href && !replaceHistory(history.state,url) && graphicsRetryURL) {
      location.replace(url.href);
      return;
    }
    location.reload();
  };
  if (pendingVoyageWrites) {
    const notice=setTimeout(()=>{
      showError(startupText('savePending'),undefined,reload);
    },3000);
    await pendingVoyageWrites;
    clearTimeout(notice);
  }
  reload();
}
let pendingVoyageWrites;
function checkpointVoyageWrites() {
  if (!Ledger.loaded) return;
  const saveAtSea=scenePresented && (Activity.survival==='overboard' || Freight.current() ||
    HarbourContracts.sailing);
  Freight.checkpoint(); HarbourContracts.checkpoint();
  // Ledger.change waits for ready before opening its write. This read is queued
  // behind those transactions so an immediate driver restore cannot abort them.
  pendingVoyageWrites=Promise.all([Ledger.ready,VoyageLog.flush(true),saveAtSea && VoyageSurvival.checkpoint(true)]).then(()=>new Promise(resolve=>{
    const tx=Ledger.transaction();
    tx.objectStore('accounts').getKey('captain');
    tx.oncomplete=tx.onabort=resolve;
  })).catch(error=>console.warn('voyage checkpoint',error));
}
// A player can copy this from the notice. It stays on the page and names no person.
function graphicsLossReport({reason,message}, renderer) {
  const ms=Math.round(performance.now());
  return [
    'GPU device lost at '+(ms/1000).toFixed(1)+' s, '+location.host,
    'renderer: '+renderer,
    'browser: '+navigator.userAgent,
    'startup: '+(bootRoot.dataset.boot||'')+(scenePresented?', scene presented':', before first scene')+(rendererReady?', renderer ready':''),
    'graphics: '+(graphicsRecoveryMode?'safe':'normal')+', canvas '+canvas.width+'×'+canvas.height+', dpr '+devicePixelRatio+
      ', level '+RenderResolution.level+(RT.pixelLimit<Infinity?', pixel limit '+RT.pixelLimit:''),
    'reason: '+reason,
    message ? 'status: '+message : ''
  ].filter(Boolean).join('\n');
}
// A lost device cannot be rebuilt in place: every texture, pipeline and bind group of the frame belongs to it. The
// page halts with the retry and reloads, which asks for a new device.
function recoverGraphics(info, renderer) {
  // What was drawing when it was lost, for the performance report of the safe-mode page that follows.
  writeSession(graphicsLossKey,JSON.stringify({atUptimeMs:Math.round(performance.now()),reason:info.reason,message:info.message,renderer,
    scenePresented,safeMode:graphicsRecoveryMode,canvas:[canvas.width,canvas.height],internal:[RT.w,RT.h],level:RenderResolution.level,
    devicePixelRatio}));
  // Remember the first failure before any reload, including a manual browser refresh.
  if (!writeSession(graphicsRecoveryKey,'1')) {
    const url=new URL(location.href);
    url.searchParams.set('graphics','safe');
    graphicsRetryURL=url.href;
    replaceHistory(history.state,url);
  }
  savePendingDeparture();
  const savedPosition=rendererReady && saveGraphicsVoyage();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  document.dispatchEvent(new Event('gpudevicelost'));
  const message=startupText(graphicsRecoveryMode ? 'graphicsAgain' : 'graphicsLost');
  const resume=startupText(savedPosition ? 'resumePosition' : 'resumeRoute');
  haltVoyage(startupText('recoveryNotice',{message,resume}),graphicsLossReport(info,renderer),restartGraphics);
  checkpointVoyageWrites();
  // Only the first failure restarts the page automatically. Repeated resets
  // on an unstable driver leave the message and a user-controlled retry in place.
  if (!graphicsRecoveryMode) restartGraphics();
}

function watchGraphicsRecovery() {
  const renderer=[adapterInfo.vendor,adapterInfo.architecture,adapterInfo.description].filter(Boolean).join(' ');
  let destroyRequested=false, pageHide=null;
  if (device) {
    const destroy=device.destroy;
    device.destroy=function(...args) {
      const result=destroy.apply(this,args);
      if (this===device) destroyRequested=true;
      return result;
    };
  }
  addEventListener('pagehide', event=>{pageHide=event;});
  addEventListener('pageshow', ()=>{pageHide=null;});
  deviceLost.then(info => {
    // Safari can report "destroyed" for a live voyage without a script calling destroy().
    if (destroyRequested && info.reason==='destroyed') return;
    if (!pageHide) recoverGraphics(info,renderer);
    else if (pageHide.persisted) addEventListener('pageshow', ()=>recoverGraphics(info,renderer), {once:true});
  });
}

export { watchGraphicsRecovery };
