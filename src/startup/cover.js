'use strict';
window.LoneSailCover = (() => {
// The cover can arrive well before the rest of this offline HTML document.
const bootRoot=document.documentElement;
const bootQuery=new URLSearchParams(location.search);
const voyageStoragePrefix='lone-sail.';
const graphicsRecoveryKey=voyageStoragePrefix+'graphics-recovery';
let graphicsRecoveryMode=bootQuery.get('graphics')==='safe';
// This page script runs before any module, so it cannot use src/storage/keys.js. Storage,
// history and audio can all throw here: private windows, file:// pages, blocked autoplay.
function browserCall(action,fallback=null) {
  try { return action(); }
  catch { return fallback; }
}
graphicsRecoveryMode ||= browserCall(()=>sessionStorage.getItem(graphicsRecoveryKey))==='1';
// A real context loss can arrive between the launch click and the first
// presented frame. At that point there is no free-sailing position to save.
// Reuse the real game canvas. A recovered GPU process can briefly refuse a
// context even though the same browser rendered the preceding voyage.
let voyageGL;
function openVoyageContext() {
  if (!voyageGL) voyageGL=document.getElementById('c').getContext('webgl2',{
    antialias:false,alpha:false,depth:false,powerPreference:'high-performance',preserveDrawingBuffer:false
  });
  return voyageGL;
}

function startGraphics(start) {
  if (!graphicsRecoveryMode) { start(); return; }
  bootRoot.setAttribute('data-entry-scheduled','');
  bootRoot.setAttribute('data-graphics-pending','');
  bootStatus('正在等待显卡恢复');
  const retryDelays=[350,1000,2000];
  function attempt(index) {
    if (bootRoot.dataset.boot!=='loading') {
      bootRoot.removeAttribute('data-graphics-pending');
      return;
    }
    if (openVoyageContext()) {
      bootRoot.removeAttribute('data-graphics-pending');
      start();
      return;
    }
    if (index<retryDelays.length) { setTimeout(()=>attempt(index+1),retryDelays[index]); return; }
    bootRoot.removeAttribute('data-graphics-pending');
    showError('已尝试以低显存模式重新启航，但浏览器暂时无法建立 WebGL 2 图形上下文。请等显卡恢复后重试；低显存模式仍需要 WebGL 2。');
  }
  attempt(0);
}

const departureRecoveryKey='lone-sail.pending-departure';
let queuedDeparture=graphicsRecoveryMode && history.state?.loneSailDeparture===true;
queuedDeparture ||= graphicsRecoveryMode && browserCall(()=>sessionStorage.getItem(departureRecoveryKey))===location.href;
bootRoot.toggleAttribute('data-direct-voyage',bootQuery.has('scene') || bootQuery.get('encounter')==='rlyeh' ||
  bootQuery.has('nostart') || queuedDeparture || !!(graphicsRecoveryMode && history.state?.loneSailPosition));
let earlyVoyageAudio=null;

function savePendingDeparture() {
  if (!queuedDeparture) return;
  const kept=browserCall(()=>{ history.replaceState({...history.state,loneSailDeparture:true},''); return true; },false);
  if (!kept) browserCall(()=>sessionStorage.setItem(departureRecoveryKey,location.href));
}

function consumeRecoveredDeparture() {
  queuedDeparture=false;
  if (history.state?.loneSailDeparture) {
    const state={...history.state};
    delete state.loneSailDeparture;
    browserCall(()=>history.replaceState(state,''));
  }
  if (browserCall(()=>sessionStorage.getItem(departureRecoveryKey))===location.href) {
    browserCall(()=>sessionStorage.removeItem(departureRecoveryKey));
  }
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
  if (bootRoot.hasAttribute('data-graphics-pending')) return;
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
  earlyVoyageAudio=browserCall(()=>new (window.AudioContext || window.webkitAudioContext)());
  earlyVoyageAudio?.resume().catch(()=>{});
}
function queueEarlyDeparture(event) {
  if (event.target.closest?.('#launch')) requestDeparture();
}
document.addEventListener('click',queueEarlyDeparture);
// A player can retry a stuck load without imposing a deadline on a slow one.
// The launch listener is removed when controls bind, but this action is still needed then.
document.addEventListener('click',event=>{
  if (event.target.closest?.('#boot-reload') &&
      bootRoot.matches('html[data-boot="loading"]:is([data-direct-voyage],[data-departing])')) location.reload();
});
// A failure the voyage cannot continue from: say what happened in plain words, keep the
// stack for a bug report, and offer the reload. Whatever the harbour ledger saved stays saved.
function showError(message, stack, retry) {
  const pending=[...bootPhases].find(([,phase])=>phase.completed<phase.total);
  bootRoot.dataset.failStage=pending ? pending[0] : bootRoot.hasAttribute('data-scene-presented') ? 'departure' : 'scene';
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
let voyageAssets, passageRotation;
return Object.freeze({
  installDeparturePassages(rotation) { passageRotation=rotation; },
  getDeparturePassage:()=>passageRotation?.current() || null,
  stopDeparturePassages:()=>passageRotation?.stop(),
  bootWork,
  installAssets(assets) { voyageAssets=assets; },
  getAssetsReady:()=>voyageAssets.ready,
  getModelFiles:()=>voyageAssets.modelFiles,
  isOnDemandModel:url=>voyageAssets.onDemandModels.has(url),
  readAssetFile:url=>voyageAssets.readFile(url),
  imageReady:image=>voyageAssets.imageReady(image),
  imageFile:image=>voyageAssets.imageFile(image),
  bootRoot, bootQuery, voyageStoragePrefix, graphicsRecoveryKey, graphicsRecoveryMode, browserCall,
  startGraphics, preparedVoyageContext:()=>voyageGL,
  savePendingDeparture, consumeRecoveredDeparture, bootStatus, showError, startupError,
  takeEarlyVoyageAudio, isDepartureQueued:()=>queuedDeparture,
  requestDeparture,
  releaseLaunchListener:()=>document.removeEventListener('click',queueEarlyDeparture)
});
})();
