import en from '../i18n/startup.en.js';
import zh from '../i18n/startup.zh.js';
import { preferredLanguage } from '../i18n/locale-choice.js';

window.LoneSailCover = (() => {
// The cover can arrive well before the rest of this offline HTML document.
const bootRoot=document.documentElement;
const bootQuery=new URLSearchParams(location.search);
const voyageStoragePrefix='lone-sail.';
const graphicsRecoveryKey=voyageStoragePrefix+'graphics-recovery';
// The device loss that put this tab in safe mode, as src/startup/graphics-recovery.js recorded it.
const graphicsLossKey=voyageStoragePrefix+'graphics-loss';
let graphicsRecoveryMode=bootQuery.get('graphics')==='safe';
// This page script runs before any module, so it cannot use src/storage/keys.js. Storage,
// history and audio can all throw here: private windows, file:// pages, blocked autoplay.
function browserCall(action,fallback=null) {
  try { return action(); }
  catch { return fallback; }
}
const startupWords={en,zh};
let startupLanguage=preferredLanguage(browserCall(()=>localStorage.getItem('lone-sail.language')),navigator.language);
const languageTag=()=>startupLanguage==='zh' ? 'zh-Hans' : 'en';
function startupText(key,values) {
  const text=startupWords[startupLanguage][key];
  return values ? text.replace(/\{(\w+)\}/g,(_,name)=>values[name]) : text;
}
function applyStartupLanguage(language=startupLanguage) {
  startupLanguage=language;
  bootRoot.dataset.gameLanguage=language;
  bootRoot.lang=languageTag();
  document.title=startupText('pageTitle');
  for (const node of document.querySelectorAll('[data-startup-text],[data-startup-label],[data-startup-title],[data-startup-aria-label]')) {
    const {startupText:text,startupLabel:label,startupTitle:title,startupAriaLabel:aria}=node.dataset;
    if (text) node.textContent=startupText(text);
    if (label) node.firstChild.textContent=startupText(label)+' ';
    if (title) node.title=startupText(title);
    if (aria) node.setAttribute('aria-label',startupText(aria));
    node.lang=languageTag();
  }
  document.getElementById('departure-subtitle').hidden=language==='en';
  document.dispatchEvent(new Event('startuplanguagechange'));
}
graphicsRecoveryMode ||= browserCall(()=>sessionStorage.getItem(graphicsRecoveryKey))==='1';
// The device is opened here, before the game script runs, so its modules can create GPU resources as they load. WebGPU
// first; where it is missing, offers no adapter or device, or rejected the startup pipelines earlier in this tab
// (src/render/startup.js), the same game draws with WebGL2 and naga's GLSL translation of its shaders. ?gpu=webgl2 asks for it.
let voyageGraphics;
const graphicsApiKey=voyageStoragePrefix+'graphics-api';
// What the browser offered, for the failure report when no device comes of it.
const graphicsProbe={webgpu:!!navigator.gpu, adapter:null, api:null, fallbackReason:null};
async function openWebGPU() {
  if (!navigator.gpu) return {missing:startupText('webgpuMissing')};
  const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
  if (!adapter) return {missing:startupText('noAdapter')};
  const {vendor,architecture,device:model,description}=adapter.info;
  graphicsProbe.adapter={vendor,architecture,device:model,description,fallback:!!adapter.info.isFallbackAdapter,features:[...adapter.features].sort()};
  // The frame timer uses timestamp queries where the adapter offers them.
  const device=await adapter.requestDevice({requiredFeatures:['timestamp-query'].filter(feature=>adapter.features.has(feature))})
    .catch(error=>({missing:startupText('deviceFailed',{detail:error.message})}));
  return device.missing ? device : {api:'webgpu',adapter,device};
}
// The GLSL ships beside the game: inline in the offline HTML, a file of its own on the web, fetched only here.
async function readGLSL() {
  const inline=document.getElementById('voyage-glsl');
  if (inline) return JSON.parse(inline.textContent);
  const path=document.querySelector('script[data-glsl]').dataset.glsl;
  const response=await (window.lonelySailGLSL?.() ?? fetch(new URL(path,document.baseURI)));
  if (!response.ok) throw Error('GLSL '+response.status);
  return response.json();
}
async function openWebGL2(fallbackReason) {
  const gl=document.getElementById('c').getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,powerPreference:'high-performance'});
  if (!gl) return {missing:startupText('webglMissing')};
  return {api:'webgl2',gl,glsl:await readGLSL(),fallbackReason};
}
async function openVoyageGraphics() {
  const forced=bootQuery.get('gpu')==='webgl2';
  const previousFailure=forced ? null : browserCall(()=>sessionStorage.getItem(graphicsApiKey));
  const webgpu=forced ? {missing:startupText('requestedWebGL')} :
    previousFailure ? {missing:startupText('priorPipelineFailed')} : await openWebGPU();
  // A previous pipeline failure may be from before the player changed language.
  // Keep that report verbatim as technical detail rather than as the current notice.
  const fallbackReason=previousFailure || webgpu.missing;
  const graphics=webgpu.device ? webgpu : await openWebGL2(fallbackReason);
  graphicsProbe.api=graphics.api ?? null; graphicsProbe.fallbackReason=fallbackReason ?? null;
  return graphics.missing ? {missing:startupText('bothReasons',{webgpu:webgpu.missing,webgl:graphics.missing}),cause:previousFailure} : graphics;
}
// WebGPU rejected what the voyage needs to start: this tab reloads on WebGL2. Returns false when it already draws with it.
function retryOnWebGL2(cause) {
  if (voyageGraphics?.api!=='webgpu' || !browserCall(()=>{ sessionStorage.setItem(graphicsApiKey,startupText('pipelineFailed',{detail:String(cause?.message ?? cause).slice(0,300)})); return true; })) return false;
  location.reload();
  return true;
}
function startGraphics(start) {
  bootRoot.setAttribute('data-entry-scheduled','');
  // This is the game script's first call: the program is here. web-entry.js checks for it once the script has loaded.
  bootRoot.setAttribute('data-program-started','');
  bootWork('program',1,1);
  bootWork('world',0,1);
  const unavailable=(reason,cause)=>{
    showError(startupText('graphicsUnavailable',{reason}),cause);
  };
  openVoyageGraphics().then(graphics=>{
    if (bootRoot.dataset.boot!=='loading') return;
    if (graphics.missing) { unavailable(graphics.missing,graphics.cause); return; }
    voyageGraphics=graphics;
    // An exception while the game script loads must reach the startup error handler, not this promise.
    setTimeout(start);
  },error=>unavailable('',error));
}

