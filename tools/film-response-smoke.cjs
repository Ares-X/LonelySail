// Drive the final game compositor with known radiances. The night lamp and
// crest glints regularly exceed scene white by an order of magnitude.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

function measure() {
  const phases=[];
  for (const time of [100*sailQA.TAU-.001,100*sailQA.TAU+.001,100000.013,1000000.027]) {
    sailQA.S.t=time; sailQA.render();
    const clocks=[sailQA.PR.boat,sailQA.PR.shadow].map(program=>sailQA.gl.getUniform(program.p,program.u.uT));
    for (const clock of clocks) {
      // Include the pennant harmonic, the wick and the refracted glints.
      for (const rate of [8.1,18.63,8.2,12.7,2.3,1.4,1.9,1.2]) {
        const phase=Math.fround(Math.fround(rate)*clock)-rate*time;
        phases.push(2*Math.abs(Math.sin(phase*.5)));
      }
    }
  }
  sailQA.S.t = 1000.02;
  sailQA.render();
  const skyClock = sailQA.gl.getUniform(sailQA.PR.sky.p, sailQA.PR.sky.u.uTime);
  const texture = sailQA.gl.createTexture();
  sailQA.gl.activeTexture(sailQA.gl.TEXTURE0);
  sailQA.gl.bindTexture(sailQA.gl.TEXTURE_2D, texture);
  sailQA.gl.texStorage2D(sailQA.gl.TEXTURE_2D, 1, sailQA.gl.RGBA32F, 1, 1);
  sailQA.gl.texParameteri(sailQA.gl.TEXTURE_2D, sailQA.gl.TEXTURE_MIN_FILTER, sailQA.gl.NEAREST);
  sailQA.gl.texParameteri(sailQA.gl.TEXTURE_2D, sailQA.gl.TEXTURE_MAG_FILTER, sailQA.gl.NEAREST);
  const p = sailQA.PR.comp;
  sailQA.gl.useProgram(p.p);
  sailQA.gl.viewport(0, 0, 1, 1);
  sailQA.setU(p, 'uBloomK', 0); sailQA.setU(p, 'uAir', 0);
  sailQA.setU(p, 'uExpo', 1); sailQA.setU(p, 'uSat', 1);
  sailQA.setU(p, 'uLift', [0,0,0]); sailQA.setU(p, 'uGain', [1,1,1]);
  function sample(rgb) {
    sailQA.gl.texSubImage2D(sailQA.gl.TEXTURE_2D, 0, 0, 0, 1, 1, sailQA.gl.RGBA, sailQA.gl.FLOAT, Float32Array.of(...rgb,1));
    sailQA.drawFS();
    const rgba = new Uint8Array(4);
    sailQA.gl.readPixels(0, 0, 1, 1, sailQA.gl.RGBA, sailQA.gl.UNSIGNED_BYTE, rgba);
    return Array.from(rgba.subarray(0,3));
  }
  const greys = [.015,.05,.18,1,3,7,12,32].map(x => sample([x,x,x])[0]);
  const lamp = sample([11,4,.9]);
  sailQA.gl.deleteTexture(texture);
  return {skyClock, worstPhaseError:Math.max(...phases), greys, lamp, glError:sailQA.gl.getError()};
}

// The cloud path and water detail can both be valid 2D textures. WebGL will
// report no error if a later binding makes the rain read from the wave texture.
function inspectShowerDepth() {
  const bound = {};
  function inspectDraw(method, pass) {
    const draw = sailQA.gl[method];
    const program = sailQA.PR[pass];
    sailQA.gl[method] = function (...args) {
      if (sailQA.gl.getParameter(sailQA.gl.CURRENT_PROGRAM) === program.p) {
        const previous = sailQA.gl.getParameter(sailQA.gl.ACTIVE_TEXTURE);
        const unit = sailQA.gl.getUniform(program.p, program.u.uShowerDepth);
        sailQA.gl.activeTexture(sailQA.gl.TEXTURE0 + unit);
        bound[pass] = sailQA.gl.getParameter(sailQA.gl.TEXTURE_BINDING_2D_ARRAY) === sailQA.showerDepth;
        sailQA.gl.activeTexture(previous);
        delete sailQA.gl[method];
      }
      return draw.apply(this, args);
    };
  }
  inspectDraw('drawElements', 'ocean');
  inspectDraw('drawArrays', 'sky');
  try { sailQA.render(); }
  finally { delete sailQA.gl.drawElements; delete sailQA.gl.drawArrays; }
  return bound;
}

