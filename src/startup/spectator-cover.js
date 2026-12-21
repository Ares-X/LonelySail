(() => {
  const bootRoot=document.documentElement, notices=JSON.parse(document.currentScript.dataset.renderNotices);
  function showError(message,detail) {
    if (bootRoot.dataset.boot==='error') return;
    bootRoot.dataset.boot='error';
    if (detail) console.warn(message,detail);
    // Embedded, the site replaces this page with the replay; opened alone, the page says why it is empty.
    if (parent!==window) parent.postMessage({type:'lonelysail:error'},location.origin);
    else {
      const notice=document.createElement('p');
      notice.id='err';
      notice.style.cssText='position:fixed;left:1rem;right:1rem;bottom:1rem;margin:0;color:#dbe7ea;font:14px/1.5 system-ui,sans-serif';
      notice.textContent=message;
      // The cover runs in the head: with no WebGPU the failure can come before the body exists.
      if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',()=>document.body.append(notice),{once:true});
      else document.body.append(notice);
    }
  }

  // WebGPU is the only renderer: the adapter and device are requested here, before the runtime script is loaded,
  // so its modules can create GPU resources as they load (the same as the game's cover).
  let voyageGraphics;
  async function openVoyageGraphics() {
    if (!navigator.gpu) return {missing:notices.observerNoWebGPU};
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    if (!adapter) return {missing:notices.observerNoAdapter};
    const device=await adapter.requestDevice({requiredFeatures:['timestamp-query'].filter(feature=>adapter.features.has(feature))});
    return {adapter,device};
  }
  function startGraphics(start) {
    const unavailable=(reason,cause)=>showError(notices.observerNeedWebGPU+reason+
      notices.observerTryBrowser,cause);
    openVoyageGraphics().then(graphics=>{
      if (bootRoot.dataset.boot!=='loading') return;
      if (!graphics.device) { unavailable(graphics.missing); return; }
      voyageGraphics=graphics;
      // An exception while the runtime loads must reach the error handler below, not this promise.
      setTimeout(start);
    },error=>unavailable('',error));
  }

  let models;
  function modelFiles() {
    if (!models) models=JSON.parse(document.getElementById('observer-runtime').dataset.models);
    return models;
  }
  async function fetchModel(url) {
    const response=await fetch(url);
    if (!response.ok) throw Error(notices.observerModelFailed.replace('{status}',response.status));
    return response.blob();
  }
  window.LoneSailCover=Object.freeze({
    bootRoot,bootQuery:new URLSearchParams(),graphicsRecoveryMode:false,
    bootWork() { /* The site displays the passage poster until the first frame. */ },
    getModelFiles:()=>Object.keys(modelFiles()),
    readAssetFile(id) {
      const files=modelFiles();
      return Object.hasOwn(files,id) ? fetchModel(files[id]) : null;
    },
    imageReady:image=>image.decode(),
    startupText:key=>notices[key],
    startGraphics, preparedGraphics:()=>voyageGraphics,
    showError
  });
  // The runtime is a plain script that needs the device and the canvas, so it is added once both exist.
  startGraphics(()=>{
    const load=()=>{
      const entry=document.getElementById('observer-runtime'), runtime=document.createElement('script');
      runtime.src=entry.dataset.src;
      runtime.onerror=()=>showError(notices.observerDownloadFailed);
      document.body.append(runtime);
    };
    if (document.readyState==='loading') document.addEventListener('DOMContentLoaded',load,{once:true});
    else load();
  });
  window.addEventListener('error',event=>showError(event.message || 'Observer failed to start'),true);
})();
