/* ---------- boot ---------- */
Galley.init(); ShoreSalvage.init(); MailRelay.init(); Archaeology.init();
PortOffice.init(); FogVoyage.init(); OffshoreMail.init(); Mailwatch.init(); DriftLantern.init(); Ledger.init();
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
Cabin.init();
HomeBay.init();
Anchorage.init();
CampShore.init();
const companionInvite=bootRoot.dataset.communityApi && QS.get('practice')==='companion' &&
  !voyage && !fromRlyeh && EncounterInvite.read(location.hash);
const companionDeparture=companionInvite && EncounterInvite.departureNear(companionInvite);
const savedAnchorage=companionDeparture ? null : Anchorage.read();
const resumeVoyage=companionDeparture ? null : savedAnchorage?.position || recoveredVoyage;
if (companionDeparture) {
  underway=false;
  bootRoot.removeAttribute('data-direct-voyage');
  bootRoot.setAttribute('data-preview-water','');
}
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
if (companionDeparture) {
  Waves.originX=companionDeparture.x;
  Waves.originZ=companionDeparture.z;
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
if (companionDeparture) Boat.heading=companionDeparture.heading;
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
  if (document.hidden) { resetInput(); Storm.pending = null; VoyageLog.flush(true); }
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
  if(manual) Cabin.close();
  if (VoyageSurvival.phase!=='aboard') return;
  if (underway) {
    if (Snd.ctx?.state !== 'running') activateVoyageAudio();
    return;
  }
  underway=true;
  if (manual && !scenePresented) queuedDeparture=true;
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
if (queuedDeparture) setSail(true);
syncVoyageAudio();
SeaBottles.init();
EncounterWatch.init();
Chart.openSharedWaypoint(location.hash);
const sharedMarkId=QS.get('mark');
if (sharedMarkId && !Chart.target) {
  const sharedMark=Chart.places.find(place=>place.id===sharedMarkId);
  if (sharedMark) Chart.select(sharedMark);
}
observeVoyagePauses();
bootRoot.setAttribute('data-controls-ready','');
startVoyageRenderer();
