// A logged ship position uses absolute chart coordinates, including across a world-origin shift.
function voyagePosition() {
  return {x:Weather.absX(),z:Weather.absZ(),heading:Boat.heading,area:Boat.area,ship:Boat.ship.id,
    u:Boat.u,v:Boat.v,sheet:Boat.sheet,autoTrim:Boat.autoTrim,hour:Weather.hour,hourTgt:Weather.hourTgt};
}
// An interrupted free sail belongs to this one browser history entry. It
// neither claims a cargo/mission nor writes a transaction to the captain's ledger.
function readGraphicsVoyage(saved) {
  try {
    const b=saved ?? history.state?.loneSailVoyagePosition;
    if (!b || ![b.x,b.z,b.heading,b.u,b.v,b.area,b.sheet,b.hour,b.distance,b.airTime,b.waveTime,b.flood].every(Number.isFinite) ||
        b.hour<0 || b.hour>=24 || (b.hourTgt!=null && !(Number.isFinite(b.hourTgt) && b.hourTgt>=0 && b.hourTgt<24)) ||
        b.area<0 || b.area>1 || b.sheet<.14 || b.sheet>1.45 || typeof b.autoTrim!=='boolean' ||
        b.flood<0 || b.flood>1 || !Number.isSafeInteger(b.epoch) || b.epoch<0 ||
        b.distance<0 || b.airTime<0 || b.waveTime<0 || !Number.isInteger(b.weather) || b.weather< -1 || b.weather>=OVR.length ||
        !FLEET.some(ship=>ship.id===b.ship)) return null;
    return b;
  } catch { return null; }
}
function clearGraphicsVoyage() {
  try {
    if (!history.state?.loneSailVoyagePosition && !history.state?.loneSailVoyageAnchorage) return;
    const state={...history.state};
    delete state.loneSailVoyagePosition;
    delete state.loneSailVoyageAnchorage;
    history.replaceState(state,'');
  } catch {}
}
function graphicsSnapshot() {
  return {...voyagePosition(),distance:S.dist,airTime:S.wt,waveTime:S.simT,flood:VoyageSurvival.flood,
    epoch:VoyageSurvival.epoch,weather:Weather.ovr,fast:manualPace.fast};
}
function saveGraphicsVoyage() {
  if (Anchorage.point && VoyageSurvival.phase==='aboard') return Anchorage.save();
  if (!scenePresented || !underway || VoyageSurvival.phase!=='aboard' || fromRlyeh || voyage?.site==='temple' || TempleView.active ||
      Fishing.phase!=='off' || Naturalist.active || SailTrial.phase==='sailing' || PortOffice.busy ||
      Freight.current() || FogVoyage.live || MailRelay.live || OffshoreMail.live ||
      FogVoyage.busy || MailRelay.busy || OffshoreMail.busy) return;
  const b=graphicsSnapshot();
  try {
    history.replaceState({...history.state,loneSailVoyagePosition:b},'');
    return true;
  } catch { return false; }
}
function returnToVoyage(b) {
  const ship=isVoyagePreview()?FLEET.find(hull=>hull.id===b.ship):Shipyard.active();
  if (!ship || ship.id!==b.ship) throw Error('这趟航程需要原来的船只。');
  Anchorage.raise(true);
  if (PassagePilot.target) PassagePilot.stop();
  if (PortOffice.panel.open) PortOffice.panel.close();
  setSail(); resetInput(); UI.board(ship);
  Object.assign(Boat,{x:Globe.dx(b.x-Waves.originX),z:b.z-Waves.originZ,heading:b.heading,
    u:b.u,v:b.v,area:b.area,autoTrim:b.autoTrim,sheet:b.sheet,yawRate:0,roll:0,pitch:0,rv:0,pv:0});
  Spray.p.fill(0); Spray.sheetCount=0; Spray.deckBursts.length=0; S.pendingHullSound=null;
  Fish.count=0; Fish.list.length=0; Fish.rings.length=0; Fish.passIn=.4;
  Schools.list.length=0; Birds.list.length=0; Birds.flocked.clear();
  Whales.list.length=0; Whales.impactStrength=0; Whales.gyreIn=1.3;
  Weather.hour=b.hour; Weather.hourTgt=null; Weather.lastSolarX=b.x;
  if (b.hourTgt!=null) Weather.jumpHour(b.hourTgt);
  PassagePilot.departureHeading=null; Cam.first=true; Trail.reset(); Islands.update(0);
}
