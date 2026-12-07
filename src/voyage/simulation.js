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
function advanceVoyageSea(dt) {
  S.t += dt; S.simT += dt;
  S.wt += dt * Weather.timeFlow * 60 * (Weather.paused ? 0 : 1);
  const harbourCircuit=isDeparturePreview();
  // Each harbour sky lasts a few seconds. Bring the same cloud and wave spectra
  // to their new equilibrium over that interval while the hull keeps sailing in real time.
  const weatherDt=harbourCircuit ? dt*12 : dt;
  Weather.update(dt,weatherDt);
  if (harbourCircuit) advanceDepartureLight(dt);
  const W = Weather.cur;
  if (harbourCircuit) Boat.area=lerp(Boat.area,departureSailArea(W.wind),-Math.expm1(-dt/1.3));
  Sky.sampleSun(W, Weather.hour);
  SleeperPassage.update(dt,W);
  return advanceSeaState(dt, W, Weather.windBearing(W.storm), Weather.absX(), Weather.absZ(), weatherDt);
}
function advanceVoyageHull(dt,helmDt,W,controls,observer=false) {
  const harbourCircuit=!observer && isDeparturePreview();
  const n = Math.ceil(dt / 0.02); let slam = 0, landing = null; const px = Boat.x, pz = Boat.z;
  for (let i = 0; i < n; i++) {
    Waves.update(S.simT - dt + (i + 1) * dt / n);
    if (VoyageSurvival.phase==='wrecked') { VoyageSurvival.sink(dt/n); continue; }
    if (VoyageSurvival.phase==='overboard') Object.assign(controls,{steer:0,sail:0,sheet:0,spill:true,ahead:false});
    slam = Math.max(slam, Boat.update(dt / n, controls, W, S.gust, helmDt / n, harbourCircuit, observer));
    if (underway) VoyageSurvival.observe(SeaRisk.encounter(),dt/n);
    if (Boat.entryImpact > (landing?.strength || 0)) landing = { ...Boat.entryPoint, strength: Boat.entryImpact, landing: true };
  }
  if (underway) S.dist += Math.hypot(Boat.x - px, Boat.z - pz);
  S.slam = Math.max(slam, landing?.strength || 0);
  return {slam,landing};
}
function updateVoyageWaterEffects(dt,wind,slam,landing) {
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
  Spray.update(dt, [wind[0] * 0.5, wind[1] * 0.5]);
}
function updateVoyageLantern(W) {
  S.lanternOn = DeckWalk.lantern ?? clamp(Math.max(Sky.night * 1.1, W.dark * 0.6, W.fogA * 0.4, smooth(-0.02, -0.1, Sky.sunDir[1]) * 0.8), 0, 1);
}
function simulateVoyage(dt, helmDt, viewDt) {
  const wind=advanceVoyageSea(dt), W=Weather.cur;
  input.steer = keyHelm.sample(helmDt);
  input.sail = keyHalyard.sample(helmDt);
  input.ahead = keyHalyard.side()>0 && !PassagePilot.target && Fishing.phase==='off' && !TempleView.active && !Naturalist.active;
  input.sheet = (Keys.KeyE ? 1 : 0) - (Keys.KeyQ ? 1 : 0);
  input.spill = !!Keys.KeyX;
  PassagePilot.steer(dt);
  if (input.sheet) Boat.autoTrim = false;
  const {slam,landing}=advanceVoyageHull(dt,helmDt,W,input);
  const settling = !landing && S.simT - S.lastLandingAt <= .30;
  if (VoyageSurvival.phase==='aboard') {
    MailRelay.update(dt);
    Freight.update(dt,settling ? 0 : S.slam,!!landing);
    FogVoyage.update(dt);
    OffshoreMail.update(dt);
  }
  VoyageSurvival.checkpoint();
  rebaseVoyage(landing);
  const approaching = SailTrial.currentGate;
  SailTrial.update(dt);
  if (approaching && SailTrial.currentGate !== approaching) Snd.trialBell(approaching,SailTrial.phase==='finished');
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
  SeaTurtle.update(W);
  TempleView.update();
  if (CampShore.active) CampShore.update(dt,viewDt);
  Cam.update(dt,viewDt);
  VoyageEncounters.update(W);
  updateVoyageLantern(W);
}
function presentVoyage(presentDt, wallDt=presentDt) {
  const W=Weather.cur;
  VoyageEncounters.cue();
  VoyageLog.update();
  Storm.update(presentDt,W,wallDt,isDeparturePreview());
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
