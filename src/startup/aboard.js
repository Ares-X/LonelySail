// Hands the played voyage's owners to the scene, which otherwise sails empty (voyage/aboard.js).
import { comeAboard } from '../voyage/aboard.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { Shipyard } from '../vessels/shipyard.js';
import { drawKeepsakes } from '../vessels/keepsakes.js';
import { drawAdrift, drawDeckCargo } from '../render/passes/deck-cargo.js';
import { drawWhales } from '../render/passes/humpback.js';
import { drawChimneySmoke, windowLamps } from '../render/passes/lived-in-towers.js';
import { drawFarLamp } from '../render/passes/far-lamp.js';
import { drawFrontSpray } from '../render/passes/front-spray.js';
import { installFrontEvents } from '../world/front-events.js';
import { installStormLookout } from '../world/waves.js';
import { Snd } from '../audio/soundscape.js';
import { CampCooking } from '../camping/cooking.js';
import { portLightPool } from '../render/scene/port/light-pool.js';
import { campScene } from '../render/scene/camp.js';
import { CampLife } from '../camping/life.js';
import { CampShore } from '../camping/shore.js';
import { nightSea } from '../camping/night-sea.js';
import { EncounterVessel } from '../community/encounter-vessel.js';
import { Fishing } from '../fishing/angling.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { feedingCell, feedingTurn, fishingGroundAt, permitsShoalFeedingSign, workedWaterNear, schoolProfile } from '../fishing/grounds-and-gear.js';
import { FishingEcology } from '../fishing/school-ecology.js';
import { FishingStation } from '../fishing/station-and-sound.js';
import { FishingRodMotion, FishingVisual } from '../fishing/tackle-renderer.js';
import { HarbourContracts } from '../harbour/contracts.js';
import { FishMarket } from '../harbour/fish-market.js';
import { FogVoyage } from '../harbour/fog-voyage.js';
import { FogWater } from '../harbour/fog-water.js';
import { Freight } from '../harbour/freight.js';
import { MailRelay } from '../harbour/mail-relay.js';
import { OffshoreMail } from '../harbour/offshore-mail.js';
import { OldWrecks } from '../harbour/old-wrecks.js';
import { PortOffice } from '../harbour/port-office.js';
import { Provisions } from '../harbour/provisions.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { Treasury } from '../harbour/treasury.js';
import { Keys, input, keyHalyard, keyHelm } from '../input/helm.js';
import { Archaeology } from '../journal/archaeology.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { HelmAssist, PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { departureSailArea, isDeparturePreview, refreshDepartureWeather } from './departure-preview.js';
import { frame, resetVoyageClock, stopAnimationLoop, voyageRate } from './frame-loop.js';
import { setSail } from './voyage.js';
import { Ledger } from '../storage/ledger.js';
import { UI } from '../ui/hud.js';
import { modalPaused } from '../ui/voyage-pause.js';
import { Anchorage } from '../voyage/anchorage.js';
import { Cabin } from '../voyage/cabin.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { HomeBay } from '../voyage/home-bay.js';
import { DeepShadow } from '../voyage/deep-shadow.js';
import { FogShip } from '../voyage/fog-ship.js';
import { SeaWatch } from '../voyage/sea-watch.js';
import { FreeSeaEncounters } from '../voyage/free-sea-encounters.js';
import { clearGraphicsVoyage, readGraphicsVoyage } from '../voyage/position.js';
import { crossPolarFrame } from '../voyage/polar-crossing.js';
import { advanceWorldCircuit } from '../voyage/world-circuit.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { TempleView } from '../voyage/temple-view.js';
import { StoryPlaces } from '../story/places.js';
import { StoryEvents } from '../story/events.js';
import { StoryCutscene } from '../story/cutscene.js';
import { WhalePassages } from '../wildlife/whale-passages.js';
import { Whales } from '../wildlife/whales.js';

export function boardVoyage() {
  installStormLookout();
  installFrontEvents();
  const recordProgress=window.recordLonelySailProgress;
  if (recordProgress) StoryEvents.listen(type=>recordProgress(type));
  comeAboard({
    Anchorage, Archaeology, Cabin, CampCooking, CampLife, CampShore, ChartSurvey, DeckWalk, DeepShadow, EncounterVessel, FishMarket,
    Fishing, FishingEcology, FishingHUD, FishingRodMotion, FishingStation, FishingVisual, FogShip, FogVoyage, FogWater, FreeSeaEncounters, SeaWatch,
    Freight, HarbourContracts, HelmAssist, HomeBay, Keys, Ledger, MailRelay, Naturalist, OffshoreMail, OldWrecks, PassagePilot,
    PortOffice, Provisions, SailTrial, ShipHistory, ShoreSalvage, Snd, StoryCutscene, StoryEvents, StoryPlaces, TempleView, Treasury, UI, VoyageLog, VoyageSurvival, WhalePassages, Whales,
    advanceWorldCircuit, drawFrontSpray, drawDeckCargo, drawAdrift, drawChimneySmoke, windowLamps, drawFarLamp, drawKeepsakes, drawWhales, campScene, portLightPool, clearGraphicsVoyage, crossPolarFrame, departureSailArea, feedingCell, feedingTurn, fishingGroundAt,
    frame, input, isDeparturePreview, keyHalyard, keyHelm, modalPaused, nightSea, readGraphicsVoyage,
    permitsShoalFeedingSign, workedWaterNear, refreshDepartureWeather, resetVoyageClock, schoolProfile, setSail, stopAnimationLoop,
    strikeGrounding:(id,closing)=>Shipyard.strike(id,closing), voyageRate
  });
}
