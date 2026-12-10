import { DEPTH_FORMAT, DOCK_COLOR_FORMAT, DOCK_DEPTH_FORMAT, device } from '../context.js';
import { runtimeHalted } from '../../startup/runtime-status.js';
import { byId } from '../../ui/dom.js';
import { M4, add3, norm3, scale3 } from '../../core/math.js';
import {
  State, beginCommands, beginPass, bindTexture, copyTextureToBuffer, endPass, linear, makeTarget, makeTexture, setU, submitCommands
} from '../gpu.js';
import { FLEET } from '../../vessels/junk-and-catamaran.js';
import { Shipyard } from '../../vessels/shipyard.js';
import { PR } from '../programs.js';
import { vesselMeshes } from '../scene-resources.js';
import { coastMaterials, reflectionTex, shadowSize } from '../static-targets.js';
import { inactiveStrike } from '../voyage-uniforms.js';
import { drawVessel } from './vessels.js';
import { noRelief } from './surface-objects.js';

// A dry-dock view uses the sailing mesh and rig, with its own pose, lens and light.
function drawDockedShip(ship, color, shadowLayers, shadowTex, width, height) {
  const parts = vesselMeshes(ship);
  const state = {ship, model: M4.ident(), boom: -.25, jib: -.12, yard: -1.04,
    area: 1, spill: 0, billow: ship.squareRig ? .42 : -.42, jibBillow: -.42, luff: 0, jibLuff: 0, rudder: -.16, aws: 5, apparent: [-3, 4]};
  const span = Math.max(11.45, ship.length * 1.18);
  const target = [0, Math.max(3.50, ship.length * .37), ship.length * .026];
  const sun = norm3([-.60, 1, -.78]);
  const eye = add3(target, [-17, 10, -9.6]);
  const lightProj = M4.ident();
  lightProj[0] = lightProj[5] = 1 / span; lightProj[10] = -.04; lightProj[14] = -1;
  const lightVP = M4.mul(lightProj, M4.lookAt(add3(target, scale3(sun, 22)), target, [0, 1, 0]));
  beginPass(shadowLayers[0], {depth: 1, label: 'dock shadow'});
  const caster = PR.shadow;
  setU(caster, 'uVP', lightVP); setU(caster, 'uCamXZ', [0, 0]); setU(caster, 'uT', 1.7);
  drawVessel(caster, parts, state, false, State.caster);
  endPass();
  // The card has its own light; the voyage's harbour shadow does not reach into it, so its layer stays empty.
  beginPass(shadowLayers[1], {depth: 1, label: 'dock shadow clear'}); endPass();

  beginPass(color, {clear: [0, 0, 0, 0], depth: 1, label: 'dock card'});
  const proj = M4.ident();
  // Leave room for yards and mastheads before fitting the finished silhouette into its card.
  const viewHeight=span*1.32;
  proj[0] = 2 * height / (width * viewHeight); proj[5] = -2 / viewHeight; proj[10] = -.04; proj[14] = -1; // top scanline first when read back
  const P = PR.boat;
  bindTexture(P, 'uCoastSurface', coastMaterials.texture); setU(P, 'uSurfaceReady', +coastMaterials.ready);
  bindTexture(P, 'uIslandReliefMap', noRelief); bindTexture(P, 'uLastReliefMap', noRelief);
  setU(P, 'uVP', M4.mul(proj, M4.lookAt(eye, target, [0, 1, 0])));
  setU(P, 'uCamPos', eye); setU(P, 'uCamXZ', [eye[0], eye[2]]);
  setU(P, 'uSunDir', sun); setU(P, 'uSunCol', [1.03, .94, .83]);
  setU(P, 'uMoonDir', norm3([-.62, .45, .83])); setU(P, 'uMoonCol', [.24, .29, .34]);
  setU(P, 'uAmbTop', [.57, .60, .62]); setU(P, 'uAmbBot', [.24, .26, .28]);
  setU(P, 'uLightVP', lightVP); setU(P, 'uLanternPos', parts.lantern);
  setU(P, 'uHorizonBias', [0,0,0]); setU(P,'uSecondLamp',[0,0,0,0]);
  setU(P,'uStrike',inactiveStrike);
  setU(P, 'uCloudBase', 950); setU(P, 'uT', 1.7);
  for (const u of ['uReflectionPass', 'uFogDen', 'uFlash', 'uLanternOn', 'uWet', 'uBend', 'uFluke']) setU(P, u, 0);
  bindTexture(P, 'uSkyReflection', reflectionTex);
  bindTexture(P, 'uBoatShadow', shadowTex);
  setU(P,'uWorksReady',0);
  drawVessel(P, parts, state);
  endPass();
}

