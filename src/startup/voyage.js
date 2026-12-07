/* ---------- boot ---------- */
Galley.init(); ShoreSalvage.init(); MailRelay.init();
PortOffice.init(); FogVoyage.init(); OffshoreMail.init(); Mailwatch.init(); Ledger.init();
canvas.addEventListener('webglcontextlost', () => {
  if (!Ledger.loaded) return;
  Freight.checkpoint(); FogVoyage.checkpoint(); MailRelay.checkpoint(); OffshoreMail.checkpoint();
  // Ledger.change waits for ready before opening its write. This read is queued
  // behind those transactions so an immediate driver restore cannot abort them.
  pendingVoyageWrites=Ledger.ready.then(()=>new Promise(resolve=>{
    const tx=Ledger.db.transaction('accounts','readonly');
    tx.objectStore('accounts').getKey('captain');
    tx.oncomplete=tx.onabort=resolve;
  })).catch(error=>console.warn('voyage checkpoint',error));
});
byId('quay-deliver').onclick=async function() {
  const cargo=Freight.current();
  if (this.disabled || !cargo || document.querySelector('dialog[open]') || Fishing.phase!=='off' ||
      Naturalist.active || TempleView.active || SailTrial.phase==='sailing') return;
  this.disabled=true;
  try {
    if (PassagePilot.target) PassagePilot.stop();
    await Freight.deliver(cargo.id,true);
  } catch (error) { UI.toast(error.message); }
  finally { this.disabled=false; }
};
Spray.init(); Fish.init(); Birds.init(); UI.init(); FishingHUD.init(); WMap.init(); VoyageSurvival.init();
byId('fish-open').onclick = toggleFishing;
Anchorage.init();
const savedAnchorage=Anchorage.read();
const resumeVoyage=savedAnchorage?.position || recoveredVoyage;
if (savedAnchorage) {
  UI.board(savedAnchorage.ship);
  underway=true;
  bootRoot.setAttribute('data-direct-voyage','');
  Anchorage.point=savedAnchorage.point;
}
Anchorage.sync();
const station = voyage?.site === 'temple' ? templeSite : voyage?.site === 'sleeper' ? sleeperBank :
  voyage?.waterMark || voyage?.mythSite || voyage?.region || Islands.landmarks.find(i => i.kind === voyage?.site) || DEPARTURE;
