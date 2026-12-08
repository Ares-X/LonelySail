(() => {
  const bootRoot=document.documentElement;
  function showError(message,detail) {
    if (bootRoot.dataset.boot==='error') return;
    bootRoot.dataset.boot='error';
    if (detail) console.warn(message,detail);
    if (parent!==window) parent.postMessage({type:'lonelysail:error'},location.origin);
  }

  let models;
  function modelFiles() {
    if (!models) models=JSON.parse(document.getElementById('observer-runtime').dataset.models);
    return models;
  }
  async function fetchModel(url,reload) {
    const response=await fetch(url,{cache:reload ? 'reload' : 'default'});
    if (!response.ok) throw Error('模型读取失败 ('+response.status+')');
    return response.blob();
  }
  window.LoneSailCover=Object.freeze({
    bootRoot,bootQuery:new URLSearchParams(),graphicsRecoveryMode:false,
    bootWork() { /* The site displays the passage poster until the first frame. */ },
    getModelFiles:()=>Object.keys(modelFiles()),
    readAssetFile(id,failed) {
      const files=modelFiles();
      return Object.hasOwn(files,id) ? fetchModel(files[id],Boolean(failed)) : null;
    },
    imageReady:image=>image.decode(),
    showError
  });
  window.addEventListener('error',event=>showError(event.message || 'Observer failed to start'),true);
})();
