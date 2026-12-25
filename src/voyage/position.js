import { t } from '../i18n/language.js';
import { DeepShadow, FogShip, FreeSeaEncounters, UI } from './aboard.js';
import { Activity } from './activity.js';
import { bootRoot } from '../startup/cover-state.js';
import { byId } from '../ui/dom.js';
import { finishDeparturePreview } from '../startup/departure-preview.js';
import { Boat } from '../vessels/boat-state.js';
import { fromRlyeh, isVoyagePreview, voyage } from './catalog.js';
import { validWorldCircuit } from './world-circuit.js';
import { Globe } from '../world/geography.js';
import { Waves } from '../world/waves.js';
import { FLEET } from '../vessels/fleet.js';
import { Shipyard } from '../vessels/shipyard.js';
import { OVR, Weather } from '../world/weather.js';
import { Islands, departsBesideWood } from '../world/coastlines.js';
import { prepareNearTrees } from '../render/passes/near-trees.js';
import { VoyageEncounters } from '../world/voyage-encounters.js';
import { Spray } from '../vessels/sailing.js';
import { Fish } from '../wildlife/flying-fish.js';
import { Schools } from '../wildlife/schools.js';
import { Birds } from '../wildlife/seabirds.js';
import { Whales } from '../wildlife/whales.js';
import { manualPace } from './routes.js';
import { Cam } from './camera.js';

import { PassagePilot } from '../navigation/pilotage.js';
import { resetInput } from '../input/helm.js';

import { VoyageLog } from '../journal/voyage-log.js';
import { replaceHistory } from '../storage/keys.js';

import { VoyageSurvival } from './survival.js';
import { S, scenePresented, setUnderway, underway } from './state.js';
import { Ledger } from '../storage/ledger.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { Freight } from '../harbour/freight.js';
import { PortOffice } from '../harbour/port-office.js';
import { Anchorage } from './anchorage.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { syncVoyageAudio } from '../audio/voyage-audio.js';

// Shift every local-space consumer by the same number of metres. The landing
// and any queued hull sound may outlive the physics substep that created them.
// A logged ship position uses absolute chart coordinates, including across a world-origin shift.
function voyagePosition() {
  return {x:Weather.absX(),z:Weather.absZ(),heading:Boat.heading,area:Boat.area,ship:Boat.ship.id,
    u:Boat.u,v:Boat.v,sheet:Boat.sheet,autoTrim:Boat.autoTrim,hour:Weather.hour,hourTgt:Weather.hourTgt,circuit:S.worldCircuit && {...S.worldCircuit}};
}
function voyageCheckpoint() {
  return {...voyagePosition(),distance:S.dist,airTime:S.wt,weather:Weather.ovr,fast:manualPace.fast,
    waveTime:S.simT,flood:VoyageSurvival.flood,epoch:VoyageSurvival.epoch,
    logbook:VoyageLog.id && {id:VoyageLog.id,started:VoyageLog.started},...FreeSeaEncounters.checkpoint(),fogShip:FogShip.checkpoint(),deepShadow:DeepShadow.checkpoint()};
}
// An interrupted free sail belongs to this one browser history entry. It
// neither claims a cargo/mission nor writes a transaction to the captain's ledger.
function readGraphicsVoyage(saved) {
  const snapshot=saved ?? history.state?.loneSailPosition;
  const b=snapshot && {waveTime:0,flood:0,epoch:0,...snapshot};
  if (!b || ![b.x,b.z,b.heading,b.u,b.v,b.area,b.sheet,b.hour,b.distance,b.airTime,b.waveTime,b.flood].every(Number.isFinite) ||
      b.hour<0 || b.hour>=24 || (b.hourTgt!=null && !(Number.isFinite(b.hourTgt) && b.hourTgt>=0 && b.hourTgt<24)) ||
      b.area<0 || b.area>1 || b.sheet<.14 || b.sheet>1.45 || typeof b.autoTrim!=='boolean' ||
      b.flood<0 || b.flood>1 || !Number.isSafeInteger(b.epoch) || b.epoch<0 ||
      b.distance<0 || b.airTime<0 || b.waveTime<0 || !Number.isInteger(b.weather) || b.weather< -1 || b.weather>=OVR.length ||
      !validWorldCircuit(b.circuit) || !FLEET.some(ship=>ship.id===b.ship)) return null;
  return b;
}
function clearGraphicsVoyage() {
  if (!history.state?.loneSailPosition && !history.state?.loneSailAnchorage) return;
  const state={...history.state};
  delete state.loneSailPosition;
  delete state.loneSailAnchorage;
  replaceHistory(state);
}

