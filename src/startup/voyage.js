import { Activity } from '../voyage/activity.js';
import { Boat } from '../vessels/boat-state.js';
import { byId, toast } from '../ui/dom.js';
import { bootRoot, getModelFiles, isOnDemandModel, releaseLaunchListener, requestDeparture } from './cover-state.js';
import { QS, fromRlyeh, isVoyagePreview, rainLighthouse, rainLighthouseTrial, voyage } from '../voyage/catalog.js';
import { sceneOrigin } from '../world/vantage-scenes.js';
import { chooseRainStart, rainApproachHeading } from '../voyage/rain-lighthouse.js';
import { Globe, HARBOURS, sleeperBank } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { OVR, WMap, Weather, rlyehFront } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { initializeWaterplanes } from '../vessels/hull-dynamics.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { DriftLantern } from '../world/drift-lantern.js';
import { Snd } from '../audio/soundscape.js';
import { activateVoyageAudio, resumeVoyageAudio, syncVoyageAudio } from '../audio/voyage-audio.js';
import { manualPace, restoreVoyageEntry } from '../voyage/routes.js';
import { initializeSceneResources } from '../render/scene-resources.js';
import { initializeStaticTargets } from '../render/static-targets.js';
import { resize } from '../render/targets.js';
import { Storm } from '../world/trail-and-storm.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { HomeBay } from '../voyage/home-bay.js';
import { Chart } from '../navigation/chart.js';
import { TempleView } from '../voyage/temple-view.js';
import { HelmAssist, PassagePilot } from '../navigation/pilotage.js';
import { installHelmInput, resetInput } from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { Archaeology } from '../journal/archaeology.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { UI } from '../ui/hud.js';
import { initTelemetrySwitch } from '../diagnostics/panel.js';
import { FishingEcology } from '../fishing/school-ecology.js';

import { Galley } from '../harbour/galley.js';
import { toggleFishing } from '../fishing/station-and-sound.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { S, scenePresented, setUnderway, underway, recoveredVoyage, resumeVoyage, setResumeVoyage } from '../voyage/state.js';
import { step } from '../voyage/simulation.js';
import { openVoyageLedger } from './ledger.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { Anchorage } from '../voyage/anchorage.js';
import { CampShore } from '../camping/shore.js';
import { watchGraphicsRecovery } from './graphics-recovery.js';
import { observeVoyagePauses, resetVoyageClock } from './frame-loop.js';
import { render, startVoyageRenderer } from '../render/coordinator.js';
import { SeaBottles } from '../community/bottles.js';
import { EncounterWatch } from '../community/encounter-watch.js';
import { EncounterInvite } from '../community/encounter-invite.js';
import { HarbourContracts } from '../harbour/contracts.js';
import { angWrap, radiansPerDegree } from '../core/math.js';
import { prepareVoyageModels } from '../render/scene/asset-gltf.js';
import { beginDeparturePreview, departureSailArea, finishDeparturePreview, isDeparturePreview } from './departure-preview.js';
import { advanceSeaState } from '../voyage/sea-state.js';
import { openStartScreen } from './start-screen.js';
import { initFreeSail } from '../voyage/free-sail.js';
import { StoryRunner } from '../story/runner.js';
import { Ledger } from '../storage/ledger.js';
import { launchStoryPrologue, storyPrologueCandidate } from './prologue.js';
import { haltVoyage } from './runtime-status.js';

let harbourReach;

function warm(sec) { for (let i = 0; i < sec * 30; i++) step(1 / 30); }

function voyageGesture() {
  if (bootRoot.dataset.boot!=='ready') return;
  if (underway && !Snd.ready) activateVoyageAudio();
  else resumeVoyageAudio();
}

// The helmsman holds the heading the voyage opens on until the player steers.
function steadyDeparture(heading=Boat.heading) {
  if (!PassagePilot.target && Activity.trial!=='sailing') {
    PassagePilot.departureHeading=heading;
    PassagePilot.turningOut=Math.abs(angWrap(heading-Boat.heading))>.12;
  }
}
function setSail(manual=false) {
  if (!scenePresented && bootRoot.hasAttribute('data-manual-frames')) render();
  if (bootRoot.dataset.boot!=='ready') { requestDeparture(); return; }
  if(manual) Cabin.close();
  if (Activity.survival!=='aboard') return;
  if (underway || VoyageSurvival.castOffSaved()) {
    if (Snd.ctx?.state !== 'running') activateVoyageAudio(true);
    return;
  }
  if (launchStoryPrologue()) return;
  // The harbour circuit can be on any tack when the player takes over.
  // Keep the hull's momentum and let the tiller come onto the clear outbound reach.
  const leavingCircuit=isDeparturePreview();
  const departureHeading=leavingCircuit ? harbourReach : Boat.heading;
  if (leavingCircuit) finishDeparturePreview();
  else {
    Boat.u=manual ? 2.4 : 2;
    if (manual) Boat.area=.8;
  }
  setUnderway(true);
  byId('keeper-call').hidden=true; manualPace.sync();
  steadyDeparture(departureHeading);
  activateVoyageAudio(true);
  toast(PassagePilot.departureHeading!==null ? '已稳住出港航向 · 转舵即可接管' : '已启航');
}

