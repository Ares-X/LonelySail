import { Activity } from './activity.js';
import { Boat } from '../vessels/boat-state.js';
import { angWrap, clamp, lerp, smooth, M4 } from '../core/math.js';
import { crossingPole } from '../world/polar-passages.js';
import { currentAt } from '../world/currents.js';
import { Globe, harbourNear } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { NightMeteors } from '../world/night-meteors.js';
import { SeaRisk, Weather } from '../world/weather.js';
import { Islands, SleeperPassage } from '../world/coastlines.js';
import { CrewMotion } from '../vessels/crew-motion.js';
import { lampPower } from '../vessels/shipyard.js';
import { Spray, updateBoat } from '../vessels/sailing.js';
import { Fish } from '../wildlife/flying-fish.js';
import { DriftIce, ReefSwimmers } from '../wildlife/ice-and-reef.js';
import { Schools, StarTide } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { updateResidentTurtle } from '../wildlife/sea-turtle.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { HullWater } from '../world/hull-water.js';
import { RockSurf } from '../world/rock-surf.js';
import { Storm } from '../world/storm.js';
import { Cam } from './camera.js';
import { HelmWatch } from '../render/helm-watch.js';
import { vessel } from '../render/scene-resources.js';
import { S, underway } from './state.js';
import { advanceSeaState } from './sea-state.js';
import { ElderGaze } from '../render/passes/apparitions.js';
import { Anchorage, DeepShadow, FogShip, SeaWatch, HelmAssist, UI, Snd, TempleView, Fishing, FishingStation, Freight, crossPolarFrame, advanceWorldCircuit, CampShore, SailTrial, VoyageSurvival, HomeBay, keyHalyard, ChartSurvey, isDeparturePreview, DeckWalk, PassagePilot, departureSailArea, modalPaused, Keys, input, keyHelm, VoyageLog, FishingRodMotion, FishingHUD, HarbourContracts, StoryCutscene, StoryPlaces, FishMarket, WhalePassages, Whales } from './aboard.js';

