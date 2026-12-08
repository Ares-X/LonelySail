import { bootRoot, graphicsRecoveryKey, graphicsRecoveryMode, savePendingDeparture, showError } from './cover-state.js';
import { canvas, gl } from '../render/context.js';
import { RT, RenderResolution } from '../render/targets.js';
import { haltVoyage } from './runtime-status.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Ledger } from '../storage/ledger.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { saveGraphicsVoyage } from '../voyage/position.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { scenePresented } from './frame-loop.js';
import { rendererReady } from '../render/coordinator.js';
import { HarbourContracts } from '../harbour/contracts.js';

let graphicsRetryURL, graphicsRestarting=false;
async function restartGraphics() {
  if (graphicsRestarting) return;
  graphicsRestarting=true;
  const reload=()=>{
    const url=new URL(graphicsRetryURL || location.href);
    url.searchParams.set('graphics','safe');
    if (url.href!==location.href) {
      // Keep the current history entry and its pending departure/position.
      try { history.replaceState(history.state,'',url); }
      catch { if (graphicsRetryURL) { location.replace(url.href); return; } }
    }
    location.reload();
  };
  if (pendingVoyageWrites) {
    const notice=setTimeout(()=>{
      showError('航簿仍在保存。可以继续等候，或从上次写入的进度重新启航。',undefined,reload);
    },3000);
    await pendingVoyageWrites;
    clearTimeout(notice);
  }
  reload();
}
let pendingVoyageWrites;
function checkpointVoyageWrites() {
  if (!Ledger.loaded) return;
  const saveAtSea=scenePresented && (VoyageSurvival.phase==='overboard' || Freight.current() ||
    FogVoyage.live || MailRelay.live || HarbourContracts.sailing);
  Freight.checkpoint(); FogVoyage.checkpoint(); MailRelay.checkpoint(); HarbourContracts.checkpoint();
  // Ledger.change waits for ready before opening its write. This read is queued
  // behind those transactions so an immediate driver restore cannot abort them.
  pendingVoyageWrites=Promise.all([Ledger.ready,VoyageLog.flush(true),saveAtSea && VoyageSurvival.checkpoint(true)]).then(()=>new Promise(resolve=>{
    const tx=Ledger.transaction();
    tx.objectStore('accounts').getKey('captain');
    tx.oncomplete=tx.onabort=resolve;
  })).catch(error=>console.warn('voyage checkpoint',error));
}
// A player can copy this from the notice. It stays on the page and names no person.
function graphicsLossReport(event, renderer) {
  const ms=Math.round(performance.now());
  return [
    'WebGL context lost at '+(ms/1000).toFixed(1)+' s, '+location.host,
    'renderer: '+renderer,
    'browser: '+navigator.userAgent,
    'startup: '+(bootRoot.dataset.boot||'')+(scenePresented?', scene presented':', before first scene')+(rendererReady?', renderer ready':''),
    'graphics: '+(graphicsRecoveryMode?'safe':'normal')+', canvas '+canvas.width+'×'+canvas.height+', dpr '+devicePixelRatio+
      ', level '+RenderResolution.level+(RT.pixelLimit<Infinity?', pixel limit '+RT.pixelLimit:''),
    event.statusMessage ? 'status: '+event.statusMessage : ''
  ].filter(Boolean).join('\n');
}
function watchGraphicsRecovery(){
// The renderer name is unavailable once the context is gone.
const renderer=String(gl.getParameter(gl.RENDERER));
canvas.addEventListener('webglcontextlost', event => {
  event.preventDefault();
  // Remember the first failure before any reload, including a manual browser refresh.
  try { sessionStorage.setItem(graphicsRecoveryKey,'1'); }
  catch {
    const url=new URL(location.href);
    url.searchParams.set('graphics','safe');
    graphicsRetryURL=url.href;
    try { history.replaceState(history.state,'',url); } catch {}
  }
  savePendingDeparture();
  const savedPosition=rendererReady && saveGraphicsVoyage();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  const message=graphicsRecoveryMode ? '显卡再次中断了画面，航行已暂停。' :
    '显卡中断了画面，图形恢复后会自动重启一次。';
  const restartAt=savedPosition ? '低显存模式将从刚才的船位续航。' : '重新启航会打开当前航线。';
  haltVoyage(message+restartAt+' 已写入航簿的进度会保留。',graphicsLossReport(event,renderer),restartGraphics);
});
// Only the first failure can restart the page automatically. Repeated resets
// on an unstable driver leave the message and a user-controlled retry in place.
canvas.addEventListener('webglcontextrestored', () => { if (!graphicsRecoveryMode) restartGraphics(); });
canvas.addEventListener('webglcontextlost',checkpointVoyageWrites);}

export { watchGraphicsRecovery };
