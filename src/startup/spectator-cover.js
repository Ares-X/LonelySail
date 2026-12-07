'use strict';
const bootRoot=document.documentElement;
const bootQuery=new URLSearchParams();
const graphicsRecoveryMode=false;
function bootWork() { /* The website keeps its scene poster visible during startup. */ }
function observerNotice(type, fields={}) {
  if (parent!==window) parent.postMessage({type:'lonelysail:'+type,...fields},location.origin);
}
function showError(message, detail) {
  if (bootRoot.dataset.boot==='error') return;
  bootRoot.dataset.boot='error';
  if (detail) console.warn(message,detail);
  observerNotice('error');
}
window.addEventListener('error',event=>showError(event.message || 'Observer failed to start'),true);
