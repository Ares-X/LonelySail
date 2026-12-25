/* Whoever is aboard the scene. Rendering, boat physics and wildlife read gameplay through
   these bindings. The website observer sails with the empty stand-ins; a played voyage
   hands the real owners to comeAboard() before it starts (startup/aboard.js). A stand-in
   carries only what the observer reads. */
const nothing=()=>{};
export let
  Anchorage={point:null,draw:nothing,seaTransmission:()=>1},
  Cabin={active:false,shift:null,lit:true,close:nothing},
  CampLife={sample:()=>null,roof:null,site:null},
  CampShore={active:false},
  DeckWalk={previousView:null,station:'helm',spyglass:false,lantern:null,close:nothing,showControls:nothing},
  DeepShadow={active:null,update:nothing},
  EncounterVessel={draw:nothing},
  Fishing={phase:'off',shoals:[]},
  FishingVisual={waterAnimal:()=>null,risingString:()=>[],draw:nothing,deckMarks:nothing},
  FogShip={active:null,draw:nothing,update:nothing},
  FogVoyage={live:null,companion:null,holding:false},
  FogWater={draw:nothing},
  FreeSeaEncounters={enabled:false},
  SeaWatch={update:nothing},
  Freight={cargoKg:0,list:0,lampSignal:()=>0,owner:null},
  HomeBay={held:false,addWorks(){}},
  Ledger={state:null},
  MailRelay={live:null,draw:nothing},
  Naturalist={active:false,zoom:1},
  OffshoreMail={live:null},
  OldWrecks={draw:nothing},
  PassagePilot={target:null},
  SailTrial={phase:'idle',currentGate:null},
  ShoreSalvage={draw:nothing},
  Snd={ready:false,ctx:null},
  StoryCutscene={helm:false},
  TempleView={active:false},
  UI={hidden:false,toast:nothing,cameraViewToast:nothing},
  VoyageSurvival={phase:'aboard',flood:0,swimmer:null,torn:null,heave:null,adrift:[],shift:nothing},
  WhalePassages={migrate:nothing,observe:nothing},
  Whales={list:[],wash:[0,0,0,0],impact:[0,0,0,0],nearGlow:0,shadow:()=>({place:[0,0,0,-100],pose:[1,0,1,0]}),
    update:nothing,shift:nothing,drawBreaths:nothing,drawBursts:nothing},
  drawFrontSpray=nothing,
  drawDeckCargo=nothing,
  drawAdrift=nothing,
  drawWhales=nothing,
  drawChimneySmoke=nothing,
  windowLamps=()=>[],
  drawFarLamp=nothing,
  drawKeepsakes=nothing,
  isDeparturePreview=()=>false,
  keyHalyard={rate:.3},
  nightSea=()=>null,
  permitsShoalFeedingSign=()=>false,
  refreshDepartureWeather=nothing,
  workedWaterNear=()=>null;
// Only a played voyage reaches these.
export let
  Archaeology, CampCooking, ChartSurvey, FishMarket, FishingEcology, FishingHUD, FishingRodMotion, FishingStation,
  HarbourContracts, HelmAssist, Keys, PortOffice, Provisions, ShipHistory, StoryEvents, StoryPlaces, Treasury, VoyageLog, campScene, portLightPool, clearGraphicsVoyage,
  advanceWorldCircuit, crossPolarFrame, departureSailArea, feedingCell, feedingTurn, fishingGroundAt, frame, input, keyHelm, modalPaused,
  readGraphicsVoyage, resetVoyageClock, schoolProfile, setSail, stopAnimationLoop, strikeGrounding, voyageRate;

export function comeAboard(crew) {
  ({
    Anchorage, Archaeology, Cabin, CampCooking, CampLife, CampShore, ChartSurvey, DeckWalk, DeepShadow, EncounterVessel, FishMarket,
    Fishing, FishingEcology, FishingHUD, FishingRodMotion, FishingStation, FishingVisual, FogShip, FogVoyage, FogWater, FreeSeaEncounters, SeaWatch,
    Freight, HarbourContracts, HelmAssist, HomeBay, Keys, Ledger, MailRelay, Naturalist, OffshoreMail, OldWrecks, PassagePilot,
    PortOffice, Provisions, SailTrial, ShipHistory, ShoreSalvage, Snd, StoryCutscene, StoryEvents, StoryPlaces, TempleView, Treasury, UI, VoyageLog, VoyageSurvival, WhalePassages, Whales,
    advanceWorldCircuit, drawFrontSpray, drawDeckCargo, drawAdrift, drawChimneySmoke, windowLamps, drawFarLamp, drawKeepsakes, drawWhales, campScene, portLightPool, clearGraphicsVoyage, crossPolarFrame, departureSailArea, feedingCell, feedingTurn, fishingGroundAt,
    frame, input, isDeparturePreview, keyHalyard, keyHelm, modalPaused, nightSea, readGraphicsVoyage,
    permitsShoalFeedingSign, refreshDepartureWeather, resetVoyageClock, schoolProfile, setSail, stopAnimationLoop, strikeGrounding, voyageRate, workedWaterNear
  }=crew);
}