function step(dt, presentDt=dt, helmDt=dt, viewDt=helmDt) {
  if (modalPaused(PassagePilot.target) || (CampShore.active && Anchorage.advanceNight(viewDt))) return;
  simulateVoyage(dt,helmDt,viewDt);
  Sky.updateLighting();
  if (presentDt) presentVoyage(presentDt);
}
function advanceVoyageSea(dt) {
  S.t += dt; S.simT += dt;
  S.wt += dt * Weather.clockFlow * 60 * (Weather.paused ? 0 : 1);
  const harbourCircuit=isDeparturePreview();
  Weather.update(dt);
  const W = Weather.cur;
  if (harbourCircuit) Boat.area=lerp(Boat.area,departureSailArea(W.wind),-Math.expm1(-dt/1.3));
  Sky.sampleSun(W, Weather.hour);
  SleeperPassage.update(dt,W);
  return advanceSeaState(dt, W, Weather.windBearing(W.storm), Weather.absX(), Weather.absZ());
}
const crestWatch={fast:false,closing:0};
// The current takes hold of the hull over a few seconds. A float on the water and a swimmer beside the boat are kept in
// place over the ground, while in a real stream they and the boat drift along together. Until fishing and rescue read
// currentAt themselves, the water stands still for as long as either is out (#97). A trolled lure already runs with it.
const streamHere=[0,0];
function meetCurrent(dt,harbourCircuit) {
  const still=harbourCircuit || (Activity.fishing!=='off' && !Fishing.troll) || Activity.survival!=='aboard';
  if (still) streamHere.fill(0);
  else currentAt(Weather.absX(),Weather.absZ(),streamHere);
  const ease=-Math.expm1(-dt/2);
  for (const i of [0,1]) Boat.stream[i]+=(streamHere[i]-Boat.stream[i])*ease;
}
function advanceVoyageHull(dt,helmDt,W,controls,observer=false,fast=false) {
  const harbourCircuit=!observer && isDeparturePreview();
  if (!observer) meetCurrent(dt,harbourCircuit);
  const n = Math.ceil(dt / 0.02); let slam = 0, landing = null; const px = Boat.x, pz = Boat.z;
  for (let i = 0; i < n; i++) {
    Waves.update(S.simT - dt + (i + 1) * dt / n);
    if (Activity.survival==='wrecked') { VoyageSurvival.sink(dt/n); continue; }
    if (Activity.survival==='overboard') Object.assign(controls,{steer:0,waveTurn:0,sail:0,sheet:0,spill:true});
    slam = Math.max(slam, updateBoat(Boat, dt / n, controls, W, S.gust, helmDt / n, harbourCircuit, observer));
    if (underway) {
      crestWatch.fast=fast || VoyageSurvival.lookout?.fromFast || VoyageSurvival.stormWatch>0;
      VoyageSurvival.observe(SeaRisk.encounter(crestWatch),dt/n);
    }
    if (Boat.entryImpact > (landing?.strength || 0)) landing = { ...Boat.entryPoint, strength: Boat.entryImpact, landing: true };
  }
  if (underway) S.dist += Math.hypot(Boat.x - px, Boat.z - pz);
  S.slam = Math.max(slam, landing?.strength || 0);
  return {slam,landing};
}
function rebaseVoyage(landing) {
  const outside = Math.abs(Boat.x) > 512 || Math.abs(Boat.z) > 512;
  if (!outside) return;
  const dx = Math.round(Boat.x / 256) * 256, dz = Math.round(Boat.z / 256) * 256;
  Boat.x -= dx; Boat.z -= dz;
  Boat.bowHit.x -= dx; Boat.bowHit.z -= dz;
  Boat.entryPoint.x -= dx; Boat.entryPoint.z -= dz;
  if (landing) { landing.x -= dx; landing.z -= dz; }
  if (S.pendingHullSound) { S.pendingHullSound.x -= dx; S.pendingHullSound.z -= dz; }
  Boat.model[12] = Boat.x; Boat.model[14] = Boat.z; Boat.inv = M4.inv(Boat.model);
  Cam.pos[0] -= dx; Cam.pos[2] -= dz; Cam.tgt[0] -= dx; Cam.tgt[2] -= dz;
  Waves.originX += dx; Waves.originZ += dz;
  [Spray, Fish, Schools, Birds, Whales, VoyageSurvival].forEach(o => o.shift(dx, dz));
  Waves.update(S.simT);
}
function updateVoyageWaterEffects(dt,wind,slam,landing) {
  Islands.update(dt);
  DriftIce.update();
  StarTide.sampleBoat();
  if (slam > 0) Spray.strike(Boat.bowHit);
  if (landing) {
    S.lastLandingAt = S.simT;
  }
  RockSurf.update(dt, Cam.pos[0], Cam.pos[2], S.t);
  Spray.update(dt, [wind[0] * 0.5, wind[1] * 0.5]);
  HullWater.update(dt,S.simT,wind);
}
function updateVoyageLantern(W) {
  S.lampPower=lampPower(Boat.ship.id);
  S.lanternOn = VoyageSurvival.swimmer ? 1 : DeckWalk.lantern ?? clamp(Math.max(Sky.night * 1.1, W.dark * 0.6, W.fogA * 0.4, smooth(-0.02, -0.1, Sky.sunDir[1]) * 0.8), 0, 1);
}
// Under the passage pilot, days and weather keep at most this pace whatever the ground covered,
// so an 8x or 24x leg still shows its dusk and its fronts.
const passageClockLimit=3;
function simulateVoyage(dt, helmDt, viewDt, travelDt=dt, watchDt=travelDt) {
  Weather.clockPace=Math.min(1,passageClockLimit*travelDt/dt);
  if (underway) Weather.firstWatch+=travelDt;
  Boat.lashed=FishMarket?.lashedFish() ?? null;
  let wind=advanceVoyageSea(dt); const W=Weather.cur;
  if(underway)Weather.events?.sail(dt);
  input.steer = keyHelm.sample(helmDt);
  input.sail = keyHalyard.sample(helmDt);
  if (Fishing.fightHelm) input.steer = Fishing.chaseHelm(input.sail);
  input.sheet = (Keys.KeyE ? 1 : 0) - (Keys.KeyQ ? 1 : 0);
  input.spill = !!Keys.KeyX;
  // A story cutscene holding the helm sets the player's orders aside; the assist keeps the heading.
  if (StoryCutscene.helm) { input.steer = 0; input.sail = 0; input.sheet = 0; input.spill = false; }
  input.offing=null;
  // Aground, any order to get moving sends the crew to the poles. Only Z also furls the sail.
  const orderedOff=(keyHalyard.side()>0 || !!input.steer) && Math.hypot(Boat.u,Boat.v)<1.3;
  input.pole = (!!Keys.KeyZ || orderedOff) && !!Boat.shoal && Activity.fishing==='off' &&
    Activity.survival==='aboard' && !StoryCutscene.helm && !Anchorage.point;
  if (input.pole) { input.spill=true; if (Keys.KeyZ) input.sail=-1; }
  Freight.haulBack(input,dt,PassagePilot.target || Anchorage.point || HarbourContracts.towing);
  HelmAssist.apply(helmDt);
  input.waveTurn=VoyageSurvival.waveHelm(input.steer);
  PassagePilot.steer(dt);
  // The passage watch always sails with the hands at the sweeps.
  input.crew=underway && (HelmAssist.crew || !!PassagePilot.target) && Activity.survival==='aboard' &&
    (Activity.fishing==='off' || Fishing.fightHelm && Fishing.chasing) && !Freight.hauling;
  if (input.sheet) Boat.autoTrim = false;
  const x0=Weather.absX(),z0=Weather.absZ();
  const {slam,landing}=advanceVoyageHull(dt,helmDt,W,input,false,dt>travelDt || !!PassagePilot.target && PassagePilot.effectiveRate>1);
  const live=underway && Activity.survival==='aboard', dx=Globe.dx(Weather.absX()-x0);
  const pole=live ? crossingPole(x0,z0,Weather.absX(),Weather.absZ()) : null;
  if(pole!==null){
    if(PassagePilot.steadyCourse)PassagePilot.steadyCourse.heading=angWrap(PassagePilot.steadyCourse.heading+Math.PI);
    wind=crossPolarFrame({boat:Boat,waves:Waves,weather:Weather,state:S,camera:Cam,
      fishing:Fishing,fishingStation:FishingStation,spray:Spray,wind,landing},pole);
    Islands.timer=0;
  }
  const settling = !landing && S.simT - S.lastLandingAt <= .30;
  if(live){
    const home=harbourNear(Weather.absX(),Weather.absZ())?.id==='home';
    const {trip,notes}=advanceWorldCircuit(S.worldCircuit,home,dx,pole);
    S.worldCircuit=trip;
    for(const note of notes){
      VoyageLog.begin();
      VoyageLog.circuit(note);
    }
    if(notes.length) VoyageLog.flush(true);
  } else if(!underway && harbourNear(Weather.absX(),Weather.absZ())?.id==='home') {
    S.worldCircuit=advanceWorldCircuit(null,true,0,null).trip;
  }
  if (Activity.survival==='aboard') {
    Freight.update(dt,settling ? 0 : S.slam,!!landing);
    HarbourContracts.update(dt);
    StoryPlaces.update(Weather.absX(),Weather.absZ());
  }
  VoyageSurvival.checkpoint(pole!==null);
  rebaseVoyage(landing);
  const approaching = SailTrial.currentGate;
  SailTrial.update(dt);
  if (approaching && SailTrial.currentGate !== approaching) Snd.trialBell(approaching,Activity.trial==='finished');
  updateVoyageWaterEffects(dt,wind,slam,landing);
  // Catch-up steps can run without presenting audio. Keep one strike until the next mix.
  if (Snd.ready) {
    if (landing && (!S.pendingHullSound?.landing || landing.strength > S.pendingHullSound.strength)) S.pendingHullSound = landing;
    else if (slam > 0 && !settling && !S.pendingHullSound?.landing &&
        slam > (S.pendingHullSound?.strength || 0)) S.pendingHullSound = { ...Boat.bowHit, strength: slam };
  }
  Fishing.update(dt);
  FishingRodMotion.step(dt);
  Fish.update(dt, W); Schools.update(dt, W); Birds.update(dt, W); Whales.update(dt, W);
  updateResidentTurtle(W);
  TempleView.update();
  if (CampShore.active) CampShore.update(dt,viewDt);
  Cam.update(dt,viewDt);
  VoyageEncounters.update(W,watchDt);
  if (live && !VoyageEncounters.active && !CampShore.active && !Activity.temple && !SailTrial.currentGate)
    WhalePassages.migrate(dt,W);
  FogShip.update(W,dt); DeepShadow.update(W,dt);
  SeaWatch.update(watchDt,W,VoyageEncounters.active);
  updateVoyageLantern(W);
}
function presentVoyage(presentDt, wallDt=presentDt) {
  const W=Weather.cur;
  CrewMotion.update(presentDt,vessel.helmParts.find(part=>part.axis==='wheel'));
  HelmWatch.helm=vessel.helmsman?.feet; HelmWatch.update(wallDt);
  VoyageEncounters.cue();
  VoyageLog.update();
  WhalePassages.observe();
  if(underway)Weather.events?.observe();
  Storm.update(presentDt,W,wallDt,isDeparturePreview());
  NightMeteors.update(W);
  ReefSwimmers.update();
  HomeBay.updateSound();
  ElderGaze.update(presentDt,W);
  if (Snd.ready) {
    const shore = Islands.nearestShore(Cam.pos[0], Cam.pos[2]), hit = S.pendingHullSound;
    Snd.update(presentDt, { waveH: Waves.Hs, wind: W.wind, gust: S.gust.k, rain: W.rain, vy: Boat.vy, contact: hit, anchored: Boolean(Anchorage.point), sunHeight: Sky.sunDir[1], rv: Boat.rv, shore: shore.d, island: shore.I, gybe: Boat.gybe });
  }
  S.pendingHullSound = null;
  Boat.gybe = 0;
  ChartSurvey.watch(presentDt);
  UI.update(presentDt, W); FishingHUD.update(presentDt); VoyageSurvival.refresh();
}

export {
  advanceVoyageHull, advanceVoyageSea, presentVoyage, simulateVoyage, step, updateVoyageLantern,
  updateVoyageWaterEffects, rebaseVoyage
};
