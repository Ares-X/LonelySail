// The online page references a content-addressed module. The offline page
// contains identical module bytes and only compiles them when requested.
const rendererScript = document.currentScript;
const rendererModules = new Map();
function loadThreeExperiment() {
  return loadRendererModule('three-experiment');
}

function loadClassicHarbourRenderer() {
  return loadRendererModule('three-classic');
}

function loadRendererModule(id) {
  if (!rendererModules.has(id)) rendererModules.set(id, importRendererModule(id));
  return rendererModules.get(id);
}

async function importRendererModule(id) {
  const file = rendererScript.getAttribute('data-' + id);
  if (file) return import(new URL(file, document.baseURI).href);
  // The offline modules follow the game so their bytes never delay its normal entry.
  if (document.readyState === 'loading')
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
  const source = document.getElementById(id);
  if (!source) throw Error('离线文件缺少渲染模块 ' + id);
  const url = URL.createObjectURL(new Blob([source.textContent], {type:'text/javascript'}));
  source.remove();
  try { return await import(url); }
  finally { URL.revokeObjectURL(url); }
}

function startVoyageRuntime(run) {
  if (!needsRendererPreparation) return run();
  bootRoot.setAttribute('data-entry-scheduled', '');
  prepareVoyageRenderer().then(run, error => showError('海面未能启动，请重新加载。', error.stack || error));
}
