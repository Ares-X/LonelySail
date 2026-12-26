import { t } from '../i18n/language.js';
import { Activity } from '../voyage/activity.js';
import { Boat, noGoAngle } from '../vessels/boat-state.js';
import { byId, toast } from '../ui/dom.js';
import { bootRoot, getModelFiles, isOnDemandModel, releaseLaunchListener, requestDeparture } from './cover-state.js';
import { QS, fromRlyeh, isVoyagePreview, rainLighthouseTrial, voyage } from '../voyage/catalog.js';
import { sceneOrigin } from '../world/vantage-scenes.js';
import { chooseRainStart, rainApproachHeading } from '../voyage/rain-lighthouse.js';
import { Globe, HARBOURS, sleeperBank } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Tide } from '../world/tide.js';
import { FLEET } from '../vessels/fleet.js';
import { OVR, WMap, Weather, rlyehFront } from '../world/weather.js';
import { Islands, besideWood } from '../world/coastlines.js';
import { installNorthernLighthouses } from '../world/ancient-lighthouses.js';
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
import { primeVoyagePrograms } from '../render/startup.js';
import { resize } from '../render/targets.js';
import { Storm } from '../world/storm.js';
import { Cam } from '../voyage/camera.js';
import { Cabin } from '../voyage/cabin.js';
import { HomeBay } from '../voyage/home-bay.js';
import { Chart } from '../navigation/chart.js';
import { harbourAt } from '../harbour/port.js';
import { TempleView } from '../voyage/temple-view.js';
import { departureCourses, departureReach, HelmAssist, PassagePilot } from '../navigation/pilotage.js';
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
import { voyageSlot } from '../storage/keys.js';
import { Ledger } from '../storage/ledger.js';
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
import { arriveAtTitleSea, leaveTitleSeas, tourTitleSeas } from './title-seas.js';
import { advanceSeaState } from '../voyage/sea-state.js';
import { openStartScreen } from './start-screen.js';
import { startupText } from './player-text.js';
import { initFreeSail } from '../voyage/free-sail.js';
import { StoryRunner } from '../story/runner.js';

let harbourWind;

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
  // An early launch or a helm key must not hide the unreadable story's new-game choice.
  if (voyageSlot==='story' && !underway && !Ledger.loaded && Ledger.damagedAccount) return;
  if (bootRoot.dataset.boot!=='ready') { requestDeparture(); return; }
  if(manual) Cabin.close();
  if (Activity.survival!=='aboard') return;
  leaveTitleSeas();
  if (underway || VoyageSurvival.castOffSaved()) {
    if (Snd.ctx?.state !== 'running') activateVoyageAudio(true);
    return;
  }
  // The harbour circuit can be on any tack when the player takes over.
  // Keep the hull's momentum and let the tiller come onto the clear outbound reach.
  const leavingCircuit=isDeparturePreview();
  const departureHeading=leavingCircuit ? departureReach(harbourWind,Boat.ship.squareRig) : Boat.heading;
  if (leavingCircuit) {
    // The pilot may take the helm after casting off, e.g. with the first lens aboard.
    PassagePilot.departureCanvas=departureSailArea(0);
    finishDeparturePreview();
  } else {
    Boat.u=manual ? 2.4 : 2;
    if (manual) Boat.area=.8;
  }
  if (voyageSlot==='free' && !resumeVoyage && !voyage && !fromRlyeh) {
    Weather.firstWatch=0;
    Weather.limitDeparture(Weather.cur);
    // The last frame of the title voyage may still carry its storm gust.
    const speed=Math.hypot(...Boat.tw);
    if (Weather.openingLee && speed>Weather.cur.wind) Boat.tw=Boat.tw.map(v=>v*Weather.cur.wind/speed);
  }
  setUnderway(true);
  byId('keeper-call').hidden=true; manualPace.sync();
  steadyDeparture(departureHeading);
  activateVoyageAudio(true);
  toast(startupText(PassagePilot.departureHeading!==null ? 'sailingHeading' : 'underway'));
}

