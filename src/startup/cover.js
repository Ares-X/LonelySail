'use strict';
window.LoneSailCover = (() => {
// The cover can arrive well before the rest of this offline HTML document.
const bootRoot=document.documentElement;
const bootQuery=new URLSearchParams(location.search);
// Shared with the full simulation so the first light on the sails agrees with
// the sea it hands over to. Seeded voyages remain reproducible.
const departurePassages = [
  {hour:6.35,weather:'晨间薄雾'}, {hour:13.4,weather:'微风'},
  {hour:17.65,weather:'晴朗'}, {hour:21.2,weather:'小雨'}
];
const departurePassage = (() => {
  const seed=bootQuery.get('seed');
  const index=seed!==null && /^\d{1,10}$/.test(seed) && Number(seed)<=0xffffffff ?
    Number(seed)%departurePassages.length : Math.floor(Math.random()*departurePassages.length);
  return departurePassages[index];
})();

const voyageStoragePrefix='lone-sail.';
const graphicsRecoveryKey=voyageStoragePrefix+'graphics-recovery';
let graphicsRecoveryMode=bootQuery.get('graphics')==='safe';
try { graphicsRecoveryMode ||= sessionStorage.getItem(graphicsRecoveryKey)==='1'; } catch {}
// A real context loss can arrive between the launch click and the first
// presented frame. At that point there is no free-sailing position to save.
const departureRecoveryKey='lone-sail.pending-departure';
let queuedDeparture=graphicsRecoveryMode && history.state?.loneSailDeparture===true;
try { queuedDeparture ||= graphicsRecoveryMode && sessionStorage.getItem(departureRecoveryKey)===location.href; } catch {}
bootRoot.toggleAttribute('data-direct-voyage',bootQuery.has('scene') || bootQuery.get('encounter')==='rlyeh' ||
  bootQuery.has('nostart') || queuedDeparture || !!(graphicsRecoveryMode && history.state?.loneSailPosition));
let earlyVoyageAudio=null;

function savePendingDeparture() {
  if (!queuedDeparture) return;
  try { history.replaceState({...history.state,loneSailDeparture:true},''); }
  catch { try { sessionStorage.setItem(departureRecoveryKey,location.href); } catch {} }
}

function consumeRecoveredDeparture() {
  queuedDeparture=false;
  try {
    if (history.state?.loneSailDeparture) {
      const state={...history.state};
      delete state.loneSailDeparture;
      history.replaceState(state,'');
    }
  } catch {}
  try {
    if (sessionStorage.getItem(departureRecoveryKey)===location.href) sessionStorage.removeItem(departureRecoveryKey);
  } catch {}
}
function bootStatus(text,completed,total) {
  const label=document.getElementById('boot-status'), bar=document.getElementById('boot-progress');
  if(label){
    if(label.textContent!==text) label.textContent=text;
  }
  if(!bar) return;
  const percent=document.getElementById('boot-percent');
  if(percent){
    percent.hidden=total===undefined || bootRoot.dataset.boot!=='loading';
    if(!percent.hidden){
      const value=Math.round(completed/total*100)+'%';
      if(percent.textContent!==value) percent.textContent=value;
    }
  }
  if(total!==undefined){
    if(bar.max!==total) bar.max=total;
    if(!bar.hasAttribute('value') || bar.value!==completed) bar.value=completed;
  }else if(bar.hasAttribute('value')) bar.removeAttribute('value');
}
// Downloads and GPU linking overlap. Show the active phase and its own units.
const bootPhases=new Map();
function bootWork(phase,text,completed,total) {
  if (bootRoot.dataset.boot!=='loading') return;
  bootPhases.set(phase,{text,completed,total});
  const files=bootPhases.get('files'), renderer=bootPhases.get('renderer');
  const current=files && files.completed<files.total ? files : renderer && renderer.completed<renderer.total ? renderer : null;
  if (current) bootStatus(current.text,current.completed,current.total);
  else bootStatus('正在整理航海装备');
}

function requestDeparture() {
  if (queuedDeparture || bootRoot.dataset.boot!=='loading') return;
  queuedDeparture=true;
  bootRoot.setAttribute('data-departing','');
  if (!bootPhases.size) bootStatus('启航后将接管船舵，正在载入航行程序');
  // Unlock audio in the original gesture, even if the game arrives seconds later.
  try {
    earlyVoyageAudio=new (window.AudioContext || window.webkitAudioContext)();
    earlyVoyageAudio.resume().catch(()=>{});
  } catch {}
}
function queueEarlyDeparture(event) {
  if (event.target.closest?.('#launch')) requestDeparture();
}
document.addEventListener('click',queueEarlyDeparture);
// A failure the voyage cannot continue from: say what happened in plain words, keep the
// stack for a bug report, and offer the reload. Whatever the harbour ledger saved stays saved.
function showError(message, stack, retry) {
  bootRoot.dataset.boot='error';
  bootRoot.removeAttribute('data-departing');
  bootStatus('航行已暂停');
  window.removeEventListener('error',startupError);
  if(earlyVoyageAudio) { earlyVoyageAudio.close().catch(()=>{}); earlyVoyageAudio=null; }
  const box = document.getElementById('err');
  if(!box) return;
  box.replaceChildren(message);
  if (stack) {
    const details = document.createElement('details'), summary = document.createElement('summary'), code = document.createElement('pre');
    summary.textContent = '技术细节'; code.textContent = String(stack).slice(0, 4000);
    details.append(summary, code); box.append(details);
  }
  const reload = document.createElement('button');
  reload.type = 'button'; reload.textContent = retry ? '以低显存模式重新启航' : '刷新页面';
  reload.onclick = retry || (() => location.reload());
  box.append(reload);
}
function startupError(event) {
  if(bootRoot.dataset.boot==='loading' && event.error && document.getElementById('err')){
    showError('海面未能启动，请重新加载。',event.error.stack || event.message);
  }
}
window.addEventListener('error',startupError);
document.addEventListener('DOMContentLoaded',()=>{
  if(bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready') && !bootRoot.hasAttribute('data-entry-scheduled')){
    showError('游戏资料未完整载入。请检查网络并刷新页面。');
  }
},{once:true});

function takeEarlyVoyageAudio() {
  const audio=earlyVoyageAudio;
  earlyVoyageAudio=null;
  return audio;
}
// The document prepares this kit once, before starting the game module.
let voyageAssets;
return Object.freeze({
  departurePassages, departurePassage, bootWork,
  installAssets(assets) { voyageAssets=assets; },
  getAssetsReady:()=>voyageAssets.ready,
  getModelFiles:()=>voyageAssets.modelFiles,
  readAssetFile:url=>voyageAssets.readFile(url),
  imageReady:image=>voyageAssets.imageReady(image),
  bootRoot, bootQuery, voyageStoragePrefix, graphicsRecoveryKey, graphicsRecoveryMode,
  savePendingDeparture, consumeRecoveredDeparture, bootStatus, showError, startupError,
  takeEarlyVoyageAudio, getEarlyVoyageAudio:()=>earlyVoyageAudio, isDepartureQueued:()=>queuedDeparture,
  requestDeparture,
  releaseLaunchListener:()=>document.removeEventListener('click',queueEarlyDeparture)
});
})();
