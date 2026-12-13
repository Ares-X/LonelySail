// Hands the played voyage's owners to the scene, which otherwise sails empty (voyage/aboard.js).
import { comeAboard } from '../voyage/aboard.js';
import { Snd } from '../audio/soundscape.js';
import { CampCooking } from '../camping/cooking.js';
import { CampLife } from '../camping/life.js';
import { CampShore } from '../camping/shore.js';
import { harbourInteriorPreview, watchroomMode } from '../camping/watchroom.js';
import { collectWatchroom } from '../render/harbour-interior-native.js';
import { EncounterVessel } from '../community/encounter-vessel.js';
import { Fishing } from '../fishing/angling.js';
import { FishingHUD } from '../fishing/catch-journal.js';
import { feedingCell, feedingTurn, fishingGroundAt, schoolProfile } from '../fishing/grounds-and-gear.js';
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
import { PortOffice } from '../harbour/port-office.js';
import { ShoreSalvage } from '../harbour/shore-salvage.js';
import { Treasury } from '../harbour/treasury.js';
import { Keys, input, keyHalyard, keyHelm } from '../input/helm.js';
import { Archaeology } from '../journal/archaeology.js';
import { Naturalist } from '../journal/naturalist.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { ChartSurvey } from '../navigation/chart-survey.js';
import { HelmAssist, PassagePilot, SailTrial } from '../navigation/pilotage.js';
import { advanceDepartureLight, departureSailArea, isDeparturePreview, refreshDepartureWeather } from './departure-preview.js';
import { frame, resetVoyageClock, stopAnimationLoop, voyageRate } from './frame-loop.js';
import { setSail } from './voyage.js';
import { Ledger } from '../storage/ledger.js';
import { UI } from '../ui/hud.js';
import { modalPaused } from '../ui/voyage-pause.js';
import { Anchorage } from '../voyage/anchorage.js';
import { Cabin } from '../voyage/cabin.js';
import { DeckWalk } from '../voyage/deck-walk.js';
import { HomeBay } from '../voyage/home-bay.js';
import { clearGraphicsVoyage, readGraphicsVoyage } from '../voyage/position.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { TempleView } from '../voyage/temple-view.js';
import { StoryPlaces } from '../story/places.js';
import { StoryEvents } from '../story/events.js';
import { StoryCutscene } from '../story/cutscene.js';

export function boardVoyage() {
  // Only the played diagnostic voyage gives the harbour this preview. The
  // observer sees the ordinary CampShore stand-in through the same bridge.
  if (globalThis.__LONELYSAIL_HARBOUR_INTERIOR_QA__ && watchroomMode) {
    CampShore.harbourInterior={mode:watchroomMode,collect:collectWatchroom,snapshot:harbourInteriorPreview};
  }
  comeAboard({
    Anchorage, Archaeology, Cabin, CampCooking, CampLife, CampShore, ChartSurvey, DeckWalk, EncounterVessel, FishMarket,
    Fishing, FishingEcology, FishingHUD, FishingRodMotion, FishingStation, FishingVisual, FogVoyage, FogWater,
    Freight, HarbourContracts, HelmAssist, HomeBay, Keys, Ledger, MailRelay, Naturalist, OffshoreMail, PassagePilot,
    PortOffice, SailTrial, ShoreSalvage, Snd, StoryCutscene, StoryEvents, StoryPlaces, TempleView, Treasury, UI, VoyageLog, VoyageSurvival,
    advanceDepartureLight, clearGraphicsVoyage, departureSailArea, feedingCell, feedingTurn, fishingGroundAt,
    frame, input, isDeparturePreview, keyHalyard, keyHelm, modalPaused, readGraphicsVoyage,
    refreshDepartureWeather, resetVoyageClock, schoolProfile, setSail, stopAnimationLoop, voyageRate
  });
}
