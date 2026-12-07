// Drive the final game compositor with known radiances. The night lamp and
// crest glints regularly exceed scene white by an order of magnitude.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

function measure() {
  const phases=[];
  for (const time of [100*TAU-.001,100*TAU+.001,100000.013,1000000.027]) {
    S.t=time; GAME.render();
    const clocks=[PR.boat,PR.shadow].map(program=>gl.getUniform(program.p,program.u.uT));
    for (const clock of clocks) {
      // Include the pennant harmonic, the wick and the refracted glints.
      for (const rate of [8.1,18.63,8.2,12.7,2.3,1.4,1.9,1.2]) {
        const phase=Math.fround(Math.fround(rate)*clock)-rate*time;
        phases.push(2*Math.abs(Math.sin(phase*.5)));
      }
    }
  }
  S.t = 1000.02;
  GAME.render();
  const skyClock = gl.getUniform(PR.sky.p, PR.sky.u.uTime);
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
  return {skyClock, worstPhaseError:Math.max(...phases), greys, lamp, glError:gl.getError()};
}

// The cloud path and water detail can both be valid 2D textures. WebGL will
// report no error if a later binding makes the rain read from the wave texture.
function inspectShowerDepth() {
  const bound = {};
  function inspectDraw(method, pass) {
    const draw = gl[method];
    const program = PR[pass];
    gl[method] = function (...args) {
      if (gl.getParameter(gl.CURRENT_PROGRAM) === program.p) {
        const previous = gl.getParameter(gl.ACTIVE_TEXTURE);
        const unit = gl.getUniform(program.p, program.u.uShowerDepth);
        gl.activeTexture(gl.TEXTURE0 + unit);
        bound[pass] = gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY) === showerDepth;
        gl.activeTexture(previous);
        delete gl[method];
      }
      return draw.apply(this, args);
    };
  }
  inspectDraw('drawElements', 'ocean');
  inspectDraw('drawArrays', 'sky');
  try { GAME.render(); }
  finally { delete gl.drawElements; delete gl.drawArrays; }
  return bound;
}

function waterContinuity(check) {
  GAME.warm(2);
  const w = RT.w, h = Math.floor(RT.h / 3);
  function read() {
    GAME.render();
    const water = new Uint8Array(w*h*4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, water);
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
      S.windTravel[0] = x;
      S.windTravel[1] = z;
      return read();
    }
    const reference = wind(0, 0);
    return {x:changedFraction(reference, wind(edge, 0)),
      z:changedFraction(reference, wind(0, edge)), glError:gl.getError()};
  }
  // Scene 02 straddles the former day/night normal switch within 0.54 s.
  function hour(value) {
    Weather.hour = value;
    Sky.update(Weather.cur,value);
    return read();
  }
  const before = 5.92431, after = 5.92446;
  return {dawn:changedFraction(hour(before),hour(after)),
    dusk:changedFraction(hour(24-after),hour(24-before)),glError:gl.getError()};
}

(async () => {
  const game = path.resolve(process.argv[2] || path.join(__dirname, '../lonelysail.html'));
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
      if (!HAS_FLOAT) return true;
      GAME.warm(2); GAME.render();
      gl.bindFramebuffer(gl.FRAMEBUFFER, RT.sceneFBO);
      const hdr = new Float32Array(RT.w * RT.h * 4);
      gl.readPixels(0, 0, RT.w, RT.h, gl.RGBA, gl.FLOAT, hdr);
      return gl.getError() === 0 && hdr.every(Number.isFinite);
    });
    assert.ok(finite, 'rain above and below the summit of the spray plume produces finite radiance');
    await page.goto(pathToFileURL(game).href + '?test&practice&scene=10');
    const depth = await page.evaluate(inspectShowerDepth);
    const bow = await page.evaluate(() => {
      const readSky = () => {
        GAME.render();
        const pixels = new Uint8Array(RT.w * Math.floor(RT.h / 2) * 4);
        gl.readPixels(0, Math.ceil(RT.h / 2), RT.w, Math.floor(RT.h / 2), gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        return pixels;
      };
      GAME.warm(2);
      const amount = Weather.cur.rainbow;
      readSky();
      const lit = readSky();
      Weather.cur.rainbow = 0;
      const unlit = readSky();
      Weather.cur.rainbow = amount;
      const repeat = readSky();
      let red = 0, blue = 0;
      for (let i = 0; i < lit.length; i += 4) {
        if (repeat[i] !== lit[i] || repeat[i+2] !== lit[i+2]) continue;
        const r = lit[i] - unlit[i], b = lit[i+2] - unlit[i+2];
        if (r >= 2 && r > b) red++;
        if (b >= 2 && b > r) blue++;
      }
      return {red, blue, weather:Weather.ovr, glError:gl.getError()};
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
