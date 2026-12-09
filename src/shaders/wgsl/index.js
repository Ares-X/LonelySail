// Written by tools/webgpu/translate.cjs from the WebGL2 baseline 5d56a38.
import threeVert from './three.vert.wgsl';
import threeFrag from './three.frag.wgsl';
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

export const WGSL = {
  "three": {vert:threeVert, frag:threeFrag},
  "three-4": {vert:three4Vert, frag:three4Frag},
  "three-5": {vert:three5Vert, frag:three5Frag},
  "sea-surface-film": {vert:seaSurfaceFilmVert, frag:seaSurfaceFilmFrag},
  "ocean-spectral-detail": {vert:seaSurfaceFilmVert, frag:oceanSpectralDetailFrag},
  "ocean": {vert:oceanVert, frag:oceanFrag},
  "ocean-resolve": {vert:oceanVert, frag:oceanResolveFrag},
  "sky": {vert:seaSurfaceFilmVert, frag:skyFrag},
  "sky-reflection": {vert:seaSurfaceFilmVert, frag:skyReflectionFrag},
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
  "pts": {vert:ptsVert, frag:ptsFrag}
};
