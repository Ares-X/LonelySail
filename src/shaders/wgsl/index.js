// Written by tools/webgpu/translate.cjs from the WebGL2 baseline 5d56a38.
import portGlowFrag from './port-glow.frag.wgsl';
import portPaintFrag from './port-paint.frag.wgsl';
import ridgeVert from './ridge.vert.wgsl';
import waterspoutVert from './waterspout.vert.wgsl';
import waterspoutFrag from './waterspout.frag.wgsl';
import portRainVert from './port-rain.vert.wgsl';
import portRainFrag from './port-rain.frag.wgsl';
import portMistFrag from './port-mist.frag.wgsl';
import portVert from './port-town.vert.wgsl';
import portFrag from './port-town.frag.wgsl';
import threeVert from './three.vert.wgsl';
import threeFrag from './three.frag.wgsl';
import woodlandVert from './woodland.vert.wgsl';
import nearTreeVert from './near-tree.vert.wgsl';
import woodlandShadowFrag from './woodland-shadow.frag.wgsl';
import pineEdgeVert from './pine-edge.vert.wgsl';
import three4Vert from './three-4.vert.wgsl';
import three4Frag from './three-4.frag.wgsl';
import three5Vert from './three-5.vert.wgsl';
import three5Frag from './three-5.frag.wgsl';
import seaSurfaceFilmVert from './sea-surface-film.vert.wgsl';
import seaSurfaceFilmFrag from './sea-surface-film.frag.wgsl';
import oceanSpectralDetailFrag from './ocean-spectral-detail.frag.wgsl';
import oceanVert from './ocean.vert.wgsl';
import oceanFrag from './ocean.frag.wgsl';
import oceanResolveFrag from './ocean-resolve.frag.wgsl';
import skyFrag from './sky.frag.wgsl';
import skyReflectionFrag from './sky-reflection.frag.wgsl';
import skyUpsampleFrag from './sky-upsample.frag.wgsl';
import sunBeamsFrag from './sun-beams.frag.wgsl';
import waterFftFrag from './water-fft.frag.wgsl';
import hullImprintFrag from './hull-imprint.frag.wgsl';
import hullEvolveFrag from './hull-evolve.frag.wgsl';
import hullSpectrumFrag from './hull-spectrum.frag.wgsl';
import hullSurfaceFrag from './hull-surface.frag.wgsl';
import hullClimbFrag from './hull-climb.frag.wgsl';
import hullRaiseFrag from './hull-raise.frag.wgsl';
import hullFrothFrag from './hull-froth.frag.wgsl';
import sprayEvolveFrag from './spray-evolve.frag.wgsl';
import sprayLandingVert from './spray-landing.vert.wgsl';
import sprayLandingFrag from './spray-landing.frag.wgsl';
import sprayBlobsVert from './spray-blobs.vert.wgsl';
import sprayBlobsFrag from './spray-blobs.frag.wgsl';
import spraySurfaceFrag from './spray-surface.frag.wgsl';
import bubbleRaftFrag from './bubble-raft.frag.wgsl';
import rippleBakeFrag from './ripple-bake.frag.wgsl';
import sunNetVert from './sun-net.vert.wgsl';
import sunNetFrag from './sun-net.frag.wgsl';
import brightFrag from './bright.frag.wgsl';
import downFrag from './down.frag.wgsl';
import upFrag from './up.frag.wgsl';
import compVert from './comp.vert.wgsl';
import compFrag from './comp.frag.wgsl';
import vesselShadowVert from './vessel-shadow.vert.wgsl';
import vesselShadowFrag from './vessel-shadow.frag.wgsl';
import boatFrag from './boat.frag.wgsl';
import islandVert from './island.vert.wgsl';
import islandFrag from './island.frag.wgsl';
import islandDepthFrag from './island-depth.frag.wgsl';
import islandResolveFrag from './island-resolve.frag.wgsl';
import filteredRiggingVert from './filtered-rigging.vert.wgsl';
import filteredRiggingFrag from './filtered-rigging.frag.wgsl';
import ptsVert from './pts.vert.wgsl';
import ptsFrag from './pts.frag.wgsl';
import offshoreAirFrag from './offshore-air.frag.wgsl';
import rainVert from './rain.vert.wgsl';
import rainFrag from './rain.frag.wgsl';
import railOverflowVert from './rail-overflow.vert.wgsl';
import railOverflowFrag from './rail-overflow.frag.wgsl';
import glowVert from './glow.vert.wgsl';
import glowFrag from './glow.frag.wgsl';
import lightningChannelVert from './lightning-channel.vert.wgsl';
import lightningChannelFrag from './lightning-channel.frag.wgsl';
import retinalAdaptationFrag from './retinal-adaptation.frag.wgsl';
import lowSeaMistFrag from './low-sea-mist.frag.wgsl';
import pineMistSunlightFrag from './pine-mist-sunlight.frag.wgsl';
import shoreContactFrag from './shore-contact.frag.wgsl';
import seaMistDepthResolveFrag from './sea-mist-depth-resolve.frag.wgsl';
import lanternFogFrag from './lantern-fog.frag.wgsl';
import campFireCompositeFrag from './camp-fire-composite.frag.wgsl';
import campFlameAndSmokeFrag from './camp-flame-and-smoke.frag.wgsl';
import shoreBreakerVert from './shore-breaker.vert.wgsl';
import shoreBreakerFrag from './shore-breaker.frag.wgsl';
import windblownSeaSprayVert from './windblown-sea-spray.vert.wgsl';
import windblownSeaSprayFrag from './windblown-sea-spray.frag.wgsl';
import sleeperBodyVert from './sleeper-body.vert.wgsl';
import sleeperBodyFrag from './sleeper-body.frag.wgsl';
import sleeperInFogVert from './sleeper-in-fog.vert.wgsl';
import sleeperInFogFrag from './sleeper-in-fog.frag.wgsl';
import driftingSeaIceVert from './drifting-sea-ice.vert.wgsl';
import driftingSeaIceFrag from './drifting-sea-ice.frag.wgsl';
import fishingTackleVert from './fishing-tackle.vert.wgsl';
import fishingTackleFrag from './fishing-tackle.frag.wgsl';
import flyingFishVert from './flying-fish.vert.wgsl';
import flyingFishFrag from './flying-fish.frag.wgsl';
import flyingFishSurfaceRingsVert from './flying-fish-surface-rings.vert.wgsl';
import flyingFishSurfaceRingsFrag from './flying-fish-surface-rings.frag.wgsl';
import marineSnowVert from './marine-snow.vert.wgsl';
import marineSnowFrag from './marine-snow.frag.wgsl';
import humpbackVert from './humpback.vert.wgsl';
import humpbackFrag from './humpback.frag.wgsl';
import commonDolphinFrag from './common-dolphin.frag.wgsl';
import whaleSplashVert from './whale-splash.vert.wgsl';
import whaleSplashFrag from './whale-splash.frag.wgsl';
import whaleExhalationVert from './whale-exhalation.vert.wgsl';
import whaleExhalationFrag from './whale-exhalation.frag.wgsl';
import waterColumnFrag from './water-column.frag.wgsl';
import reefApparitionFrag from './reef-apparition.frag.wgsl';
import lanternJellyfishVert from './lantern-jellyfish.vert.wgsl';
import lanternJellyfishFrag from './lantern-jellyfish.frag.wgsl';
import nightSwimmersVert from './night-swimmers.vert.wgsl';
import nightSwimmersFrag from './night-swimmers.frag.wgsl';
import reefSwimmersVert from './reef-swimmers.vert.wgsl';
import reefSwimmersFrag from './reef-swimmers.frag.wgsl';
import reefSwimmerWakesVert from './reef-swimmer-wakes.vert.wgsl';
import reefSwimmerWakesFrag from './reef-swimmer-wakes.frag.wgsl';
import threeCargoMaVert from './three-cargo-ma.vert.wgsl';
import threeCargoMaFrag from './three-cargo-ma.frag.wgsl';
import threeCargoMancVert from './three-cargo-manc.vert.wgsl';
import threeCargoMancFrag from './three-cargo-manc.frag.wgsl';
import threeCargoManrxVert from './three-cargo-manrx.vert.wgsl';
import threeCargoManrxFrag from './three-cargo-manrx.frag.wgsl';
import threeCargoManrxcVert from './three-cargo-manrxc.vert.wgsl';
import threeCargoManrxcFrag from './three-cargo-manrxc.frag.wgsl';
import threeCargoMnrxVert from './three-cargo-mnrx.vert.wgsl';
import threeCargoMnrxFrag from './three-cargo-mnrx.frag.wgsl';
import threeCargoMtVert from './three-cargo-mt.vert.wgsl';
import threeCargoMtFrag from './three-cargo-mt.frag.wgsl';
import threeCargoContactVert from './three-cargo-contact.vert.wgsl';
import threeCargoContactFrag from './three-cargo-contact.frag.wgsl';
import threeCargoDepthVert from './three-cargo-depth.vert.wgsl';
import threeTurtleVert from './three-turtle.vert.wgsl';
import threeTurtleFrag from './three-turtle.frag.wgsl';