const departureRecoveryKey='lone-sail.pending-departure';
let queuedDeparture=graphicsRecoveryMode && history.state?.loneSailDeparture===true;
// A mode chosen on the opening page, or a reload after a lost context, casts off by itself.
queuedDeparture ||= browserCall(()=>sessionStorage.getItem(departureRecoveryKey))===location.href;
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
    if (label.dataset.startupText) delete label.dataset.startupText;
    const tag=languageTag();
    if (label.lang!==tag) label.lang=tag;
    if(label.textContent!==text) label.textContent=text;
  }
  if(!bar) return;
  const percent=document.getElementById('boot-percent');
  if(percent){
    percent.hidden=total===undefined || bootRoot.dataset.boot!=='loading';
    if(!percent.hidden){
      const value=Math.floor(completed/total*100)+'%';
      if(percent.textContent!==value) percent.textContent=value;
    }
  }
  if(total!==undefined){
    if(bar.max!==total) bar.max=total;
    if(!bar.hasAttribute('value') || bar.value!==completed) bar.value=completed;
  }else if(bar.hasAttribute('value')) bar.removeAttribute('value');
}
function bootReadyStatus() {
  bootStatus(startupText('seaReady'),100,100);
  document.getElementById('boot-status').dataset.startupText='seaReady';
}
// The stages of a start in the order they hold up the helm, each with its share of the bar (they sum to 100). Several run
// at once, so the bar adds up what each has finished and never goes back, and the line names the first unfinished one.
// A fourth entry is the line while units are counted, followed by done/total.
const bootStages=[
  // A published page first compares its release with the server's (see web-entry.js). When they differ the changed
  // files are fetched here and the page reloads into the new release, so every later stage belongs to that one.
  ['update',10,'checkRelease','installRelease'],
  ['program',15,'program'],
  // One line for both: the world is built in a long task that begins as soon as the device arrives, before a new line
  // could be painted.
  ['world',10,'world'],
  ['files',20,'files','files'],
  ['renderer',35,'renderer','renderer'],
  ['port',5,'port'],
  ['frame',5,'frame']
];
const bootPhases=new Map();
// completed of total units of one stage. fraction: its share of the work done, where the units differ in size.
function bootWork(stage,completed,total,fraction=completed/total) {
  if (bootRoot.dataset.boot!=='loading') return;
  bootPhases.set(stage,{completed,total,fraction});
  let value=0, line;
  for (const [name,share,text,counted] of bootStages) {
    const phase=bootPhases.get(name);
    value+=share*(phase?.fraction ?? 0);
    if (!line && !(phase && phase.completed>=phase.total)) line=counted && phase ? startupText(counted)+' '+phase.completed+'/'+phase.total : startupText(text);
  }
  bootStatus(line ?? startupText('seaReady'),value,100);
}

