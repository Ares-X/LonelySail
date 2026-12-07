/* ---------- uniforms ---------- */
const cloudStreetAxes=[[0,1],[1,1],[1,0],[1,-1]];
const S = { t: 0, simT: 0, wt: 0, clockSlowed: false, windTravel: [0,0], cloudOff: [0, 0], gust: { k: 1, dir: 0, shiftX:0, shiftZ:0 }, lanternOn: 0, slam: 0, pendingHullSound: null, lastLandingAt: -Infinity, dist: 0 };
function common(P, eye=Cam.pos) {
  const W = Weather.cur;
  setU(P,'uSeaRegion',nearSeaWeights);
  setU(P,'uFarSeaRegion',distantSeaWeights);
  if(P.u.uMirrorSkyCenter){
    const sea=SeaRegions.places[0];
    setU(P,'uMirrorSkyCenter',[Globe.dx(sea.x-Waves.originX-Cam.pos[0]),sea.z-Waves.originZ-Cam.pos[2]]);
  }
  setU(P, 'uSquall', [Sky.squall,Sky.cloudIllumination]);
  if(P.u.uCloudWeather){
    const sector=(Waves.windAng/Math.PI*4%4+4)%4, i=Math.floor(sector);
    const a=cloudStreetAxes[i], b=cloudStreetAxes[(i+1)%4];
    const shear=smooth(7.5,17,W.wind)*(1-.71*smooth(.38,.94,W.rain));
    setU(P,'uCloudWeather',[shear,smooth(.10,.83,W.lightning),smooth(0,1,sector-i),W.rain]);
    setU(P,'uCloudAxes',[a[0],a[1],b[0],b[1]]);
  }
  setU(P, 'uStratus', Sky.stratus); setU(P,'uPineDawn',Sky.pineDawn);
  if(P.u.uShower) gl.uniform4fv(P.u.uShower,Weather.showers);
  if(P.u.uShowerLight){
    gl.uniform1i(P.u.uShowerLight,12); gl.uniform1i(P.u.uShowerDepth,13);
    gl.uniform1fv(P.u.uShowerBlend,showerCapture.blend);
    setU(P,'uShowerReady',+showerCapture.ready);
    const offset=Math.hypot(eye[0]-Boat.x,eye[2]-Boat.z);
    setU(P,'uNearestShower',Math.max(0,(Weather.nearestShower??32000)-offset));
  }
  setU(P, 'uAurora', Sky.aurora);
  setU(P, 'uCloudBase', Sky.cloudBase); setU(P, 'uCloudWind', [Math.sin(Waves.windAng)*W.wind/16,Math.cos(Waves.windAng)*W.wind/16]);
  setU(P, 'uTime', S.t); setU(P, 'uSunDir', Sky.sunDir); setU(P, 'uMoonDir', Sky.moonDir); setU(P, 'uSunCol', Sky.sunCol); setU(P, 'uSunDisk', Sky.sunDisk);
  setU(P, 'uMoonCol', Sky.moonCol); setU(P, 'uMoonDisk', Sky.moonDisk); setU(P, 'uZenith', Sky.zen); setU(P, 'uHorizon', Sky.hor); setU(P, 'uHorAnti', Sky.horAnti); setU(P, 'uGlowCol', Sky.glow);
  setU(P, 'uFogCol', Sky.fogCol); setU(P, 'uAmbTop', Sky.ambTop); setU(P, 'uAmbBot', Sky.ambBot);
  setU(P, 'uCirrus', W.cirrus); setU(P, 'uStars', Sky.stars); setU(P,'uStarFrame',Sky.starFrame); setU(P, 'uFogDen', W.fog); setU(P, 'uSkyFog', W.skyFog);
  setU(P, 'uRainbow', W.rainbow * smooth(-0.02, 0.1, Sky.sunDir[1]) * smooth(0.75, 0.4, Sky.sunDir[1])); setU(P, 'uFlash', Storm.flash); setU(P, 'uPixAngle', 2 * Math.tan(Cam.fov / 2) / RT.h);
  setU(P, 'uNight', Sky.night); setU(P, 'uCloudOff', S.cloudOff); setU(P, 'uBolt', Storm.bolt); setU(P, 'uCamPos', Cam.pos);
  const ax = Cam.pos[0] + Waves.originX, az = Cam.pos[2] + Waves.originZ;
  if(P.u.uMythBank || P.u.uMythBearing){
    const reef=Sky.mythReef,site=reef>.5?devilReef:tabletSite;
    setU(P,'uMythBank',[Sky.mythBank,reef,Globe.dx(ax-site.x),az-site.z]);
    setU(P,'uMythBearing',reef>.5?[.32335,-.94628]:[-.55273,-.83336]);
  }
  const drift = Field.drift(S.wt);
  setU(P, 'uCoastalBank', [Globe.dx(sleeperBank.x-ax),sleeperBank.z-az,Sky.bankCloud,Sky.fogReach]);
  setU(P, 'uCamMap', [ax-drift[0]-WMap.cx, az-drift[1]-WMap.cz]); setU(P, 'uMapSize', WMap.size);
  setU(P, 'uWeatherMix', Weather.skyMix); setU(P, 'uWeatherEye', [eye[0]-Boat.x, eye[1], eye[2]-Boat.z]);
  const PER = 32 * 1024; setU(P, 'uCloudOrigin', [((ax % PER) + PER) % PER, ((az % PER) + PER) % PER]);
  if (P.u.uWMap) gl.uniform1i(P.u.uWMap, 3);
  if (P.u.uSkyReflection) gl.uniform1i(P.u.uSkyReflection, 4);
  if (P.u.uCloudNoise) gl.uniform1i(P.u.uCloudNoise, 7);
}

