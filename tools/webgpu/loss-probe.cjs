'use strict';

// Serialized into the QA page before any adapter is requested. No effect on release builds.
function installGpuLossProbe({run = null, pass = null} = {}) {
  const devices = [], deviceStates = new WeakMap(), events = [], samples = [];
  const storageKey = 'lab-gpu-pagehide';
  const bakeFenceMode = new URLSearchParams(location.search).get('labbakefence');
  let gateStartup=false, startupFence, startupFenceReleased=false;
  function enableStartupFence() {
    gateStartup = new URLSearchParams(location.search).get('labfirstfence')==='1' && !window.LoneSailCover?.graphicsRecoveryMode;
  }
  let previousPagehide = null;
  try {
    previousPagehide = JSON.parse(sessionStorage.getItem(storageKey));
    sessionStorage.removeItem(storageKey);
  } catch {
    // A restricted storage context can still report the current page.
    previousPagehide = null;
  }
  const now = () => Math.round(performance.now());
  const context = () => {
    const qa = window.sailQA, rt = qa?.RT;
    return {atMs:now(), simT:qa?.S?.simT ?? null, boot:document.documentElement.dataset.boot ?? null,
      actual:window.LoneSailCover?.preparedGraphics?.()?.api ?? null, hidden:document.hidden, target:rt ? [rt.w, rt.h] : null, memory:qa ? {...qa.gpuMemory} : null};
  };
  const mark = (event, detail = {}) => {
    if (events.length === 32) events.shift();
    events.push({event, ...context(), ...detail});
  };
  for (const event of ['pagehide', 'pageshow', 'visibilitychange']) {
    addEventListener(event, e => {
      mark(event, 'persisted' in e ? {persisted:e.persisted} : {});
      if (event === 'pagehide') {
        try { sessionStorage.setItem(storageKey, JSON.stringify(snapshot())); }
        catch { /* Continue navigating if storage is restricted or full. */ }
      }
    }, true);
  }
  const sample = () => ({...context(), devices:devices.map(d => ({id:d.id, submitted:d.submitted,
    completedThrough:d.completedThrough, lastSubmitMs:d.lastSubmitMs, lastCompletionMs:d.lastCompletionMs,
    pendingFence:d.pendingFence, pendingBakeFence:d.pendingBakeFence, loss:d.loss}))});
  const snapshot = () => ({run, pass, timeOrigin:performance.timeOrigin, ...sample(), events:events.slice()});
  function observeFence(d, queue, kind='pendingFence') {
    const fence = d[kind] = {through:d.submitted, sinceMs:now()};
    const settle = (status, error) => {
      const atMs = now();
      if (status==='resolved' && !d.loss && fence.through>=d.completedThrough) {
        d.completedThrough = fence.through;
        d.lastCompletionMs = atMs;
      }
      if (kind==='pendingBakeFence') mark('oceanBakeFenceSettled', {id:d.id, ...fence, status, afterLoss:!!d.loss});
      else if (fence.through===1) mark('firstFenceSettled', {id:d.id, ...fence, status, afterLoss:!!d.loss});
      if (status==='rejected') mark('fenceRejected', {id:d.id, ...fence, message:String(error)});
      d[kind] = null;
      return status==='resolved' && !d.loss;
    };
    try {
      return queue.onSubmittedWorkDone().then(() => settle('resolved'), error => settle('rejected', error));
    } catch (error) {
      return Promise.resolve(settle('rejected', error));
    }
  }
  function beginSubmission(device) {
    const d = deviceStates.get(device);
    if (d && d.submitted<4) return [];
  }
  function recordSubmit(device, labels) {
    const d = deviceStates.get(device);
    if (!d) return;
    d.submitted++;
    d.lastSubmitMs = now();
    if (d.submitted===1) {
      const fence=observeFence(d, device.queue);
      if (gateStartup && labels?.length===2 && labels.every(label=>label==='shadow clear')) {
        mark('startupFenceWaiting', {id:d.id});
        startupFence=fence.then(ok=>{
          startupFenceReleased=ok;
          mark(ok?'startupFenceReleased':'startupFenceStopped', {id:d.id});
          return ok;
        });
      }
    }
    if (labels) {
      const root = document.documentElement;
      mark('startupSubmit', {id:d.id, submitted:d.submitted, labels, submitMs:d.lastSubmitMs,
        fenceRequestedMs:d.pendingFence?.sinceMs ?? null, pipelineMs:Number(root.dataset.pipelineMs) || null,
        rendererReady:window.sailQA?.rendererReady ?? false, scenePresented:root.hasAttribute('data-scene-presented')});
    }
  }
  function observeOceanBake(device) {
    const d=deviceStates.get(device);
    if (!d || d.loss || window.LoneSailCover?.graphicsRecoveryMode || !['observe','wait'].includes(bakeFenceMode)) return;
    mark('oceanBakeFenceRequested', {id:d.id, through:d.submitted, wait:bakeFenceMode==='wait'});
    const fence=observeFence(d, device.queue, 'pendingBakeFence');
    if (bakeFenceMode==='wait') return fence;
  }
  window.gpuLossProbe = {beginSubmission, recordSubmit, observeOceanBake, enableStartupFence, startupFence:()=>startupFence,
    blockedStartupFence:()=>startupFenceReleased ? null : startupFence, snapshot, report:() => ({...snapshot(), previousPagehide, samples:samples.slice()})};
  if (!navigator.gpu) return;
  const requestDevice = GPUAdapter.prototype.requestDevice;
  const destroy = GPUDevice.prototype.destroy;
  GPUAdapter.prototype.requestDevice = async function(...args) {
    mark('requestDevice');
    const device = await requestDevice.apply(this, args);
    const d = {id:devices.length+1, submitted:0, completedThrough:0, lastSubmitMs:null, lastCompletionMs:null,
      pendingFence:null, pendingBakeFence:null, loss:null, device:new WeakRef(device)};
    deviceStates.set(device, d);
    devices.push(d);
    mark('deviceReady', {id:d.id});
    device.lost.then(({reason,message}) => {
      d.loss = {reason,message};
      mark('deviceLost', {id:d.id, reason, message, submitted:d.submitted, completedThrough:d.completedThrough,
        pendingFence:d.pendingFence, pendingBakeFence:d.pendingBakeFence});
      d.device = null;
    });
    return device;
  };
  GPUDevice.prototype.destroy = function(...args) {
    const d = deviceStates.get(this);
    mark('destroyCalled', {id:d?.id ?? null, stack:new Error().stack?.slice(0, 800)});
    return destroy.apply(this, args);
  };
  setInterval(() => {
    for (const d of devices) {
      const queue = d.device?.deref()?.queue;
      if (!queue || d.pendingFence || d.pendingBakeFence || d.submitted === d.completedThrough) continue;
      observeFence(d, queue);
    }
    if (samples.length === 60) samples.shift();
    samples.push(sample());
  }, 500);
}

module.exports = {installGpuLossProbe};