function startVoyage() {
  if (!storyPrologueCandidate) { initializeVoyage(); return; }
  openVoyageLedger();
  Ledger.ready.then(initializeVoyage).catch(error=>haltVoyage('序章存档无法打开。',error));
}

function initializeVoyage() {
  installHelmInput();
  // The berth cargo is in the first frame. The camp, turtle, cabin and wreck models
  // parse when their scene first asks for them, from the file this document retained.
  const modelsReady=prepareVoyageModels(getModelFiles().filter(url=>!isOnDemandModel(url)));
  restoreVoyageEntry();
  const storyRain=storyPrologueCandidate && Ledger.state.navigation.prologue==='rain';
  const rainEntry=storyRain && !Ledger.state.navigation.position && !Ledger.state.navigation.casualty;
  const opening=rainEntry ? rainLighthouse : voyage;
  if (rainEntry) {
    setUnderway(true);
    bootRoot.setAttribute('data-direct-voyage','');
  }
  Boat.ship=FLEET[0];
  initializeWaterplanes(FLEET);
  initializeSceneResources();
  initializeStaticTargets();
  watchGraphicsRecovery();
  /* ---------- boot ---------- */
  Galley.init(); ShoreSalvage.init(); Archaeology.init(); Naturalist.init(); TempleView.init(); FishingEcology.init();
  PortOffice.init(); HarbourContracts.init(); DriftLantern.init(); StoryRunner.init();
  if (!storyPrologueCandidate) openVoyageLedger();
  byId('quay-deliver').onclick=async function() {
    const cargo=Freight.current();
    if (this.disabled || !cargo || document.querySelector('dialog[open]') || Activity.fishing!=='off' ||
        Activity.naturalist || Activity.temple || Activity.trial==='sailing') return;
    this.disabled=true;
    try {
      if (PassagePilot.target) PassagePilot.stop();
      await Freight.deliver(cargo.id,true);
    } catch (error) { toast(error.message); }
    finally { this.disabled=false; }
  };
  Fish.init(); Birds.init(); UI.init(); FishingHUD.init(); WMap.init(); VoyageSurvival.init();
  byId('fish-open').onclick = toggleFishing;
  Cabin.init();
  HomeBay.init();
  Anchorage.init();
  CampShore.init();
  const companionInvite=bootRoot.dataset.communityApi && QS.get('practice')==='companion' &&
    !voyage && !fromRlyeh && EncounterInvite.read(location.hash);
  const companionDeparture=companionInvite && EncounterInvite.departureNear(companionInvite);
  const savedAnchorage=companionDeparture || rainLighthouseTrial ? null : Anchorage.read();
  setResumeVoyage(companionDeparture ? null : savedAnchorage?.position || recoveredVoyage);
  if (companionDeparture) {
    setUnderway(false);
    bootRoot.removeAttribute('data-direct-voyage');
  }
  if (savedAnchorage) {
    UI.board(savedAnchorage.ship);
    setUnderway(true);
    bootRoot.setAttribute('data-direct-voyage','');
    Anchorage.point=savedAnchorage.point;
  }
  const harbourPassage=beginDeparturePreview(resumeVoyage,companionDeparture,storyRain);
  Anchorage.sync();
  const origin = sceneOrigin(opening);
  // Enter on the western shoulder of the swell, crossing the reef on a reach.
  const approachBearing = sleeperBank.yaw - 12 / 660;
  Waves.originX = fromRlyeh ? sleeperBank.x + Math.sin(approachBearing)*660 : origin.x;
  Waves.originZ = fromRlyeh ? sleeperBank.z + Math.cos(approachBearing)*660 : origin.z;
  const rainCape=(storyRain || rainLighthouseTrial) && HARBOURS.find(p=>p.id==='cape');
  if ((rainEntry || rainLighthouseTrial) && !resumeVoyage) {
    const start=chooseRainStart(rainCape,(...args)=>Globe.clearLeg(...args));
    // If no long corridor passes the chart clearance check, retain the
    // existing Cape scene's short starting position and label it as such.
    if (start) {
      Waves.originX=start.x; Waves.originZ=start.z;
    } else if (rainLighthouseTrial) byId('rain-guide-title').textContent='雨中的灯塔 · 短程试航';
  }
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
  Weather.hour = resumeVoyage?.hour ?? opening?.hour ?? harbourPassage?.hour ?? (fromRlyeh ? 10.4 : 6.52);
  // The prologue is lit for one moment of the night; let the clock run and it drifts out of that look.
  if (storyRain || rainLighthouseTrial) Weather.paused=true;
  byId('practice-return').hidden=!isVoyagePreview();
  const openingReady=openStartScreen();
  initFreeSail();
  const practiceWeather=!rainLighthouseTrial && QS.has('weather-practice') && isVoyagePreview() ? OVR[Number(QS.get('weather-practice'))] : null;
  Weather.init(practiceWeather || (resumeVoyage ? OVR[resumeVoyage.weather] : fromRlyeh ? rlyehFront : OVR.find(p => p.name === (harbourPassage?.weather || (storyRain ? rainLighthouse.weather : voyage?.weather)))));
  if (resumeVoyage?.hourTgt!=null) Weather.jumpHour(resumeVoyage.hourTgt);
  initTelemetrySwitch(byId('telemetry-toggle'), byId('telemetry-corner'));
  byId('weather-mode').value = String(Weather.ovr);
  Waves.windAng = Weather.windBearing(0);
  // Begin on a beam reach through the water between the light and the needles.
  harbourReach=Waves.windAng-Math.PI/2-.07;
  Boat.heading = fromRlyeh ? sleeperBank.yaw + Math.PI + .24 : harbourReach;
  if (companionDeparture) Boat.heading=companionDeparture.heading;
  if (fromRlyeh) Cam.yawOff = 0;
  Boat.u = 2; Boat.sheet = 0.9; Boat.autoTrim = HelmAssist.trim;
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
  if (opening) {
    if (rainCape) Boat.heading=rainApproachHeading(Waves.originX,Waves.originZ,rainCape)+.24;
    else if (opening.course != null) Boat.heading = -opening.course * Math.PI / 180;
    Boat.u = opening.speed ?? 2.4; Boat.area = opening.area ?? 1;
    if (!fromRlyeh) {
      Cam.mode = opening.view ?? 0;
      Cam.yawRest = Cam.yawOff = (opening.orbit ?? 24) * Math.PI / 180;
      Cam.dist = opening.distance ?? 16; Cam.pitch = opening.pitch ?? .10;
      Cam.frameX = opening.frameX || 0; Cam.frameY = opening.frameY || 0;
      Cam.minFrameAspect = opening.minFrameAspect;
      Cam.vistaRange = opening.vistaRange; Cam.vistaEye = opening.vistaEye; Cam.deckEye = opening.deckEye;
    }
  }
  if (resumeVoyage) {
    const {heading,u,v,area,sheet,autoTrim}=resumeVoyage;
    Object.assign(Boat,{heading,u,v,area,sheet,autoTrim});
    VoyageSurvival.ship=Boat.ship.id; VoyageSurvival.flood=resumeVoyage.flood;
    S.simT=resumeVoyage.waveTime;
  }
  WMap.build();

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


  // Scene links begin underway. A gesture on any control can unlock their audio.
  addEventListener('click', voyageGesture, true);
  addEventListener('keydown', voyageGesture, true);
  addEventListener('pointerdown', resumeVoyageAudio, true);
  releaseLaunchListener();
  byId('launch').addEventListener('click', () => setSail(true));
  resize();
  warm(resumeVoyage ? .1 : fromRlyeh ? 4 : voyage ? 2.4 : .5);
  // Scene links and the Rlyeh encounter open with the voyage already under way and never
  // pass through setSail(), so they get the same steady hand on the tiller. A scene that
  // opens at anchor does not: a hard-over rudder on a stopped boat only looks wrong.
  if (!storyRain && !rainLighthouseTrial && !Anchorage.point && (resumeVoyage ? resumeVoyage.u>0 : fromRlyeh || (voyage && voyage.speed!==0))) steadyDeparture();
  if (!savedAnchorage) {
    if (voyage?.site === 'temple') { TempleView.update(); TempleView.toggle(); Cam.update(0); }
    if (voyage?.id === '15') Whales.surfacePass();
    if (voyage?.id === '16') Birds.morningPass();
    if (fromRlyeh) { setUnderway(true); Boat.u = 2; }
  }
  if (isVoyagePreview() && QS.has('swell-practice')) Waves.startSurge();
  syncVoyageAudio();
  SeaBottles.init();
  EncounterWatch.init(companionDeparture ? companionInvite : null);
  Chart.openSharedWaypoint(location.hash);
  const sharedMarkId=QS.get('mark');
  if (sharedMarkId && !Chart.target) {
    const sharedMark=Chart.places.find(place=>place.id===sharedMarkId);
    if (sharedMark) Chart.select(sharedMark);
  }
  if (rainCape) {
    Chart.select(rainCape);
    if (rainLighthouseTrial) byId('rain-lighthouse-guide').hidden=false;
  }
  observeVoyagePauses();
  bootRoot.setAttribute('data-controls-ready','');
  if (storyPrologueCandidate) openingReady.then(()=>startVoyageRenderer(modelsReady)).catch(error=>haltVoyage('启动页无法打开。',error));
  else startVoyageRenderer(modelsReady);
}

export { setSail, startVoyage };
