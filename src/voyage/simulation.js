import { byId } from '../ui/dom.js';
import { clamp, smooth } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { Sky } from '../world/sky.js';
import { NightMeteors } from '../world/night-meteors.js';
import { SeaRisk, Weather } from '../world/weather.js';
import { Islands, SleeperPassage } from '../world/coastlines.js';
import { Boat, Spray } from '../vessels/sailing.js';
import { Fish } from '../wildlife/flying-fish.js';
import { DriftIce, ReefSwimmers } from '../wildlife/ice-and-reef.js';
import { Schools, StarTide } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { SeaTurtle } from '../wildlife/sea-turtle.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { Snd } from '../audio/soundscape.js';
import { underway } from './routes.js';
import { Storm, Trail } from '../world/trail-and-storm.js';
import { DeckWalk } from './deck-walk.js';
import { Cam } from './camera.js';
import { HomeBay } from './home-bay.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { TempleView } from '../navigation/chart.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { Keys, input, keyHalyard, keyHelm } from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { FishingRodMotion } from '../fishing/tackle-renderer.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { advanceSeaState } from './sea-state.js';
import { VoyageSurvival } from './survival.js';
import { ElderGaze } from '../render/passes/apparitions.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { rebaseVoyage } from './position.js';
import { CampShore } from '../camping/shore.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { HarbourContracts } from '../harbour/contracts.js';

// Authoritative voyage time and motion persist across presentation frames.
const S = { t: 0, simT: 0, wt: 0, clockSlowed: false, windTravel: [0,0], cloudOff: [0, 0], gust: { k: 1, dir: 0, shiftX:0, shiftZ:0 }, lanternOn: 0, slam: 0, pendingHullSound: null, lastLandingAt: -Infinity, dist: 0 };

const voyagePausePanels = ['wreck-report','port-office','help','fleet','home-bay-panel','fish-book','galley','decision','mail-paper','sea-bottles'].map(id=>byId(id));
const voyageChartPanel = byId('chart');

function modalPaused() {
  return (voyageChartPanel.open && !PassagePilot.target) || voyagePausePanels.some(panel=>panel.open);
}
function step(dt, presentDt=dt, helmDt=dt, viewDt=helmDt) {
  if (modalPaused()) return;
  simulateVoyage(dt,helmDt,viewDt);
  Sky.updateLighting();
  if (presentDt) presentVoyage(presentDt);
}
function simulateVoyage(dt, helmDt, viewDt) {
  S.t += dt; S.simT += dt;
  S.wt += dt * Weather.timeFlow * 60 * (Weather.paused ? 0 : 1);
  Weather.update(dt);
  const W = Weather.cur;
  Sky.sampleSun(W, Weather.hour);
  SleeperPassage.update(dt,W);
  const wind = advanceSeaState(dt, W, Weather.windBearing(W.storm), Weather.absX(), Weather.absZ());
  input.steer = keyHelm.sample(helmDt);
  input.sail = keyHalyard.sample(helmDt);
  input.ahead = keyHalyard.side()>0 && !PassagePilot.target && Fishing.phase==='off' && !TempleView.active && !Naturalist.active;
  input.sheet = (Keys.KeyE ? 1 : 0) - (Keys.KeyQ ? 1 : 0);
  input.spill = !!Keys.KeyX;
  PassagePilot.steer(dt);
  if (input.sheet) Boat.autoTrim = false;
  const n = Math.ceil(dt / 0.02); let slam = 0, landing = null; const px = Boat.x, pz = Boat.z;
  for (let i = 0; i < n; i++) {
    Waves.update(S.simT - dt + (i + 1) * dt / n);
    if (VoyageSurvival.phase==='wrecked') { VoyageSurvival.sink(dt/n); continue; }
    if (VoyageSurvival.phase==='overboard') Object.assign(input,{steer:0,sail:0,sheet:0,spill:true,ahead:false});
    slam = Math.max(slam, Boat.update(dt / n, input, W, S.gust, helmDt / n));
    if (underway) VoyageSurvival.observe(SeaRisk.encounter(),dt/n);
    if (Boat.entryImpact > (landing?.strength || 0)) landing = { ...Boat.entryPoint, strength: Boat.entryImpact, landing: true };
  }
  S.dist += Math.hypot(Boat.x - px, Boat.z - pz);
  S.slam = Math.max(slam, landing?.strength || 0);
  const settling = !landing && S.simT - S.lastLandingAt <= .30;
  if (VoyageSurvival.phase==='aboard') {
    MailRelay.update(dt);
    Freight.update(dt,settling ? 0 : S.slam,!!landing);
    FogVoyage.update(dt);
    HarbourContracts.update(dt);
  }
  VoyageSurvival.checkpoint();
  rebaseVoyage(landing);
  const approaching = SailTrial.currentGate;
  SailTrial.update(dt);
  if (approaching && SailTrial.currentGate !== approaching) Snd.trialBell(approaching,SailTrial.phase==='finished');
  Islands.update(dt);
  Trail.update(dt, S.simT);
  DriftIce.update();
  StarTide.sampleBoat();
  Spray.bow(dt, slam);
  if (slam > 0) Spray.overBow(Boat.bowHit);
  if (landing) {
    Spray.reentry(landing);
    S.lastLandingAt = S.simT;
  }
  // Catch-up steps can run without presenting audio. Keep one strike until the next mix.
  if (Snd.ready) {
    if (landing && (!S.pendingHullSound?.landing || landing.strength > S.pendingHullSound.strength)) S.pendingHullSound = landing;
    else if (slam > 0 && !settling && !S.pendingHullSound?.landing &&
        slam > (S.pendingHullSound?.strength || 0)) S.pendingHullSound = { ...Boat.bowHit, strength: slam };
  }
  Spray.update(dt, [wind[0] * 0.5, wind[1] * 0.5]);
  Fishing.update(dt);
  FishingRodMotion.step(dt);
  Fish.update(dt, W); Schools.update(dt, W); Birds.update(dt, W); Whales.update(dt, W);
  SeaTurtle.update(W);
  TempleView.update();
  if (CampShore.active) CampShore.update(dt,viewDt);
  Cam.update(dt,viewDt);
  VoyageEncounters.update(W);
  S.lanternOn = DeckWalk.lantern ?? clamp(Math.max(Sky.night * 1.1, W.dark * 0.6, W.fogA * 0.4, smooth(-0.02, -0.1, Sky.sunDir[1]) * 0.8), 0, 1);
}
function presentVoyage(presentDt, wallDt=presentDt) {
  const W=Weather.cur;
  VoyageEncounters.cue();
  VoyageLog.update();
  Storm.update(presentDt,W,wallDt);
  NightMeteors.update(W);
  ReefSwimmers.update();
  HomeBay.updateSound();
  ElderGaze.update(presentDt,W);
  if (Snd.ready) {
    const shore = Islands.nearestShore(Cam.pos[0], Cam.pos[2]), hit = S.pendingHullSound;
    Snd.update(presentDt, { waveH: Waves.Hs, wind: W.wind, gust: S.gust.k, rain: W.rain, vy: Boat.vy, slam: hit?.strength || 0, entry: hit?.entry, impactSide: hit?.side, contact: hit, rv: Boat.rv, shore: shore.d, island: shore.I, gybe: Boat.gybe });
  }
  S.pendingHullSound = null;
  Boat.gybe = 0;
  ChartSurvey.watch(presentDt);
  UI.update(presentDt, W); FishingHUD.update(presentDt); VoyageSurvival.refresh();
}

export { S, modalPaused, presentVoyage, simulateVoyage, step, voyageChartPanel, voyagePausePanels };