// Enter on the western shoulder of the swell, crossing the reef on a reach.
const approachBearing = sleeperBank.yaw - 12 / 660;
Waves.originX = fromRlyeh ? sleeperBank.x + Math.sin(approachBearing)*660 : station.x + (voyage?.dx || 0);
Waves.originZ = fromRlyeh ? sleeperBank.z + Math.cos(approachBearing)*660 : station.z + (voyage?.dz || 0);
if (resumeVoyage) {
  Waves.originX=resumeVoyage.x; Waves.originZ=resumeVoyage.z;
  S.dist=resumeVoyage.distance; S.wt=resumeVoyage.airTime;
  manualPace.fast=resumeVoyage.fast===true; manualPace.sync();
}
Islands.update(0);
Weather.hour = resumeVoyage?.hour ?? voyage?.hour ?? (fromRlyeh ? 10.4 : 6.52);
byId('practice-return').hidden=!isVoyagePreview();
const practiceWeather=QS.has('weather-practice') && isVoyagePreview() ? OVR[Number(QS.get('weather-practice'))] : null;
Weather.init(practiceWeather || (resumeVoyage ? OVR[resumeVoyage.weather] : fromRlyeh ? rlyehFront : OVR.find(p => p.name === voyage?.weather)));
if (resumeVoyage?.hourTgt!=null) Weather.jumpHour(resumeVoyage.hourTgt);
byId('weather-mode').value = String(Weather.ovr);
Waves.windAng = Weather.windBearing(0);
// Begin on a beam reach through the water between the light and the needles.
Boat.heading = fromRlyeh ? sleeperBank.yaw + Math.PI + .24 : Waves.windAng - Math.PI / 2 - .07;
if (fromRlyeh) Cam.yawOff = 0;
Boat.u = 2; Boat.sheet = 0.9; Boat.autoTrim = true;
if (voyage) {
  if (voyage.course != null) Boat.heading = -voyage.course * Math.PI / 180;
  Boat.u = voyage.speed ?? 2.4; Boat.area = voyage.area ?? 1;
  if (!fromRlyeh) {
    Cam.mode = voyage.view ?? 0;
    Cam.yawRest = Cam.yawOff = (voyage.orbit ?? 24) * Math.PI / 180;
    Cam.dist = voyage.distance ?? 16; Cam.pitch = voyage.pitch ?? .10;
    Cam.frameX = voyage.frameX || 0; Cam.frameY = voyage.frameY || 0;
    Cam.minFrameAspect = voyage.minFrameAspect;
    Cam.vistaRange = voyage.vistaRange; Cam.vistaEye = voyage.vistaEye; Cam.deckEye = voyage.deckEye;
  }
}
if (resumeVoyage) {
  const {heading,u,v,area,sheet,autoTrim}=resumeVoyage;
  Object.assign(Boat,{heading,u,v,area,sheet,autoTrim});
  VoyageSurvival.ship=Boat.ship.id; VoyageSurvival.flood=resumeVoyage.flood;
  S.simT=resumeVoyage.waveTime;
}
WMap.build();
let last = null, running = true, faultStreak = 0, scenePresented = false, coverWasVisible=false;
const ecoFrameInterval=1000/30;
let nextEcoFrame=-Infinity;
function voyageRate() {
  if (VoyageSurvival.forcedPace) return 1;
  if (PassagePilot.target) return PassagePilot.effectiveRate;
  return manualPace.fast && manualPace.available() ? 3 : 1;
}
function resetVoyageClock() {
  last=null; nextEcoFrame=-Infinity;
  S.clockSlowed=false;
}
function advanceFrame(elapsed) {
  if (!Number.isFinite(elapsed) || elapsed<=0 || document.hidden || modalPaused()) return;
  const presentDt=Math.min(elapsed,.5);
  const interval=Math.min(presentDt,voyageRate()===3?.25:.5);
  // The skipper still works the sheets at real-time speed in manual cruise.
  // The pilot trims in simulation time and may downshift before landfall.
  const inputScale=presentDt/interval;
  const deadline=performance.now()+7;
  let remaining=interval, simulated=0;
  // Keep some progress after every visible stall. Discard the excess rather
  // than carrying old inputs into later frames, which can lead to a second stall.
  while (remaining>1e-7 && simulated<1.2-1e-7 && !modalPaused()) {
    const rate=voyageRate();
    const piloting=!!PassagePilot.target;
    const dt=Math.min(remaining*rate, piloting && rate>1?.12:.04, 1.2-simulated);
    const wall=dt/rate;
    const inputDt=wall*inputScale;
    simulateVoyage(dt,piloting ? dt : inputDt,inputDt);
    simulated+=dt;
    remaining-=wall;
    if (remaining>1e-7 && performance.now()>=deadline) break;
  }
  const advanced=interval-remaining;
  // Fast passage already displays its measured multiplier. Surface overload
  // for normal sailing and fishing when their clock has materially slowed.
  if (elapsed>.5 || (elapsed-advanced>.075 && !PassagePilot.target)) S.clockSlowed=true;
  else if (elapsed-advanced<.025) S.clockSlowed=false;
  presentVoyage(presentDt);
}
function frame(now) {
  const paused = modalPaused();
  const elapsed=last===null || paused ? 0 : (now-last)/1000;
  last=document.hidden || paused ? null : now;
  if (runtimeHalted) return;
  try {
    if (!document.hidden) {
      const coverVisible=scenePresented && !underway && !UI.hidden && !Naturalist.active &&
        Fishing.phase==='off' && !bootRoot.hasAttribute('data-preview-water');
      if (!paused) {
        const measure=RenderResolution.automatic && !coverVisible;
        const simStart=measure ? performance.now() : 0;
        if (elapsed>0) {
          const pilot=PassagePilot.target, before=S.simT;
          advanceFrame(elapsed);
          if (pilot && PassagePilot.target===pilot) PassagePilot.measureRate(elapsed,S.simT-before);
        }
        if (measure) RenderResolution.observe(elapsed,(performance.now()-simStart)*.001,seaFrameTimer.read(now));
      }
      // Keep the clock running under the cover. The first frame, unlike
      // subsequent covered frames, must be drawn even with an open panel.
      const eco=RenderResolution.eco;
      const due=!eco || now>=nextEcoFrame-1;
      if ((!paused && !coverVisible && due) || (!coverVisible && coverWasVisible) || !scenePresented || resize() || faultStreak) {
        const timed=!paused && !coverVisible && RenderResolution.automatic &&
          (elapsed>.028 || RenderResolution.level<6) && seaFrameTimer.begin(now);
        try { render(); }
        finally { if (timed) gl.endQuery(seaFrameTimer.ext.TIME_ELAPSED_EXT); }
        // Align to the scheduled time on normal frames to avoid drifting to
        // 20–25 FPS on screens whose refresh rate is not a multiple of 30.
        nextEcoFrame=!eco ? -Infinity :
          (!due || now-nextEcoFrame>=ecoFrameInterval ? now : nextEcoFrame)+ecoFrameInterval;
      }
      coverWasVisible=coverVisible;
    }
    if (faultStreak) { faultStreak=0; byId('err').replaceChildren(); }
  } catch (error) {
    console.error(error);
    if (runtimeHalted) return;
    if (++faultStreak >= 3) {
      haltVoyage('航行连续出错，已暂停。刷新后可重新启航，已写入航簿的进度会保留。', error?.stack || error);
      return;
    }
    byId('err').textContent='航行画面暂时中断，正在恢复。';
  }
  if (running) requestAnimationFrame(frame);
}
function warm(sec) { for (let i = 0; i < sec * 30; i++) step(1 / 30); }
const launch = byId('launch');
function resumeVoyageAudio() {
  const ctx = Snd.ctx;
  if (!runtimeHalted && ctx && !document.hidden && ctx.state !== 'running' && ctx.state !== 'closed') {
    ctx.resume().catch(e => console.warn('audio resume', e));
  }
}
document.addEventListener('visibilitychange', () => {
  resetVoyageClock();
  if (document.hidden) { resetInput(); Storm.pending = null; }
  if (!Snd.ready) return;
  if (document.hidden) Snd.ctx.suspend().catch(e => console.warn('audio suspend', e));
  else resumeVoyageAudio();
});
addEventListener('pagehide', resetVoyageClock);
addEventListener('pageshow', resetVoyageClock);
document.addEventListener('freeze', resetVoyageClock);
document.addEventListener('resume', resetVoyageClock);
function syncVoyageAudio() {
  bootRoot.toggleAttribute('data-underway',underway);
  if (underway) {
    const hud=byId('hud');
    if (!hud.classList.contains('underway')) {
      hud.classList.add('underway');
      byId('sail-orders').prepend(launch);
    }
    launch.hidden = Snd.ctx?.state === 'running';
    if (!launch.hidden) { launch.textContent='开启声音'; launch.title='开启航行声音'; }
  }
  Storm.resumeThunder();
}
function activateVoyageAudio(castOff=false) {
  if (runtimeHalted) return;
  try {
    if (!Snd.ready) {
      Snd.init();
      Snd.ctx.addEventListener('statechange', syncVoyageAudio);
    }
    resumeVoyageAudio(); UI.applyVol();
    if (castOff) Snd.castOff();
  } catch (e) { console.warn('audio',e); }
  syncVoyageAudio();
}
// Scene links begin underway. A gesture on any control can unlock their audio.
function voyageGesture() {
  if (underway && !Snd.ready) activateVoyageAudio();
  else resumeVoyageAudio();
}
addEventListener('click', voyageGesture, true);
addEventListener('keydown', voyageGesture, true);
addEventListener('pointerdown', resumeVoyageAudio, true);
// The helmsman holds the heading the voyage opens on until the player steers.
function steadyDeparture() {
  if (!PassagePilot.target && SailTrial.phase!=='sailing') PassagePilot.departureHeading=Boat.heading;
}
function setSail(manual=false) {
  if (VoyageSurvival.phase!=='aboard') return;
  if (underway) {
    if (Snd.ctx?.state !== 'running') activateVoyageAudio();
    return;
  }
  underway=true;
  if(bootRoot.dataset.boot==='loading') bootRoot.setAttribute('data-departing','');
  Boat.u=manual ? 2.4 : 2;
  if (manual) Boat.area=.8;
  byId('keeper-call').hidden=true; manualPace.sync();
  steadyDeparture();
  activateVoyageAudio(true);
  UI.toast(PassagePilot.departureHeading!==null ? '已稳住出港航向 · 转舵即可接管' : '已启航');
}
document.removeEventListener('click',queueEarlyDeparture);
function previewHarbour() {
  if (!underway) document.documentElement.toggleAttribute('data-preview-water',true);
}
canvas.addEventListener('pointerdown',previewHarbour);
canvas.addEventListener('wheel',previewHarbour,{passive:true});
byId('actions').addEventListener('click',previewHarbour);
byId('keeper-call').addEventListener('click',previewHarbour);
launch.addEventListener('click', () => setSail(true));
resize();
warm(resumeVoyage ? .1 : fromRlyeh ? 4 : voyage ? 2.4 : .5);
// Scene links and the Rlyeh encounter open with the voyage already under way and never
// pass through setSail(), so they get the same steady hand on the tiller. A scene that
// opens at anchor does not: a hard-over rudder on a stopped boat only looks wrong.
if (!Anchorage.point && (resumeVoyage ? resumeVoyage.u>0 : fromRlyeh || (voyage && voyage.speed!==0))) steadyDeparture();
if (!savedAnchorage) {
  if (voyage?.site === 'temple') { TempleView.update(); TempleView.toggle(); Cam.update(0); }
  if (voyage?.id === '15') Whales.surfacePass();
  if (voyage?.id === '16') Birds.morningPass();
  if (fromRlyeh) { underway = true; Boat.u = 2; }
}
if (isVoyagePreview() && QS.has('swell-practice')) Waves.startSurge();
if(queuedDeparture) setSail(true);
syncVoyageAudio();
function finishStartupPrograms() {
  startupPrograms=null;
  // These samplers are active even on open ocean before the first coast tile.
  // Unit 0 can hold the same scene colour texture the single-sample pass writes.
  for (const program of [PR.boat, PR.isl, PR.islDepth]) {
    gl.useProgram(program.p);
    gl.uniform1i(program.u.uIslandReliefMap, 14);
    gl.uniform1i(program.u.uLastReliefMap, 15);
  }
  bindWindPatches(PR.ocean);
  // Water parcels use the same dispersion as boat physics at both foam ages.
  const foamLag=new Float32Array(NW*4);
  for(let i=0;i<NW;i++){
    const w=Waves.om[i];
    foamLag.set([Math.cos(.85*w),Math.sin(.85*w),Math.cos(2.4*w),Math.sin(2.4*w)],i*4);
  }
  gl.useProgram(PR.ocean.p);
  gl.uniform4fv(PR.ocean.u.uFoamLag,foamLag);
  Schools.bindPoses(PR.ocean);
  bindSleeperRelief(PR.sleeper);
  bindMantleSculpt(PR.sleeper);
  seaFilm=bakeSurfaceTexture(seaFilmProgram,gl.RGBA8,'浪面纹理 RGBA8');
  waveDetail=bakeSurfaceTexture(waveDetailProgram,HAS_FLOAT?gl.RGBA16F:gl.RGBA8,'海浪频谱');
}
let linkedPrograms=0;
function startRenderer() {
  if (runtimeHalted || gl.isContextLost()) return;
  try {
    const testing=QS.has('test'), total=startupPrograms.length;
    const deadline=performance.now()+8;
    for(const link of startupPrograms){
      if(link.finished) continue;
      if(!testing && parallelCompile && !gl.getProgramParameter(link.p,parallelCompile.COMPLETION_STATUS_KHR)) continue;
      link.finish(); link.finished=true; linkedPrograms++;
      // Without parallel compilation, checking a link can block on the GPU.
      // Give input and paint a turn between batches of completed programs.
      if(!testing && performance.now()>=deadline) break;
    }
    if(linkedPrograms<total){
      bootStatus('正在准备航行画面',linkedPrograms,total+2);
      requestAnimationFrame(startRenderer); return;
    }
    finishStartupPrograms();
    bootStatus('正在绘制海面',total+1,total+2);
    window.GAME = { warm, step, render, Cam, Boat, Weather, Sky, Waves, Fish, Fishing, Birds, Whales, Islands, Schools, S, WMap, Globe, SeaRegions, Chart };
    if (byId('fleet').open) showDockModels();
    if (QS.has('test')) { running=false; resize(); } else requestAnimationFrame(frame);
  } catch (error) {
    haltVoyage('海面未能启动。请刷新页面重试。',error.stack || String(error));
    console.error(error);
  }
}
bootRoot.setAttribute('data-controls-ready','');
bootStatus('正在准备航行画面',0,startupPrograms.length+2);
if(QS.has('test')) startRenderer(); else requestAnimationFrame(startRenderer);