function waterContinuity(check) {
  sailQA.warm(2);
  const w = sailQA.RT.w, h = Math.floor(sailQA.RT.h / 3);
  function read() {
    sailQA.render();
    const water = new Uint8Array(w*h*4);
    sailQA.gl.readPixels(0, 0, w, h, sailQA.gl.RGBA, sailQA.gl.UNSIGNED_BYTE, water);
    return water;
  }
  function changedFraction(a, b) {
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) {
      const delta = Math.max(Math.abs(a[i]-b[i]), Math.abs(a[i+1]-b[i+1]), Math.abs(a[i+2]-b[i+2]));
      if (delta >= 8) changed++;
    }
    return changed / (w*h);
  }
  if (check === 'wind') {
    // One millimetre before the shader's 4096 m wind wrap, the caustics
    // and wave facets should still lie on the same pixels as at zero.
    const edge = 4096 - 1/1024;
    function wind(x, z) {
      sailQA.S.windTravel[0] = x;
      sailQA.S.windTravel[1] = z;
      return read();
    }
    const reference = wind(0, 0);
    return {x:changedFraction(reference, wind(edge, 0)),
      z:changedFraction(reference, wind(0, edge)), glError:sailQA.gl.getError()};
  }
  // Scene 02 straddles the former day/night normal switch within 0.54 s.
  function hour(value) {
    sailQA.Weather.hour = value;
    sailQA.Sky.update(sailQA.Weather.cur,value);
    return read();
  }
  const before = 5.92431, after = 5.92446;
  return {dawn:changedFraction(hour(before),hour(after)),
    dusk:changedFraction(hour(24-after),hour(24-before)),glError:sailQA.gl.getError()};
}

(async () => {
  const game = path.resolve(process.argv[2] || qaGamePath());
  const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform === 'darwin' ? ['--use-angle=metal'] : []});
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => {
      let seed = 1961;
      Math.random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
    });
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=14');
    const r = await page.evaluate(measure);
    console.log(r);
    assert.equal(r.glError, 0);
    assert.ok(Math.abs(r.skyClock - 1000.02) < .001, 'sky animation keeps its own clock');
    assert.ok(r.worstPhaseError<.003,'long-voyage vessel, buoy and shadow phases: '+r.worstPhaseError);
    assert.ok(r.greys.every((v,i,a) => i === 0 || v > a[i-1]), 'grey highlights remain separable through the final display transform');
    assert.ok(r.lamp[0] > r.lamp[1] && r.lamp[1] > r.lamp[2], 'a warm source retains its colour');
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=18');
    const finite = await page.evaluate(() => {
      if (!sailQA.HAS_FLOAT) return true;
      sailQA.warm(2); sailQA.render();
      sailQA.gl.bindFramebuffer(sailQA.gl.FRAMEBUFFER, sailQA.RT.sceneFBO);
      const hdr = new Float32Array(sailQA.RT.w * sailQA.RT.h * 4);
      sailQA.gl.readPixels(0, 0, sailQA.RT.w, sailQA.RT.h, sailQA.gl.RGBA, sailQA.gl.FLOAT, hdr);
      return sailQA.gl.getError() === 0 && hdr.every(Number.isFinite);
    });
    assert.ok(finite, 'rain above and below the summit of the spray plume produces finite radiance');
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=10');
    const depth = await page.evaluate(inspectShowerDepth);
    const bow = await page.evaluate(() => {
      const readSky = () => {
        sailQA.render();
        const pixels = new Uint8Array(sailQA.RT.w * Math.floor(sailQA.RT.h / 2) * 4);
        sailQA.gl.readPixels(0, Math.ceil(sailQA.RT.h / 2), sailQA.RT.w, Math.floor(sailQA.RT.h / 2), sailQA.gl.RGBA, sailQA.gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      sailQA.warm(2);
      const amount = sailQA.Weather.cur.rainbow;
      readSky();
      const lit = readSky();
      sailQA.Weather.cur.rainbow = 0;
      const unlit = readSky();
      sailQA.Weather.cur.rainbow = amount;
      const repeat = readSky();
      let red = 0, blue = 0;
      for (let i = 0; i < lit.length; i += 4) {
        if (repeat[i] !== lit[i] || repeat[i+2] !== lit[i+2]) continue;
        const r = lit[i] - unlit[i], b = lit[i+2] - unlit[i+2];
        if (r >= 2 && r > b) red++;
        if (b >= 2 && b > r) blue++;
      }
      return {red, blue, weather:sailQA.Weather.ovr, glError:sailQA.gl.getError()};
    });
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=02');
    const twilight = await page.evaluate(waterContinuity,'twilight');
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=glass-lagoon');
    const wind = await page.evaluate(waterContinuity,'wind');
    console.log({bow, depth, twilight, wind});
    assert.deepEqual(depth, {ocean:true, sky:true}, 'both draws must sample the offshore rain depth');
    assert.ok(bow.red > 100 && bow.blue > 100, 'the opening view must intersect both visible sides of the natural rain bow');
    assert.equal(bow.weather, -1, 'the rain comes from the sailing world');
    assert.equal(bow.glError, 0);
    assert.ok(Math.max(twilight.dawn,twilight.dusk) < .01, 'near-water reflections must change continuously at twilight');
    assert.equal(twilight.glError, 0);
    assert.ok(Math.max(wind.x,wind.z) < .01, 'shallow-water caustics and surface reflections must survive both wind travel wraps');
    assert.equal(wind.glError, 0);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