function startVoyage() {
  window.recordLonelySailMode?.(voyageSlot);
  installHelmInput();
  // The berth cargo is in the first frame. The camp, turtle, cabin and wreck models
  // parse when their scene first asks for them, from the file this document retained.
  const modelsReady=prepareVoyageModels(getModelFiles().filter(url=>!isOnDemandModel(url)));
  restoreVoyageEntry();
  Boat.ship=FLEET[0];
  primeVoyagePrograms();
  initializeWaterplanes(FLEET);
  initializeSceneResources(installNorthernLighthouses);
  initializeStaticTargets();
  watchGraphicsRecovery();
  /* ---------- boot ---------- */
  Galley.init(); ShoreSalvage.init(); Archaeology.init(); Naturalist.init(); TempleView.init(); FishingEcology.init();
  PortOffice.init(); HarbourContracts.init(); DriftLantern.init(); StoryRunner.init(); openVoyageLedger();
  byId('quay-deliver').onclick=async function() {
    const cargo=Freight.current();
    if (this.disabled || !cargo || document.querySelector('dialog[open]') || Activity.fishing!=='off' ||
        Activity.naturalist || Activity.temple || Activity.trial==='sailing') return;
    this.disabled=true;
    try {
      if (PassagePilot.target) PassagePilot.stop();
      if (cargo.warp && harbourAt()!==cargo.warp.port) {
        if (cargo.warp.pulling) cargo.warp=null;
        else {
          PassagePilot.departureHeading=null;
          cargo.warp.pulling=true;
          cargo.warp.until=S.simT+100;
        }
        return;
      }
      await Freight.deliver(cargo.id,true);
    } catch (error) { toast(error.message); }
    finally { this.disabled=false; }
  };
  Fish.init(); Birds.init(); UI.init(); FishingHUD.init(); WMap.init();
  const placed=VoyageSurvival.init().then(()=>{
    // A berth preview need not wait for the wood on its bank. Open the existing offshore tour
    // here too. Its normal cast-off restores the boat and the camera before the player takes over.
    if (VoyageSurvival.moored && Islands.active.some(besideWood)) arriveAtTitleSea('seaSunset');
  });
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
  const harbourPassage=beginDeparturePreview(resumeVoyage,companionDeparture);
  Anchorage.sync();
  const origin = sceneOrigin(voyage);
  // Enter on the western shoulder of the swell, crossing the reef on a reach.
  const approachBearing = sleeperBank.yaw - 12 / 660;
  Waves.originX = fromRlyeh ? sleeperBank.x + Math.sin(approachBearing)*660 : origin.x;
  Waves.originZ = fromRlyeh ? sleeperBank.z + Math.cos(approachBearing)*660 : origin.z;
  const rainCape=rainLighthouseTrial && HARBOURS.find(p=>p.id==='cape');
  if (rainCape && !resumeVoyage) {
    const start=chooseRainStart(rainCape,(...args)=>Globe.clearLeg(...args));
    // If no long corridor passes the chart clearance check, retain the
    // existing Cape scene's short starting position and label it as such.
    if (start) {
      Waves.originX=start.x; Waves.originZ=start.z;
    } else byId('rain-guide-title').textContent=t('page','rainTrialShort');
  }
  if (resumeVoyage) {
    Waves.originX=resumeVoyage.x; Waves.originZ=resumeVoyage.z;
    S.dist=resumeVoyage.distance; S.wt=resumeVoyage.airTime;
    S.worldCircuit=resumeVoyage.circuit ?? null;
    manualPace.fast=resumeVoyage.fast===true; manualPace.sync();
  }
  if (companionDeparture) {
    Waves.originX=companionDeparture.x;
    Waves.originZ=companionDeparture.z;
  }
  Islands.update(0);
  Weather.hour = resumeVoyage?.hour ?? voyage?.hour ?? harbourPassage?.hour ?? (fromRlyeh ? 10.4 : 6.52);
  // The prologue is lit for one moment of the night; let the clock run and it drifts out of that look.
  if (rainLighthouseTrial) Weather.paused=true;
  byId('practice-return').hidden=!isVoyagePreview();
  openStartScreen();
  initFreeSail();
  const practiceWeather=!rainLighthouseTrial && QS.has('weather-practice') && isVoyagePreview() ? OVR[Number(QS.get('weather-practice'))] : null;
  Weather.init(practiceWeather || (resumeVoyage ? OVR[resumeVoyage.weather] : fromRlyeh ? rlyehFront : OVR.find(p => p.name === (harbourPassage?.weather || voyage?.weather))));
  if (resumeVoyage?.hourTgt!=null) Weather.jumpHour(resumeVoyage.hourTgt);
  initTelemetrySwitch(byId('telemetry-toggle'), byId('telemetry-corner'));
  byId('weather-mode').value = String(Weather.ovr);
  Waves.aim(Weather.windBearing(0));
  // Begin on a beam reach through the water between the light and the needles.
  harbourWind=Waves.windAng;
  Boat.heading = fromRlyeh ? sleeperBank.yaw + Math.PI + .24 : departureReach(harbourWind);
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
  if (voyage) {
    if (rainCape) Boat.heading=rainApproachHeading(Waves.originX,Waves.originZ,rainCape)+.24;
    else if (voyage.course != null) {
      Boat.heading = -voyage.course*radiansPerDegree;
      // Atlas views have an authored course but sail in the actual wind.
      // If the wind has headed it, take the nearer reach on the same tack.
      if (voyage.id===voyage.region?.id && Math.abs(angWrap(Boat.heading-harbourWind+Math.PI))<noGoAngle(Boat.ship))
        Boat.heading=departureCourses(harbourWind,Boat.heading)[0];
    }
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
    Object.assign(Boat,{y:Tide.level,heading,u,v,area,sheet,autoTrim});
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
  tourTitleSeas();
  byId('launch').addEventListener('click', () => setSail(true));
  resize();
  warm(resumeVoyage ? .1 : fromRlyeh ? 4 : voyage ? 2.4 : .5);
  // Scene links and the Rlyeh encounter open with the voyage already under way and never
  // pass through setSail(), so they get the same steady hand on the tiller. A scene that
  // opens at anchor does not: a hard-over rudder on a stopped boat only looks wrong.
  if (!rainLighthouseTrial && !Anchorage.point && (resumeVoyage ? resumeVoyage.u>0 : fromRlyeh || (voyage && voyage.speed!==0))) steadyDeparture();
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
    byId('rain-lighthouse-guide').hidden=false;
  }
  observeVoyagePauses();
  bootRoot.setAttribute('data-controls-ready','');
  startVoyageRenderer(modelsReady, TempleView, placed);
}

export { setSail, startVoyage };
