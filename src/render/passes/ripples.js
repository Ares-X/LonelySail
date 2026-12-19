import sceneLabels from '../../core/scene-identifiers.js';
import { graphicsRecoveryMode } from '../../startup/cover-state.js';
import {
  State, beginPass, bindTexture, drawFS, endPass, fullscreen, generateMips, makeTarget, makeTexture, program, repeat, setU, targetFormat, textureView, trilinear
} from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { RIPPLE_TILE } from '../../shaders/sky.js';
import { Waves } from '../../world/waves.js';

// The sea's metre and decimetre ripples, summed each frame over one repeating tile of water instead of wave by wave in
// every pixel of the sea (ripple-bake.frag). 512² keeps five texels to the shortest of them, 32 cm.
const bake = program(WGSL['ripple-bake'], 'ripple bake');
const size = graphicsRecoveryMode ? 256 : 512;
const filter = {...trilinear, ...repeat, maxAnisotropy:4};
const kinds = ['uRippleSlope', 'uRippleCrest'];
const tiles = kinds.map(kind => makeTexture({label:sceneLabels["ripples"] + kind, size:[size, size], format:'rgba16float', mips:true, target:true, filter}));
const top = makeTarget({color:tiles.map(tile => textureView(tile))});
const ripplePipelines = () => [[bake, targetFormat(tiles.map(tile => tile.format)), fullscreen, State.overlay]];

// Call outside a pass, before the sea is drawn.
function bakeRipples(timer) {
  timer?.begin('ripples');
  setU(bake, 'uW', Waves.uW); setU(bake, 'uW2', Waves.uW2); setU(bake, 'uRippleTexel', RIPPLE_TILE / size);
  beginPass(top, {label:'ripple bake'}); drawFS(bake); endPass();
  for (const tile of tiles) generateMips(tile, 'ripple mips');
  timer?.end();
}
function bindRipples(P) {
  kinds.forEach((kind, i) => bindTexture(P, kind, tiles[i]));
  setU(P, 'uRippleBake', 1); setU(P, 'uRippleTile', RIPPLE_TILE);
}

export { bakeRipples, bindRipples, ripplePipelines };
