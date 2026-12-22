import sceneLabels from '../../core/scene-identifiers.js';
import { graphicsRecoveryMode } from '../../startup/cover-state.js';
import {
  State, beginPass, bindTexture, drawFS, endPass, fullscreen, generateMips, makeTarget, makeTexture, program, repeat, setU, targetFormat, textureView, trilinear
} from '../gpu.js';
import { WGSL } from '../../shaders/wgsl/index.js';
import { RIPPLE_TILE } from '../../shaders/sky.js';
import { Waves } from '../../world/waves.js';
import { castSunNet, sunNetPipelines } from './sun-net.js';

// The sea's metre and decimetre ripples, summed each frame over one repeating tile of water instead of wave by wave in
// every pixel of the sea (ripple-bake.frag). 512² keeps five texels to the shortest of them, 32 cm.
const bake = program(WGSL['ripple-bake'], 'ripple bake');
const size = graphicsRecoveryMode ? 256 : 512;
// Layers: the ripples' slope, their crests, and the net of light such ripples cast on a shallow bed (sun-net.js).
const tile = makeTexture({label:sceneLabels["ripples"], size:[size, size, 3], view:'2d-array', format:'rgba16float', mips:true, target:true,
  filter:{...trilinear, ...repeat, maxAnisotropy:4}});
const [slope, crest, net] = [0, 1, 2].map(layer => textureView(tile, {layer}));
const top = makeTarget({color:[slope, crest]}), bed = makeTarget({color:[net]});
const ripplePipelines = () => [[bake, targetFormat([tile.format, tile.format]), fullscreen, State.overlay], ...sunNetPipelines(tile.format)];

// Call outside a pass, before the sea is drawn.
function bakeRipples(timer) {
  timer?.begin('ripples');
  setU(bake, 'uW', Waves.uW); setU(bake, 'uW2', Waves.uW2); setU(bake, 'uRippleTexel', RIPPLE_TILE / size);
  beginPass(top, {label:'ripple bake'}); drawFS(bake); endPass();
  castSunNet(bed);
  generateMips(tile, 'ripple mips');
  timer?.end();
}
function bindRipples(P) { bindTexture(P, 'uRipples', tile); setU(P, 'uRippleTile', RIPPLE_TILE); }

export { bakeRipples, bindRipples, ripplePipelines };
