import { gl } from '../context.js';
import { runtimeHalted } from '../../startup/runtime-status.js';
import { byId } from '../../ui/dom.js';
import { M4, add3, norm3, scale3 } from '../../core/math.js';
import { setU } from '../webgl.js';
import { FLEET } from '../../vessels/junk-and-catamaran.js';
import { Shipyard } from '../../vessels/shipyard.js';
import { PR } from '../programs.js';
import { vesselMeshes } from '../scene-resources.js';
import { reflectionTex, shadowFBO, shadowSize, shadowTex } from '../static-targets.js';
import { inactiveStrike } from '../voyage-uniforms.js';
import { drawVessel } from './vessels.js';

// A dry-dock view uses the sailing mesh and rig, with its own pose, lens and light.
function drawDockedShip(ship, framebuffer, width, height) {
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
  gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFBO); gl.viewport(0, 0, shadowSize, shadowSize);
  gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
  const caster = PR.shadow;
  gl.useProgram(caster.p); setU(caster, 'uVP', lightVP); setU(caster, 'uCamXZ', [0, 0]); setU(caster, 'uT', 1.7);
  drawVessel(caster, parts, state);
  gl.disable(gl.POLYGON_OFFSET_FILL);

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer); gl.viewport(0, 0, width, height);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const proj = M4.ident();
  // Leave room for yards and mastheads before fitting the finished silhouette into its card.
  const viewHeight=span*1.32;
  proj[0] = 2 * height / (width * viewHeight); proj[5] = -2 / viewHeight; proj[10] = -.04; proj[14] = -1; // top scanline first when read back
  const P = PR.boat;
  gl.useProgram(P.p);
  gl.uniform1i(P.u.uCoastSurface,6);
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
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, reflectionTex); gl.uniform1i(P.u.uSkyReflection, 4);
  // The card has its own light; the voyage's harbour shadow does not reach into it.
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D_ARRAY, shadowTex); gl.uniform1i(P.u.uBoatShadow, 5);
  setU(P,'uWorksReady',0);
  gl.activeTexture(gl.TEXTURE0);
  drawVessel(P, parts, state);
}

// Render and transfer one card at a time without touching the voyage canvas.
// 未移植：船模预览仍是 WebGL 的绘制和回读，移植前不画。
const dockPreviewPorted=false;
let cancelDockModels;
function showDockModels() {
  if (!dockPreviewPorted || runtimeHalted) return;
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
  let frame, fbo, color, depth, pack, fence, pendingSince, paintedDye;

  function unbind() {
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
  }
  function finish() {
    cancelAnimationFrame(frame);
    cancelDockModels = undefined;
    if (gl.isContextLost()) return;
    unbind();
    if (fence) gl.deleteSync(fence);
    if (pack) gl.deleteBuffer(pack);
    if (depth) gl.deleteRenderbuffer(depth);
    if (color) gl.deleteRenderbuffer(color);
    if (fbo) gl.deleteFramebuffer(fbo);
  }
  function allocate() {
    fbo = gl.createFramebuffer(); color = gl.createRenderbuffer();
    depth = gl.createRenderbuffer(); pack = gl.createBuffer();
    if (!fbo || !color || !depth || !pack) throw Error('船坞预览无法分配画布');
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    for (const [buffer, format, attachment] of [
      [color, gl.SRGB8_ALPHA8, gl.COLOR_ATTACHMENT0],
      [depth, gl.DEPTH_COMPONENT16, gl.DEPTH_ATTACHMENT],
    ]) {
      gl.bindRenderbuffer(gl.RENDERBUFFER, buffer);
      gl.renderbufferStorage(gl.RENDERBUFFER, format, width, height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, attachment, gl.RENDERBUFFER, buffer);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw Error('船坞预览 framebuffer 0x' + status.toString(16));
  }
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
  function next() {
    if (!panel.open || !cards.length || runtimeHalted || gl.isContextLost()) { finish(); return; }
    const card = cards[0], id = card.parentNode.dataset.ship;
    try {
      if (!fbo) allocate();
      if (!fence) {
        paintedDye = Shipyard.fit(id).dye;
        drawDockedShip(FLEET.find(ship => ship.id === id), fbo, width, height);
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
        // Respecify the store before each transfer to release Chrome's old readback shadow.
        gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.byteLength, gl.STREAM_READ);
        // The offset overload queues a GPU transfer. Fence the transfer as well as the draw.
        gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, 0);
        fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (!fence) throw Error('船坞预览同步失败');
        gl.flush();
        pendingSince = performance.now();
        unbind();
      } else {
        const status = gl.clientWaitSync(fence, 0, 0);
        if (status === gl.WAIT_FAILED ||
            (status === gl.TIMEOUT_EXPIRED && performance.now() - pendingSince > 30000)) {
          throw Error('船坞预览同步失败');
        }
        if (status !== gl.TIMEOUT_EXPIRED) {
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pack);
          gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
          gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
          const error = gl.getError();
          if (error) throw Error('船坞预览复制失败 0x' + error.toString(16));
          gl.deleteSync(fence); fence = null;
          if (paintedDye === Shipyard.fit(id).dye) {
            paintCard(card);
            card.dataset.drawn = paintedDye;
            cards.shift();
          }
        }
      }
    } catch (error) {
      finish();
      console.error('船坞预览', error);
      return;
    }
    if (cards.length) frame = requestAnimationFrame(next);
    else finish();
  }
  cancelDockModels = finish;
  frame = requestAnimationFrame(next);
}

export { showDockModels };
