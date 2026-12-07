import { bootRoot } from '../startup/cover-state.js';
import { byId } from '../ui/dom.js';
import { finishDeparturePreview, isDeparturePreview } from '../startup/departure-preview.js';
import { Boat } from '../vessels/boat-state.js';
import { fromRlyeh, isVoyagePreview, voyage } from './catalog.js';
import { Globe } from '../world/geography.js';
import { M4 } from '../core/math.js';
import { Waves } from '../world/waves.js';
import { FLEET } from '../vessels/junk-and-catamaran.js';
import { Shipyard } from '../vessels/shipyard.js';
import { OVR, Weather } from '../world/weather.js';
import { Islands } from '../world/coastlines.js';
import { Spray } from '../vessels/sailing.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { manualPace, setUnderway, underway } from './routes.js';
import { Trail } from '../world/trail-and-storm.js';
import { Cam } from './camera.js';
import { TempleView } from '../navigation/chart.js';
import { PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { UI } from '../ui/hud.js';
import { Fishing } from '../fishing/angling.js';
import { VoyageSurvival } from './survival.js';
import { S } from './state.js';
import { Ledger } from '../storage/ledger.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { Anchorage } from './anchorage.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { scenePresented } from '../startup/frame-loop.js';
import { syncVoyageAudio } from '../startup/voyage.js';

// Shift every local-space consumer by the same number of metres. The landing
// and any queued hull sound may outlive the physics substep that created them.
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
  [Trail, Spray, Fish, Schools, Birds, Whales, VoyageSurvival].forEach(o => o.shift(dx, dz));
  Waves.update(S.simT);
}

// A logged ship position uses absolute chart coordinates, including across a world-origin shift.
function voyagePosition() {
  return {x:Weather.absX(),z:Weather.absZ(),heading:Boat.heading,area:Boat.area,ship:Boat.ship.id,
    u:Boat.u,v:Boat.v,sheet:Boat.sheet,autoTrim:Boat.autoTrim,hour:Weather.hour,hourTgt:Weather.hourTgt};
}
function voyageCheckpoint() {
  return {...voyagePosition(),distance:S.dist,airTime:S.wt,weather:Weather.ovr,fast:manualPace.fast,
    waveTime:S.simT,flood:VoyageSurvival.flood,epoch:VoyageSurvival.epoch,
    logbook:VoyageLog.id && {id:VoyageLog.id,started:VoyageLog.started}};
}
// An interrupted free sail belongs to this one browser history entry. It
// neither claims a cargo/mission nor writes a transaction to the captain's ledger.
function readGraphicsVoyage(saved) {
  try {
    const snapshot=saved ?? history.state?.loneSailPosition;
    const b=snapshot && {waveTime:0,flood:0,epoch:0,...snapshot};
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
    if (!history.state?.loneSailPosition && !history.state?.loneSailAnchorage) return;
    const state={...history.state};
    delete state.loneSailPosition;
    delete state.loneSailAnchorage;
    history.replaceState(state,'');
  } catch {}
}

function saveGraphicsVoyage() {
  if (Ledger.restarting || VoyageSurvival.phase!=='aboard') return;
  if (Anchorage.point) return Anchorage.save();
  if (!scenePresented || !underway || fromRlyeh || voyage?.site==='temple' || TempleView.active ||
      Fishing.phase!=='off' || Naturalist.active || SailTrial.phase==='sailing' || PortOffice.busy ||
      Freight.current() || FogVoyage.live || MailRelay.live || OffshoreMail.live ||
      FogVoyage.busy || MailRelay.busy || OffshoreMail.busy) return;
  try {
    history.replaceState({...history.state,loneSailPosition:voyageCheckpoint()},'');
    return true;
  } catch { return false; }
}
function returnToVoyage(b) {
  const ship=isVoyagePreview()?FLEET.find(hull=>hull.id===b.ship):Shipyard.active();
  if (!ship || ship.id!==b.ship) throw Error('这趟航程需要原来的船只。');
  Anchorage.raise(true);
  if (PassagePilot.target) PassagePilot.stop();
  if (PortOffice.panel.open) PortOffice.panel.close();
  const wasPreviewing=isDeparturePreview();
  finishDeparturePreview(true);
  // A loaded checkpoint is already at sea. Restore its exact way and sail area
  // even when the renderer is still waiting for the last resource.
  setUnderway(true); byId('keeper-call').hidden=true;
  bootRoot.setAttribute('data-direct-voyage','');
  syncVoyageAudio(); manualPace.sync();
  resetInput(); UI.board(ship);
  Object.assign(Boat,{x:Globe.dx(b.x-Waves.originX),z:b.z-Waves.originZ,heading:b.heading,
    u:b.u,v:b.v,area:b.area,autoTrim:b.autoTrim,sheet:b.sheet,yawRate:0,roll:0,pitch:0,rv:0,pv:0});
  Spray.p.fill(0); Spray.pointSpan=0; Spray.sheetCount=0; Spray.deckBursts.length=0; S.pendingHullSound=null;
  Fish.count=0; Fish.list.length=0; Fish.rings.length=0; Fish.passIn=.4;
  Schools.list.length=0; Birds.list.length=0; Birds.flocked.clear();
  Whales.list.length=0; Whales.impactStrength=0; Whales.gyreIn=1.3;
  Weather.hour=b.hour; Weather.hourTgt=null; Weather.lastSolarX=b.x;
  if (wasPreviewing) Weather.init();
  if (b.hourTgt!=null) Weather.jumpHour(b.hourTgt);
  PassagePilot.departureHeading=null; Cam.first=true; Trail.reset(); Islands.update(0);
}

export {
  clearGraphicsVoyage, readGraphicsVoyage, rebaseVoyage, returnToVoyage, saveGraphicsVoyage,
  voyageCheckpoint, voyagePosition
};
