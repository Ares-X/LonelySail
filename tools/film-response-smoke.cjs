// Drive the final game compositor with known radiances. The night lamp and
// crest glints regularly exceed scene white by an order of magnitude.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

function measure() {
  S.t = 1000.02;
  GAME.render();
  const clocks = [PR.sky, PR.boat].map((p, i) => gl.getUniform(p.p, i ? p.u.uT : p.u.uTime));
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 1, 1);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  const p = PR.comp;
  gl.useProgram(p.p);
  gl.viewport(0, 0, 1, 1);
  setU(p, 'uBloomK', 0); setU(p, 'uAir', 0);
  setU(p, 'uExpo', 1); setU(p, 'uSat', 1);
  setU(p, 'uLift', [0,0,0]); setU(p, 'uGain', [1,1,1]);
  function sample(rgb) {
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 1, 1, gl.RGBA, gl.FLOAT, Float32Array.of(...rgb,1));
    drawFS();
    const rgba = new Uint8Array(4);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
    return Array.from(rgba.subarray(0,3));
  }
  const greys = [.015,.05,.18,1,3,7,12,32].map(x => sample([x,x,x])[0]);
  const lamp = sample([11,4,.9]);
  gl.deleteTexture(texture);
  return {clocks, greys, lamp, glError:gl.getError()};
}

(async () => {
  const game = path.resolve(process.argv[2] || path.join(__dirname, '../lone_sail_v2.html'));
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(game).href + '?test&scene=14');
    const r = await page.evaluate(measure);
    console.log(r);
    assert.equal(r.glError, 0);
    assert.ok(r.clocks.every(t => Math.abs(t - 1000.02) < .001), 'sky and sail animation phases survive 1000 seconds');
    assert.ok(r.greys.every((v,i,a) => i === 0 || v > a[i-1]), 'grey highlights remain separable through the final display transform');
    assert.ok(r.lamp[0] > r.lamp[1] && r.lamp[1] > r.lamp[2], 'a warm source retains its colour');
    await page.goto(pathToFileURL(game).href + '?test&scene=18');
    const finite = await page.evaluate(() => {
      if (!HAS_FLOAT) return true;
      GAME.warm(2); GAME.render();
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.sceneFBO);
      const hdr = new Float32Array(RT.w * RT.h * 4);
      gl.readPixels(0, 0, RT.w, RT.h, gl.RGBA, gl.FLOAT, hdr);
      return gl.getError() === 0 && hdr.every(Number.isFinite);
    });
    assert.ok(finite, 'rain above and below the summit of the spray plume produces finite radiance');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
