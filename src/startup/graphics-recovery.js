function checkpointVoyageWrites() {
  if (!Ledger.loaded) return;
  Freight.checkpoint(); FogVoyage.checkpoint(); MailRelay.checkpoint(); OffshoreMail.checkpoint();
  // Ledger.change waits for ready before opening its write. This read is queued
  // behind those transactions so an immediate driver restore cannot abort them.
  pendingVoyageWrites=Ledger.ready.then(()=>new Promise(resolve=>{
    const tx=Ledger.db.transaction('accounts','readonly');
    tx.objectStore('accounts').getKey('captain');
    tx.oncomplete=tx.onabort=resolve;
  })).catch(error=>console.warn('voyage checkpoint',error));
}
if (useLegacyGraphics) canvas.addEventListener('webglcontextlost', checkpointVoyageWrites);

// Once the game has bound input handlers and GPU resources, switching backend
// requires a fresh document. The history entry carries the one-way fallback.
async function restartWithRenderer(next, reason, action) {
  if (graphicsRestarting) return;
  graphicsRestarting = true;
  runtimeHalted = true;
  voyageRenderer?.setAnimationLoop(null);
  try { Snd.ctx?.suspend().catch(() => {}); } catch {}
  bootStatus('正在恢复航行画面');
  if (scenePresented && underway) saveGraphicsVoyage();
  if (Ledger.loaded) checkpointVoyageWrites();
  // A click can launch the boat while its first GPU frame is still pending.
  // That voyage has no presented position to checkpoint yet.
  const departing = !scenePresented && underway && !voyage && !fromRlyeh &&
    !QS.has('nostart') && !resumeVoyage;
  const fallback = {requested: requestedRenderer, next, reason: String(reason), departing,
    action:action ?? (!scenePresented ? rendererResume?.action : undefined)};
  // The URL path also works when the browser refuses history state writes.
  let retryURL;
  try {
    history.replaceState({...history.state, loneSailRenderer:fallback}, '');
  } catch {
    retryURL = new URL(location.href);
    retryURL.searchParams.set('renderer', next);
  }
  try { await pendingVoyageWrites; }
  finally {
    const old = voyageRenderer;
    voyageRenderer = null;
    try { await old?.dispose(); }
    catch (error) { console.warn('renderer disposal', error); }
    finally {
      if (retryURL) location.replace(retryURL);
      else location.reload();
    }
  }
}
function requestLegacyGraphics(reason) {
  return restartWithRenderer('legacy', reason);
}

function handoffRenderer(action) {
  if (useLegacyGraphics) return false;
  restartWithRenderer('legacy', '原生场景 · ' + action, action);
  return true;
}