// Render and transfer one card at a time without touching the voyage canvas. A card is drawn into a texture of its
// own, copied to a buffer and read back into the 2D plate, so the card canvases and their crop stay as they were.
let cancelDockModels;
const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
async function showDockModels() {
  if (runtimeHalted) return;
  const panel = byId('fleet');
  const cards = [...panel.querySelectorAll('canvas')].filter(card =>
    card.dataset.drawn !== Shipyard.fit(card.parentNode.dataset.ship).dye);
  cancelDockModels?.();
  if (!cards.length || !panel.open) return;

  const width = cards[0].width * 2, height = cards[0].height * 2;
  const plate = document.createElement('canvas');
  plate.width = width; plate.height = height;
  const plateCtx = plate.getContext('2d');
  if (!plateCtx) return;
  const pixels = plateCtx.createImageData(width, height);
  const bytes = new Uint8Array(pixels.data.buffer);
  // A copy to a buffer starts every row on a 256-byte boundary.
  const rowBytes = Math.ceil(width * 4 / 256) * 256;
  const color = makeTexture({label: '船坞预览', size: [width, height], format: DOCK_COLOR_FORMAT, target: true});
  const depth = makeTexture({label: '船坞预览深度', size: [width, height], format: DOCK_DEPTH_FORMAT, target: true});
  const shadow = makeTexture({label: '船坞日影', size: [shadowSize, shadowSize, 2], format: DEPTH_FORMAT, view: '2d-array', target: true,
    filter: {...linear, compare: 'less-equal'}});
  const shadowLayers = [0, 1].map(layer => makeTarget({depth: {format: DEPTH_FORMAT,
    view: shadow.texture.createView({dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1})}}));
  const target = makeTarget({color: [color], depth});
  const readback = device.createBuffer({label: '船坞预览回读', size: rowBytes * height, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
  let cancelled = false;
  const cancel = () => { cancelled = true; };
  cancelDockModels = cancel;

  function paintCard(card) {
    // Find the two silhouette edges per row. Intervening pixels cannot change the crop.
    let left = width, right = -1, top = height, bottom = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width * 4 + 3;
      let first = 0;
      while (first < width && bytes[row + first * 4] === 0) first++;
      if (first === width) continue;
      let last = width - 1;
      while (last > first && bytes[row + last * 4] === 0) last--;
      left = Math.min(left, first); right = Math.max(right, last);
      top = Math.min(top, y); bottom = y;
    }
    if (right < left) throw Error('船坞预览未收到船模像素');
    plateCtx.putImageData(pixels, 0, 0);
    const cropW = right - left + 1, cropH = bottom - top + 1;
    const scale = Math.min(card.width * .89 / cropW, card.height * .86 / cropH);
    const w = cropW * scale, h = cropH * scale, ctx = card.getContext('2d');
    if (!ctx) throw Error('船坞预览无法绘制卡片');
    ctx.clearRect(0, 0, card.width, card.height); ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(plate, left, top, cropW, cropH, (card.width - w) / 2, (card.height - h) / 2, w, h);
  }
  try {
    while (cards.length) {
      await nextFrame();
      if (cancelled || !panel.open || runtimeHalted) break;
      const card = cards[0], id = card.parentNode.dataset.ship, paintedDye = Shipyard.fit(id).dye;
      beginCommands();
      drawDockedShip(FLEET.find(ship => ship.id === id), target, shadowLayers, shadow, width, height);
      copyTextureToBuffer(color, readback, rowBytes);
      submitCommands();
      await readback.mapAsync(GPUMapMode.READ);
      const mapped = new Uint8Array(readback.getMappedRange());
      for (let y = 0; y < height; y++) bytes.set(mapped.subarray(y * rowBytes, y * rowBytes + width * 4), y * width * 4);
      readback.unmap();
      if (cancelled) break;
      if (paintedDye === Shipyard.fit(id).dye) {
        paintCard(card);
        card.dataset.drawn = paintedDye;
        cards.shift();
      }
    }
  } catch (error) {
    console.error('船坞预览', error);
  } finally {
    if (cancelDockModels === cancel) cancelDockModels = undefined;
    readback.destroy(); color.texture.destroy(); depth.texture.destroy(); shadow.texture.destroy();
  }
}

export { showDockModels };
