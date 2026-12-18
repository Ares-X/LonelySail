'use strict';
const assert=require('node:assert/strict');
const {DEV_ARTIFACT}=require('./dev-panel-core.cjs');
const CSP="default-src 'none'; script-src 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data: blob:; connect-src data: blob:; worker-src blob:; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const marker='lonelysail.dev-origin.v1';
function config(origin,buildId){
  const u=new URL(origin);
  // Internal local developer edition only. No generic public/staging host flag.
  assert(u.origin===origin && u.protocol==='http:' && u.hostname==='localhost' && Number(u.port)>=1024,
    'Use a dedicated explicit local origin http://localhost:<port>');
  assert.match(buildId,/^[a-f0-9]{32}$/);
  return {origin,buildId};
}
function wrapDeveloperPlayer(stock,authorization,{scenario=false}={}){
  const policy=config(authorization.origin,authorization.buildId);
  if(typeof stock!=='string'||!stock.includes('id="voyage-glsl"')||
     !stock.includes(DEV_ARTIFACT)||/data-community-api\s*=|\bdata-game\s*=|\bsailQA\b/.test(stock))
    throw Error('Expected exact offline Dev edition, with no QA or community entry');
  const claim=JSON.stringify({...policy,marker,scenario});
  const csp=scenario?CSP.replace("connect-src data: blob:","connect-src 'self' data: blob:"):CSP;
  const payload=JSON.stringify(stock).replaceAll('<','\\u003c');
  return '<!doctype html><html lang="en"><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="'+csp.replaceAll('"','&quot;')+'">'+
    '<title>LonelySail</title><p id="dev-boot-status">Checking the developer test origin…</p>'+
    '<script id="dev-player-payload" type="application/json">'+payload+'</script><script>'+ 
    '(async()=>{const policy='+claim+';try{'+
    'if(location.origin!==policy.origin||window.top!==window||!isSecureContext)throw Error("Wrong developer test origin.");'+
    'if(!indexedDB.databases||!navigator.serviceWorker)throw Error("Cannot verify test storage and workers.");'+
    'if(navigator.serviceWorker.controller||(await navigator.serviceWorker.getRegistrations()).length)throw Error("Developer test origin already has a service worker.");'+
    'const owner=localStorage.getItem(policy.marker);'+
    'if(owner!==policy.buildId&&(owner||localStorage.length||sessionStorage.length||(await indexedDB.databases()).length))throw Error("Developer test origin already contains storage.");'+
    'for(const name of ["RTCPeerConnection","webkitRTCPeerConnection","mozRTCPeerConnection","WebSocket","EventSource","WebTransport"])Object.defineProperty(window,name,{value:void 0,configurable:false,writable:false});'+
    'if("sendBeacon" in navigator)Object.defineProperty(navigator,"sendBeacon",{value:()=>false,configurable:false,writable:false});'+
    'if(policy.scenario){'+
    'if("clipboard" in navigator)Object.defineProperty(navigator,"clipboard",{value:void 0,configurable:false,writable:false});'+
    'for(const x of ["showOpenFilePicker","showSaveFilePicker","showDirectoryPicker"])Object.defineProperty(window,x,{value:void 0,configurable:false,writable:false});'+
    'const picker=HTMLInputElement.prototype.showPicker;if(picker)Object.defineProperty(HTMLInputElement.prototype,"showPicker",{value:function(){if(this.type==="file")throw Error("File import unavailable in isolated tests");return picker.call(this);},configurable:false,writable:false});'+
    'const deny=e=>{if(e.type==="drop"||e.type==="paste"||e.target?.closest?.("input[type=file],#save-import,#save-export,#save-previous,#new-game,#boot-reload,label[for=save-import-file]")){e.preventDefault();e.stopImmediatePropagation();}};'+
    // A listener on Window rather than Document survives document.open.
    'const block=()=>{for(const kind of ["click","input","change","drop","paste"])window.addEventListener(kind,deny,true);};'+
    'Object.defineProperty(navigator.serviceWorker,"register",{value:()=>Promise.reject(Error("SW disabled in isolated tests")),configurable:false,writable:false});'+
    'Object.defineProperty(window,"__devBlockFiles",{value:block,configurable:true,writable:false});}'+
    'if(owner===null)localStorage.setItem(policy.marker,policy.buildId);'+
    'const html=JSON.parse(document.getElementById("dev-player-payload").textContent);'+
    'document.open();document.write(html.replace(/<html(?=[\\s>])/,\'<html data-lonelysail-dev-panel="\'+policy.buildId+\'"\'));document.close();'+
    '}catch(e){document.getElementById("dev-boot-status").textContent=e instanceof Error?e.message:"Developer test did not start.";}})();'+
    '</script></html>';
}
module.exports={config,wrapDeveloperPlayer,CSP};
