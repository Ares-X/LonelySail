function checkpointVoyageWrites() {
  if (!Ledger.loaded) return;
  const saveAtSea=scenePresented && (VoyageSurvival.phase==='overboard' || Freight.current() ||
    FogVoyage.live || MailRelay.live || OffshoreMail.live);
  Freight.checkpoint(); FogVoyage.checkpoint(); MailRelay.checkpoint(); OffshoreMail.checkpoint();
  // Ledger.change waits for ready before opening its write. This read is queued
  // behind those transactions so an immediate driver restore cannot abort them.
  pendingVoyageWrites=Promise.all([Ledger.ready,VoyageLog.flush(true),saveAtSea && VoyageSurvival.checkpoint(true)]).then(()=>new Promise(resolve=>{
    const tx=Ledger.db.transaction('accounts','readonly');
    tx.objectStore('accounts').getKey('captain');
    tx.oncomplete=tx.onabort=resolve;
  })).catch(error=>console.warn('voyage checkpoint',error));
}
canvas.addEventListener('webglcontextlost', checkpointVoyageWrites);