function requestDeparture() {
  if (queuedDeparture || bootRoot.dataset.boot!=='loading') return;
  queuedDeparture=true;
  bootRoot.setAttribute('data-departing','');
  if (!bootPhases.size) bootStatus(startupText('queuedDeparture'));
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
// The text of a failure's cause for the details block: a caught value or a report already in words.
// A stack alone is not enough — JavaScriptCore's lists frames without the message, and an error the
// browser raised itself may carry none — so the cause's own text comes first and the stack follows
// unless it already contains it (V8's does).
function causeText(cause) {
  const head=String(cause), stack=cause.stack ?? '';
  return stack.includes(head) ? stack : head+(stack ? '\n'+stack : '');
}
// A failure the voyage cannot continue from: say what happened in plain words, keep the
// stack for a bug report, and offer the reload. Whatever the harbour ledger saved stays saved.
// cause: the caught error, or a report in words, for the details block.
function showError(message, cause, retry) {
  const pending=['files','renderer'].find(name=>bootPhases.get(name)?.completed<bootPhases.get(name)?.total);
  bootRoot.dataset.failStage=pending ? pending : bootRoot.hasAttribute('data-scene-presented') ? 'departure' : 'scene';
  bootRoot.dataset.boot='error';
  bootRoot.removeAttribute('data-departing');
  bootStatus(startupText('paused'));
  window.removeEventListener('error',startupError);
  if(earlyVoyageAudio) { earlyVoyageAudio.close().catch(()=>{}); earlyVoyageAudio=null; }
  const box = document.getElementById('err');
  if(!box) return;
  box.lang=languageTag();
  box.replaceChildren(message);
  if (cause) {
    const details = document.createElement('details'), summary = document.createElement('summary'), code = document.createElement('pre');
    summary.textContent = startupText('technicalDetails'); code.textContent = causeText(cause).slice(0, 4000);
    details.append(summary, code); box.append(details);
  }
  const reload = document.createElement('button');
  reload.type = 'button'; reload.id = 'err-retry'; reload.textContent = startupText(retry ? 'retryLowMemory' : 'reloadPage');
  reload.onclick = retry || (() => location.reload());
  const copy = document.createElement('button');
  copy.type = 'button'; copy.id = 'err-report'; copy.textContent = startupText('copyReport');
  copy.onclick = () => failureReport(message, cause).then(text => navigator.clipboard.writeText(text))
    .then(() => { copy.textContent = startupText('copyDone'); }, () => { copy.textContent = startupText('copyFailed'); });
  box.append(reload, copy);
}
// The game registers its fuller report once its modules load (src/diagnostics/report.js baseline).
let reportSource=null;
// Everything a failure report can say without the game: what failed and where, the browser and what WebGPU offered. It
// carries no save data and no position. This runs on a page that has already failed, so each part may throw on its own.
async function failureReport(message, cause) {
  const hints=await browserCall(()=>navigator.userAgentData?.getHighEntropyValues(['platformVersion','architecture','bitness','fullVersionList']))?.catch(()=>null);
  return JSON.stringify({schema:'lonelysail-failure/1', generatedAt:new Date().toISOString(), uptimeMs:Math.round(performance.now()),
    message, cause:cause ? causeText(cause).slice(0,4000) : null, failStage:bootRoot.dataset.failStage, page:location.origin+location.pathname,
    scene:bootQuery.get('scene'), practice:bootQuery.get('practice'), userAgent:navigator.userAgent, clientHints:hints ?? null,
    cpuCores:navigator.hardwareConcurrency ?? null, memoryGB:navigator.deviceMemory ?? null,
    screen:{width:screen.width, height:screen.height, devicePixelRatio:devicePixelRatio},
    graphics:{...graphicsProbe, safeMode:graphicsRecoveryMode, lastDeviceLoss:browserCall(()=>JSON.parse(sessionStorage.getItem(graphicsLossKey)))},
    game:reportSource ? browserCall(reportSource,'report failed') : null}, null, 2);
}
function startupError(event) {
  if(bootRoot.dataset.boot==='loading' && event.error && document.getElementById('err')){
    showError(startupText('startupFailed'),event.error);
  }
}
window.addEventListener('error',startupError);
document.addEventListener('DOMContentLoaded',()=>{
  if(bootRoot.dataset.boot==='loading' && !bootRoot.hasAttribute('data-controls-ready') && !bootRoot.hasAttribute('data-entry-scheduled')){
    showError(startupText('incompleteFiles'));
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
  startupText, applyStartupLanguage, languageTag,
  installDeparturePassages(rotation) { passageRotation=rotation; },
  getDeparturePassage:()=>passageRotation?.current() || null,
  stopDeparturePassages:()=>passageRotation?.stop(),
  captionDeparture:key=>passageRotation?.caption(key),
  bootWork,
  installAssets(assets) { voyageAssets=assets; },
  getAssetsReady:()=>voyageAssets.ready,
  getModelFiles:()=>voyageAssets.modelFiles,
  isOnDemandModel:url=>voyageAssets.onDemandModels.has(url),
  readAssetFile:url=>voyageAssets.readFile(url),
  imageReady:image=>voyageAssets.imageReady(image),
  imageFile:image=>voyageAssets.imageFile(image),
  bootRoot, bootQuery, voyageStoragePrefix, graphicsRecoveryKey, graphicsLossKey, graphicsRecoveryMode, browserCall, departureRecoveryKey,
  setReportSource:source=>{ reportSource=source; },
  startGraphics, preparedGraphics:()=>voyageGraphics, retryOnWebGL2,
  savePendingDeparture, consumeRecoveredDeparture, bootReadyStatus, showError, startupError,
  takeEarlyVoyageAudio, isDepartureQueued:()=>queuedDeparture,
  requestDeparture,
  releaseLaunchListener:()=>document.removeEventListener('click',queueEarlyDeparture)
});
})();