/* ---------- simulation step ---------- */
const BIO = [0.15, 0.75, 1.0];
function modalPaused() {
  return byId('wreck-report').open || PortOffice.panel.open || byId('help').open || byId('fleet').open ||
    byId('fish-book').open || byId('galley').open || byId('decision').open || byId('mail-paper').open ||
    (byId('chart').open && !PassagePilot.target);
}
function step(dt, presentDt=dt, helmDt=dt, viewDt=helmDt) {
  if (modalPaused()) return;
  simulateVoyage(dt,helmDt,viewDt);
  if (presentDt) presentVoyage(presentDt);
}
function simulateVoyage(dt, helmDt, viewDt) {
  S.t += dt; S.simT += dt;
  S.wt += dt * Weather.timeFlow * 60 * (Weather.paused ? 0 : 1);
  Weather.update(dt);
  const W = Weather.cur;
  Sky.update(W, Weather.hour);
  SleeperPassage.update(dt,W);
  const windBearing = Weather.windBearing(W.storm);
  Waves.windAng += angWrap(windBearing - Waves.windAng) * -Math.expm1(-dt / 5);

  // Advect gust bands past the hull. The wavelengths divide the wind travel
  // wrap exactly, so the boat and spray feel a continuous wind across rebases.
  S.gust.shiftX=4*S.windTravel[0]%512;
  S.gust.shiftZ=4*S.windTravel[1]%512;
  const patch=windPatch(Weather.absX()%512-S.gust.shiftX,Weather.absZ()%512-S.gust.shiftZ,W.storm);
  const gustStrength = .11 + .12 * smooth(4, 16, W.wind) + .115 * W.storm;
  S.gust.k = 1 + gustStrength * (patch.base + W.storm * patch.shear);
  S.gust.dir = (.04 + .075 * W.storm) * patch.turn;
  const localBearing = Waves.windAng + S.gust.dir, localWind = W.wind * S.gust.k;
  const wv = [Math.sin(localBearing) * localWind, Math.cos(localBearing) * localWind];
  // Ripples feel each gust; larger waves respond to the wind over a wider fetch.
  Waves.setSea(lerp(W.wind, localWind, .32), W.swell, W.chop, W.ripple * S.gust.k + W.rain * .7, dt);
  // The long fog period is a multiple of the 4096 m near-field texture period.
  S.windTravel[0] = (S.windTravel[0] + wv[0]*.14*dt) % 147456;
  S.windTravel[1] = (S.windTravel[1] + wv[1]*.14*dt) % 147456;
  S.cloudOff[0] += (wv[0] * 0.0006 + 0.0008) * dt; S.cloudOff[1] += (wv[1] * 0.0006 + 0.0005) * dt;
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
    OffshoreMail.update(dt);
  }
  VoyageSurvival.checkpoint();
  if (Math.abs(Boat.x) > 512 || Math.abs(Boat.z) > 512) {
    const dx = Math.round(Boat.x / 256) * 256, dz = Math.round(Boat.z / 256) * 256;
    Boat.x -= dx; Boat.z -= dz;
    Boat.bowHit.x -= dx; Boat.bowHit.z -= dz;
    Boat.entryPoint.x -= dx; Boat.entryPoint.z -= dz;
    if (landing) { landing.x -= dx; landing.z -= dz; }
    if (S.pendingHullSound) { S.pendingHullSound.x -= dx; S.pendingHullSound.z -= dz; }
    Boat.model[12] = Boat.x; Boat.model[14] = Boat.z; Boat.inv = M4.inv(Boat.model);
    Cam.pos[0] -= dx; Cam.pos[2] -= dz; Cam.tgt[0] -= dx; Cam.tgt[2] -= dz;
    Waves.originX += dx; Waves.originZ += dz;
    VoyageSurvival.shift(dx,dz);
    [Trail, Spray, Fish, Schools, Birds, Whales].forEach(o => o.shift(dx, dz));
    Waves.update(S.simT);
  }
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
  Spray.update(dt, [wv[0] * 0.5, wv[1] * 0.5]);
  Fishing.update(dt);
  FishingRodMotion.step(dt);
  Fish.update(dt, W); Schools.update(dt, W); Birds.update(dt, W); Whales.update(dt, W);
  TempleView.update();
  Cam.update(dt,viewDt);
  S.lanternOn = DeckWalk.lantern ?? clamp(Math.max(Sky.night * 1.1, W.dark * 0.6, W.fogA * 0.4, smooth(-0.02, -0.1, Sky.sunDir[1]) * 0.8), 0, 1);
}
function presentVoyage(presentDt) {
  const W=Weather.cur;
  Storm.update(presentDt,W);
  ReefSwimmers.update();
  ElderGaze.update(presentDt,W);
  if (Snd.ready) {
    const shore = Islands.nearestShore(Cam.pos[0], Cam.pos[2]), hit = S.pendingHullSound;
    Snd.update(presentDt, { waveH: Waves.Hs, wind: W.wind, gust: S.gust.k, rain: W.rain, vy: Boat.vy, slam: hit?.strength || 0, entry: hit?.entry, impactSide: hit?.side, contact: hit, rv: Boat.rv, shore: shore.d, island: shore.I, gybe: Boat.gybe });
  }
  S.pendingHullSound = null;
  Boat.gybe = 0;
  UI.update(presentDt, W); FishingHUD.update(presentDt); VoyageSurvival.refresh();
}