function saveGraphicsVoyage() {
  if (Ledger.restarting || Activity.survival!=='aboard') return;
  if (Anchorage.point) return Anchorage.save();
  if (!scenePresented || !underway || fromRlyeh || voyage?.site==='temple' || Activity.temple ||
      Activity.fishing!=='off' || Activity.naturalist || Activity.trial==='sailing' || PortOffice.busy ||
      Freight.current() || FogVoyage.live || MailRelay.live || OffshoreMail.live ||
      FogVoyage.busy || MailRelay.busy || OffshoreMail.busy) return;
  return replaceHistory({...history.state,loneSailPosition:voyageCheckpoint()});
}
// Moored restores the ship in place and leaves the opening page up until the player casts off.
function returnToVoyage(b,moored=false) {
  const ship=isVoyagePreview()?FLEET.find(hull=>hull.id===b.ship):Shipyard.active();
  if (!ship || ship.id!==b.ship) throw Error(t('page','voyageNeedsItsBoat'));
  Anchorage.raise(true);
  if (PassagePilot.target) PassagePilot.stop();
  if (PortOffice.panel.open) PortOffice.panel.close();
  const wasPreviewing=finishDeparturePreview(true);
  // A loaded checkpoint is already at sea. Restore its exact way and sail area
  // even when the renderer is still waiting for the last resource.
  if (!moored) {
    setUnderway(true); byId('keeper-call').hidden=true;
    bootRoot.setAttribute('data-direct-voyage','');
  }
  syncVoyageAudio(); manualPace.sync();
  resetInput(); UI.board(ship);
  Object.assign(Boat,{shoal:null,ground:0,x:Globe.dx(b.x-Waves.originX),z:b.z-Waves.originZ,heading:b.heading,
    u:b.u,v:b.v,area:b.area,autoTrim:b.autoTrim,sheet:b.sheet,yawRate:0,roll:0,pitch:0,rv:0,pv:0});
  FogShip.restore(b.fogShip); DeepShadow.restore(b.deepShadow);
  Spray.clear(); S.pendingHullSound=null;
  if (FreeSeaEncounters.enabled) VoyageEncounters.end();
  Fish.count=0; Fish.list.length=0; Fish.rings.length=0; Fish.passIn=.4;
  Schools.list.length=0; Birds.list.length=0; Birds.flocked.clear();
  Whales.list.length=0; Whales.impactStrength=0; Whales.gyreIn=1.3;
  S.worldCircuit=b.circuit ?? null;
  Weather.hour=b.hour; Weather.hourTgt=null; Weather.lastSolarX=b.x;
  if (wasPreviewing) Weather.init();
  if (b.hourTgt!=null) Weather.jumpHour(b.hourTgt);
  PassagePilot.departureHeading=null; Cam.first=true;
  // The coasts about the new place are made ready now, behind the cover when a saved voyage opens.
  Islands.timer=0; Islands.update(0);
  if (departsBesideWood()) prepareNearTrees();
}

export {
  clearGraphicsVoyage, readGraphicsVoyage, returnToVoyage, saveGraphicsVoyage, voyageCheckpoint,
  voyagePosition
};
