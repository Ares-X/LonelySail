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
}
if (savedAnchorage) {
  UI.board(savedAnchorage.ship);
  underway=true;
  bootRoot.setAttribute('data-direct-voyage','');
  Anchorage.point=savedAnchorage.point;
}
// Shared bearings, invitations and recovered boats retain their original starting position.
let harbourPassage=!underway && !resumeVoyage && !fromRlyeh && !companionDeparture &&
  !isVoyagePreview() && !QS.has('mark') && !location.hash ? departurePassage : null;
if (!harbourPassage) stopDeparturePassages();
let harbourLight=null;
function isDeparturePreview() {
  return !!harbourPassage && !underway && VoyageSurvival.phase==='aboard';
}
function refreshDepartureWeather() {
  byId('departure-weather').hidden=!isDeparturePreview();
}
function finishDeparturePreview(restoring=false) {
  if (!harbourPassage) return;
  stopDeparturePassages();
  harbourPassage=null; harbourLight=null;
  byId('departure-weather').hidden=true;
  Weather.setOverride(-1);
  byId('weather-mode').value='-1';
  if (restoring) {
    Object.assign(Weather.preview,NATURAL_PREVIEW);
    Object.assign(Weather.lead,NATURAL_PREVIEW);
    Storm.strike=null; Storm.flash=0;
    Cam.departureFraming=0; Cam.dist=16; Cam.pitch=.1;
    Cam.yawRest=Cam.yawOff=.45;
  }
}
document.addEventListener('departurepassagechange',()=>{
  if (!isDeparturePreview()) return;
  harbourPassage=departurePassage;
  // Use the shorter arc across midnight and start from the actual light on deck.
  const distance=(harbourPassage.hour-Weather.hour+36)%24-12;
  harbourLight={from:Weather.hour,distance,elapsed:0};
  Weather.setOverride(OVR.findIndex(p=>p.name===harbourPassage.weather));
  byId('weather-mode').value=String(Weather.ovr);
  Storm.departureTimer=2.3;
});
function advanceDepartureLight(dt) {
  if (!harbourLight) return;
  harbourLight.elapsed+=dt;
  const blend=smooth(0,2.4,harbourLight.elapsed);
  Weather.hour=(harbourLight.from+harbourLight.distance*blend+24)%24;
  if (blend===1) harbourLight=null;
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
Weather.hour = resumeVoyage?.hour ?? voyage?.hour ?? harbourPassage?.hour ?? (fromRlyeh ? 10.4 : 6.52);
byId('practice-return').hidden=!isVoyagePreview();
const practiceWeather=QS.has('weather-practice') && isVoyagePreview() ? OVR[Number(QS.get('weather-practice'))] : null;
Weather.init(practiceWeather || (resumeVoyage ? OVR[resumeVoyage.weather] : fromRlyeh ? rlyehFront : OVR.find(p => p.name === (harbourPassage?.weather || voyage?.weather))));
if (resumeVoyage?.hourTgt!=null) Weather.jumpHour(resumeVoyage.hourTgt);
byId('weather-mode').value = String(Weather.ovr);
Waves.windAng = Weather.windBearing(0);
// Begin on a beam reach through the water between the light and the needles.
const harbourReach=Waves.windAng-Math.PI/2-.07;
Boat.heading = fromRlyeh ? sleeperBank.yaw + Math.PI + .24 : harbourReach;
if (companionDeparture) Boat.heading=companionDeparture.heading;
if (fromRlyeh) Cam.yawOff = 0;
Boat.u = 2; Boat.sheet = 0.9; Boat.autoTrim = true;
function departureSailArea(wind) {
  return lerp(.8,.42,smooth(9,19,wind));
}
if (harbourPassage) {
  const W=Weather.cur;
  Boat.area=departureSailArea(W.wind);
  // Float the boat on the actual swell from its first frame, including when
  // the starting berth happens to lie in the trough or on the face of a crest.
  advanceSeaState(0,W,Waves.windAng,Weather.absX(),Weather.absZ());
  Waves.update(S.simT);
  const sx=Math.sin(Boat.heading),cz=Math.cos(Boat.heading);
  const span=.33*Boat.ship.length,beam=.4*Boat.ship.beam;
  const bow=Waves.height(Boat.x+sx*span,Boat.z+cz*span), stern=Waves.height(Boat.x-sx*span,Boat.z-cz*span);
  const port=Waves.height(Boat.x+cz*beam,Boat.z-sx*beam), starboard=Waves.height(Boat.x-cz*beam,Boat.z+sx*beam);
  Boat.y=(bow+stern+port+starboard)*.25-Boat.ship.loadDraft-.02;
  Boat.pitch=Math.atan2(stern-bow,2*span); Boat.roll=Math.atan2(port-starboard,2*beam);
  Cam.yawRest=Cam.yawOff=38*radiansPerDegree;
  Cam.dist=14; Cam.pitch=.11;
}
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
  if (bootRoot.dataset.boot!=='ready') return;
  if (underway && !Snd.ready) activateVoyageAudio();
  else resumeVoyageAudio();
}
addEventListener('click', voyageGesture, true);
addEventListener('keydown', voyageGesture, true);
addEventListener('pointerdown', resumeVoyageAudio, true);
// The helmsman holds the heading the voyage opens on until the player steers.
function steadyDeparture(heading=Boat.heading) {
  if (!PassagePilot.target && SailTrial.phase!=='sailing') {
    PassagePilot.departureHeading=heading;
    PassagePilot.turningOut=Math.abs(angWrap(heading-Boat.heading))>.12;
  }
}
function setSail(manual=false) {
  if (!scenePresented && bootRoot.hasAttribute('data-manual-frames')) render();
  if (bootRoot.dataset.boot!=='ready') { requestDeparture(); return; }
  if(manual) Cabin.close();
  if (VoyageSurvival.phase!=='aboard') return;
  if (underway) {
    if (Snd.ctx?.state !== 'running') activateVoyageAudio();
    return;
  }
  // The harbour circuit can be on any tack when the player takes over.
  // Keep the hull's momentum and let the tiller come onto the clear outbound reach.
  const leavingCircuit=isDeparturePreview();
  const departureHeading=leavingCircuit ? harbourReach : Boat.heading;
  if (leavingCircuit) finishDeparturePreview();
  else {
    Boat.u=manual ? 2.4 : 2;
    if (manual) Boat.area=.8;
  }
  underway=true;
  byId('keeper-call').hidden=true; manualPace.sync();
  steadyDeparture(departureHeading);
  activateVoyageAudio(true);
  UI.toast(PassagePilot.departureHeading!==null ? '已稳住出港航向 · 转舵即可接管' : '已启航');
}
document.removeEventListener('click',queueEarlyDeparture);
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
