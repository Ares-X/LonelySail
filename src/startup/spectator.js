// The website drives this read-only entry point. The game owns both the
// presentation passes and the Black Pearl's motion, sea, sky and wildlife.
function isDeparturePreview() { return false; }

(() => {
  let scene, presented, initialized=false, preparing=false, moving=false;
  let nextFrame=0, lastDraw=null;

  function schedule() {
    if (!nextFrame && initialized && scene && !document.hidden && !runtimeHalted &&
        bootRoot.dataset.boot!=='error' && (moving || scene!==presented)) {
      nextFrame=requestAnimationFrame(draw);
    }
  }
  function draw(now) {
    nextFrame=0;
    if (document.hidden || runtimeHalted || bootRoot.dataset.boot==='error') return;
    try {
      const changed=scene!==presented;
      const elapsed=lastDraw===null ? 0 : (now-lastDraw)/1000;
      if (changed || lastDraw===null || elapsed>=1/30-.001) {
        if (changed) ObserverScene.present(scene);
        else if (moving && elapsed>0) {
          const start=performance.now();
          ObserverScene.tick(Math.min(.12,elapsed));
          RenderResolution.observe(elapsed,(performance.now()-start)/1000);
        }
        if (render() && changed) {
          presented=scene;
          observerNotice('presented',{id:scene.id});
        }
        lastDraw=now;
      }
    } catch(error) { haltVoyage('观景画面未能绘制。',error.stack || String(error)); }
    schedule();
  }
  async function prepare() {
    preparing=true;
    try {
      await Promise.all([window.voyageAssetsReady,coastMaterials.prepared]);
      if (runtimeHalted || bootRoot.dataset.boot==='error') return;
      startGameWebGL(()=>{
        // Hull physics reads the standard shipyard fit from the in-memory ledger.
        Ledger.state=Ledger.fresh();
        initializeHarbourRenderer();
        Spray.init(); Fish.init(); Birds.init(); WMap.init();
        RenderResolution.eco=true;
        resize();
        initialized=true;
        bootRoot.dataset.boot='ready';
        schedule();
      });
    } catch(error) { haltVoyage('观景资源载入失败。',error.stack || String(error)); }
  }
  function syncMotion() {
    if (!moving || document.hidden) {
      cancelAnimationFrame(nextFrame);
      nextFrame=0; lastDraw=null;
    }
    schedule();
  }
  addEventListener('message',event=>{
    if (event.source!==parent || event.origin!==location.origin || parent===window) return;
    const message=event.data;
    if (message?.type==='lonelysail:motion' && typeof message.running==='boolean') {
      moving=message.running;
      syncMotion();
    } else if (message?.type==='lonelysail:scene' && Object.hasOwn(ObserverScene.passages,message.id) &&
               Number.isFinite(message.hour) && Number.isFinite(message.weather) && Number.isFinite(message.phase)) {
      scene={id:message.id,hour:clamp(message.hour,0,24),weather:clamp(message.weather,0,1),
        phase:clamp(message.phase,0,90)};
      if (!preparing) prepare();
      else schedule();
    }
  });
  document.addEventListener('visibilitychange',syncMotion);
  observerNotice('ready');
})();
