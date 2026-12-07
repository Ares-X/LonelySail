// The online page references a content-addressed module. The offline page
// contains identical module bytes and only compiles them when requested.
let threeExperimentModule;
const threeExperimentURL = document.currentScript.dataset.three;
function loadThreeExperiment() {
  return threeExperimentModule ??= importThreeExperiment();
}

async function importThreeExperiment() {
  if (threeExperimentURL) return import(new URL(threeExperimentURL, document.baseURI).href);
  // The offline module follows the classic game so its bytes never delay the normal entry.
  if (document.readyState === 'loading')
    await new Promise(resolve => document.addEventListener('DOMContentLoaded', resolve, {once:true}));
  const source = document.getElementById('three-experiment');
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