export const WGSL = {
  "ridge": {vert:ridgeVert, frag:waterspoutFrag},
  "waterspout": {vert:waterspoutVert, frag:waterspoutFrag},
  "port-rain": {vert:portRainVert, frag:portRainFrag},
  "port-glow": {vert:seaSurfaceFilmVert, frag:portGlowFrag},
  "port-paint": {vert:compVert, frag:portPaintFrag},
  "port-mist": {vert:seaSurfaceFilmVert, frag:portMistFrag},
  "port-shadow": {vert:portVert, frag:vesselShadowFrag},
  "port-town": {vert:portVert, frag:portFrag},
  "three": {vert:threeVert, frag:threeFrag},
  "woodland": {vert:woodlandVert, frag:boatFrag},
  "woodland-shadow": {vert:woodlandVert, frag:woodlandShadowFrag},
  "near-tree": {vert:nearTreeVert, frag:boatFrag},
  "near-tree-shadow": {vert:nearTreeVert, frag:woodlandShadowFrag},
  "pine-edge": {vert:pineEdgeVert, frag:three4Frag},
  "three-4": {vert:three4Vert, frag:three4Frag},
  "three-5": {vert:three5Vert, frag:three5Frag},
  "sea-surface-film": {vert:seaSurfaceFilmVert, frag:seaSurfaceFilmFrag},
  "ocean-spectral-detail": {vert:seaSurfaceFilmVert, frag:oceanSpectralDetailFrag},
  "ocean": {vert:oceanVert, frag:oceanFrag},
  "ocean-resolve": {vert:oceanVert, frag:oceanResolveFrag},
  "sky": {vert:seaSurfaceFilmVert, frag:skyFrag},
  "sky-reflection": {vert:seaSurfaceFilmVert, frag:skyReflectionFrag},
  "sky-upsample": {vert:seaSurfaceFilmVert, frag:skyUpsampleFrag},
  "sun-beams": {vert:seaSurfaceFilmVert, frag:sunBeamsFrag},
  "water-fft": {vert:seaSurfaceFilmVert, frag:waterFftFrag},
  "hull-imprint": {vert:seaSurfaceFilmVert, frag:hullImprintFrag},
  "hull-evolve": {vert:seaSurfaceFilmVert, frag:hullEvolveFrag},
  "hull-spectrum": {vert:seaSurfaceFilmVert, frag:hullSpectrumFrag},
  "hull-surface": {vert:seaSurfaceFilmVert, frag:hullSurfaceFrag},
  "hull-climb": {vert:seaSurfaceFilmVert, frag:hullClimbFrag},
  "hull-raise": {vert:seaSurfaceFilmVert, frag:hullRaiseFrag},
  "hull-froth": {vert:seaSurfaceFilmVert, frag:hullFrothFrag},
  "spray-evolve": {vert:seaSurfaceFilmVert, frag:sprayEvolveFrag},
  "spray-landing": {vert:sprayLandingVert, frag:sprayLandingFrag},
  "spray-blobs": {vert:sprayBlobsVert, frag:sprayBlobsFrag},
  "spray-surface": {vert:seaSurfaceFilmVert, frag:spraySurfaceFrag},
  "bubble-raft": {vert:seaSurfaceFilmVert, frag:bubbleRaftFrag},
  "ripple-bake": {vert:seaSurfaceFilmVert, frag:rippleBakeFrag},
  "sun-net": {vert:sunNetVert, frag:sunNetFrag},
  "bright": {vert:seaSurfaceFilmVert, frag:brightFrag},
  "down": {vert:seaSurfaceFilmVert, frag:downFrag},
  "up": {vert:seaSurfaceFilmVert, frag:upFrag},
  "comp": {vert:compVert, frag:compFrag},
  "vessel-shadow": {vert:vesselShadowVert, frag:vesselShadowFrag},
  "boat": {vert:vesselShadowVert, frag:boatFrag},
  "island": {vert:islandVert, frag:islandFrag},
  "island-depth": {vert:islandVert, frag:islandDepthFrag},
  "island-resolve": {vert:islandVert, frag:islandResolveFrag},
  "filtered-rigging": {vert:filteredRiggingVert, frag:filteredRiggingFrag},
  "pts": {vert:ptsVert, frag:ptsFrag},
  "offshore-air": {vert:seaSurfaceFilmVert, frag:offshoreAirFrag},
  "rain": {vert:rainVert, frag:rainFrag},
  "rail-overflow": {vert:railOverflowVert, frag:railOverflowFrag},
  "glow": {vert:glowVert, frag:glowFrag},
  "lightning-channel": {vert:lightningChannelVert, frag:lightningChannelFrag},
  "retinal-adaptation": {vert:seaSurfaceFilmVert, frag:retinalAdaptationFrag},
  "low-sea-mist": {vert:seaSurfaceFilmVert, frag:lowSeaMistFrag},
  "pine-mist-sunlight": {vert:seaSurfaceFilmVert, frag:pineMistSunlightFrag},
  "shore-contact": {vert:seaSurfaceFilmVert, frag:shoreContactFrag},
  "sea-mist-depth-resolve": {vert:seaSurfaceFilmVert, frag:seaMistDepthResolveFrag},
  "lantern-fog": {vert:seaSurfaceFilmVert, frag:lanternFogFrag},
  "camp-fire-composite": {vert:seaSurfaceFilmVert, frag:campFireCompositeFrag},
  "camp-flame-and-smoke": {vert:seaSurfaceFilmVert, frag:campFlameAndSmokeFrag},
  "shore-breaker": {vert:shoreBreakerVert, frag:shoreBreakerFrag},
  "windblown-sea-spray": {vert:windblownSeaSprayVert, frag:windblownSeaSprayFrag},
  "sleeper-body": {vert:sleeperBodyVert, frag:sleeperBodyFrag},
  "sleeper-in-fog": {vert:sleeperInFogVert, frag:sleeperInFogFrag},
  "drifting-sea-ice": {vert:driftingSeaIceVert, frag:driftingSeaIceFrag},
  "fishing-tackle": {vert:fishingTackleVert, frag:fishingTackleFrag},
  "flying-fish": {vert:flyingFishVert, frag:flyingFishFrag},
  "flying-fish-surface-rings": {vert:flyingFishSurfaceRingsVert, frag:flyingFishSurfaceRingsFrag},
  "marine-snow": {vert:marineSnowVert, frag:marineSnowFrag},
  "humpback": {vert:humpbackVert, frag:humpbackFrag},
  "common-dolphin": {vert:humpbackVert, frag:commonDolphinFrag},
  "whale-splash": {vert:whaleSplashVert, frag:whaleSplashFrag},
  "whale-exhalation": {vert:whaleExhalationVert, frag:whaleExhalationFrag},
  "water-column": {vert:seaSurfaceFilmVert, frag:waterColumnFrag},
  "reef-apparition": {vert:sleeperInFogVert, frag:reefApparitionFrag},
  "lantern-jellyfish": {vert:lanternJellyfishVert, frag:lanternJellyfishFrag},
  "night-swimmers": {vert:nightSwimmersVert, frag:nightSwimmersFrag},
  "reef-swimmers": {vert:reefSwimmersVert, frag:reefSwimmersFrag},
  "reef-swimmer-wakes": {vert:reefSwimmerWakesVert, frag:reefSwimmerWakesFrag},
  "three-cargo-ma": {vert:threeCargoMaVert, frag:threeCargoMaFrag},
  "three-cargo-manc": {vert:threeCargoMancVert, frag:threeCargoMancFrag},
  "three-cargo-manrx": {vert:threeCargoManrxVert, frag:threeCargoManrxFrag},
  "three-cargo-manrxc": {vert:threeCargoManrxcVert, frag:threeCargoManrxcFrag},
  "three-cargo-mnrx": {vert:threeCargoMnrxVert, frag:threeCargoMnrxFrag},
  "three-cargo-mt": {vert:threeCargoMtVert, frag:threeCargoMtFrag},
  "three-cargo-contact": {vert:threeCargoContactVert, frag:threeCargoContactFrag},
  "three-cargo-depth": {vert:threeCargoDepthVert, frag:vesselShadowFrag},
  "three-turtle": {vert:threeTurtleVert, frag:threeTurtleFrag}
};
