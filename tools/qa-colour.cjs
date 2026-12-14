'use strict';

// #599/#633. Only patch esbuild's temporary QA source copy. The lab already
// serializes __sailPerf.initial, so an existing hub needs no new route or runner.
const fs = require('node:fs');
const path = require('node:path');

module.exports = function install(copy) {
  function replace(file, anchor, change) {
    const name = path.join(copy, 'src/render', file), source = fs.readFileSync(name, 'utf8');
    if (source.split(anchor).length !== 2) throw Error('QA colour hook moved: ' + anchor);
    fs.writeFileSync(name, source.replace(anchor, () => change));
  }
  replace('context.js', "alphaMode:'opaque'", `alphaMode:'opaque',
    usage:GPUTextureUsage.RENDER_ATTACHMENT | (new URLSearchParams(location.search).has('qaColour') ? GPUTextureUsage.COPY_SRC : 0)`);
  replace('gpu-webgpu.js', 'const retired = [], afterSubmit = [];', `const retired = [], afterSubmit = [];
    const mode = new URLSearchParams(location.search).get('qaColour');
    if (mode) window.qaColour = (${capture.toString()})(mode, device, canvasContext, () => encoder, afterSubmit, arena);`);
  replace('gpu-webgpu.js', 'usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST',
    "usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST | (new URLSearchParams(location.search).has('qaColour') ? GPUBufferUsage.COPY_SRC : 0)");
  replace('passes/atmosphere.js', "generateMips(reflectionTex,'sky probe mips');",
    "generateMips(reflectionTex,'sky probe mips'); window.qaColour?.refresh();");
  const water = 'if (sceneParts.ocean) drawOceanSurface(mirrorVP, lightVP, lanternPos, weatherVeil, timer, false);';
  replace('frame.js', water, water + `
    if (window.qaColour?.split()) {
      endPass();
      window.qaColour.water();
      beginPass(RT.sceneFBO,{label:'QA after water',occlusion:true});
    }`);
  replace('frame.js', '  finishScene(W);\n  timer?.end();', '  finishScene(W);\n  window.qaColour?.finish();\n  timer?.end();');
};

function capture(mode, device, context, encoder, afterSubmit, arena) {
  const report = {mode, submitted:0, pending:0, skipped:0, frames:[], errors:[]};
  const half = Float32Array.from({length:65536}, (_, n) => {
    const e = (n >> 10) & 31, m = n & 1023;
    return (n & 32768 ? -1 : 1) * (e === 31 ? (m ? NaN : Infinity) : e ? (1 + m / 1024) * 2 ** (e - 15) : m * 2 ** -24);
  });
  const centre = Number(new URLSearchParams(location.search).get('qaY') || .75);
  let water, previous, probeVersion = 0;
  const active = () => window.sailQA && (!window.__sailPerf || window.__sailPerf.active) && report.submitted < 480;
  function strip(texture, y, rows, mip = 0) {
    const w = Math.max(1, texture.width >> mip), h = Math.max(1, texture.height >> mip);
    const display = texture.format !== 'rgba16float';
    const height = Math.min(rows, h), top = Math.min(h - height, Math.max(0, Math.round(h * y - height / 2)));
    const pitch = Math.ceil(w * (display ? 4 : 8) / 256) * 256;
    return {texture, w, h, mip, top, height, pitch, size:pitch * height, display};
  }
  function copy(part, buffer, offset) {
    const {texture, w, h, mip, top, height, pitch, display} = part;
    // Offscreen UV zero is at the bottom. Canvas rows are already top-down.
    encoder().copyTextureToBuffer({texture, mipLevel:mip, origin:[0,display ? top : h - height - top]},
      {buffer, offset, bytesPerRow:pitch}, [w,height]);
    part.offset = offset;
  }
  const readBuffer = size => device.createBuffer({size, usage:GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST});
  function readHalf(part, bytes) {
    const data = new Uint16Array(bytes, part.offset, part.size / 2);
    const lo = [Infinity,Infinity,Infinity,Infinity], hi = lo.map(() => -Infinity);
    const nan = [0,0,0,0], inf = [0,0,0,0];
    let first, green = 0, negative = 0;
    for (let y = 0; y < part.height; y++) {
      let p = (part.height - 1 - y) * part.pitch / 2;
      for (let x = 0; x < part.w; x++, p += 4) {
        for (let c = 0; c < 4; c++) {
          const bits = data[p+c], v = half[bits];
          if ((bits & 0x7c00) === 0x7c00) {
            (bits & 1023 ? nan : inf)[c]++;
            first ??= [x,part.top+y,c,bits];
          } else {
            if (v < lo[c]) lo[c] = v;
            if (v > hi[c]) hi[c] = v;
          }
        }
        if (half[data[p+1]] > 1 && half[data[p+1]] > 2 * Math.max(half[data[p]],half[data[p+2]])) green++;
        if (half[data[p]] < 0 || half[data[p+1]] < 0 || half[data[p+2]] < 0) negative++;
      }
    }
    return {lo,hi,nan,inf,first,green,negative};
  }
  function scan(frame, bands, bytes, early) {
    let count = 0, green = 0, purple = 0, black = 0, drops = 0, point;
    let blackBad = 0, blackZero = 0, blackMarker = 0, greenFinite = 0, purpleFinite = 0, firstBad;
    const prior = previous?.id === frame.id - 1 && previous.width === frame.width && previous.height === frame.height ? previous : null;
    const luma = new Uint8Array(bands.reduce((n,b) => n+b.canvas.w*b.canvas.height,0));
    for (const {canvas,scene} of bands) {
      const hdr = new Uint16Array(bytes,scene.offset,scene.size/2);
      const px = new Uint8Array(bytes,canvas.offset,canvas.size), red = canvas.texture.format.startsWith('bgra') ? 2 : 0;
      for (let y = 0; y < canvas.height; y++) for (let x = 0; x < canvas.w; x++) {
        const p = y * canvas.pitch + x * 4, r = px[p+red], g = px[p+1], b = px[p+2-red];
        luma[count] = (54*r+183*g+19*b)>>8;
        const q = (scene.height-1-y)*scene.pitch/2+x*4;
        const bad = (hdr[q]&0x7c00)===0x7c00 || (hdr[q+1]&0x7c00)===0x7c00 || (hdr[q+2]&0x7c00)===0x7c00;
        if (bad) firstBad ??= [x,canvas.top+y];
        if (g >= 160 && g-r >= 65 && g-b >= 40) { green++; if (!bad) greenFinite++; }
        if (r >= 140 && b >= 140 && Math.min(r,b)-g >= 35) { purple++; if (!bad) purpleFinite++; }
        if (luma[count] <= 14 && Math.max(r,g,b) <= 28) {
          black++;
          if (bad) blackBad++;
          if ((hdr[q]|hdr[q+1]|hdr[q+2]) === 0) blackZero++;
          if (hdr[q] === 0xbc00 && hdr[q+1] === 0xbc00 && hdr[q+2] === 0xbc00 && half[hdr[q+3]] < 0) blackMarker++;
          if (prior && prior.luma[count]-luma[count] >= 24) {
            drops++;
            point ??= [x,canvas.top+y];
          }
        }
        count++;
      }
    }
    if (!previous || frame.id > previous.id) previous = {id:frame.id,width:frame.width,height:frame.height,luma};
    frame.display = {count,green,purple,black,drops,blackBad,blackZero,blackMarker,greenFinite,purpleFinite,prior:prior?.id,point};
    frame.bands = bands.map(({scene,bloom}) => ({top:scene.top,rows:scene.height,scene:readHalf(scene,bytes),bloom:readHalf(bloom,bytes)}));
    if (early) {
      frame.water = readHalf(early.part,early.bytes);
      point = firstBad || point;
      if (point && report.frames.filter(f => f.patch && !!f.display.blackBad === !!blackBad).length < 6) {
        const [x,y] = point, scene = bands[0].scene;
        const left = Math.max(0,Math.min(x-8,scene.w-16)), top = Math.max(scene.top,Math.min(y-8,scene.top+scene.height-16));
        // Save exact bits, including signed zero and NaN payloads, without JSON's conversion to null.
        function patch(part, source) {
          let raw = '';
          for (let j=top;j<top+16;j++) {
            const row = part.display ? j-part.top : part.top+part.height-1-j, stride = part.display ? 4 : 8;
            raw += String.fromCharCode(...new Uint8Array(source,part.offset+row*part.pitch+left*stride,16*stride));
          }
          return btoa(raw);
        }
        frame.patch = {left,top,water:patch(early.part,early.bytes),scene:patch(scene,bytes),canvas:patch(bands[0].canvas,bytes)};
      }
    }
  }
  return {report,refresh:() => probeVersion++,
    split:() => mode === 'blocks' && active() && report.pending < 3,
    water() {
      const part = strip(sailQA.RT.sceneTex.texture,centre,48), buffer = readBuffer(part.size);
      copy(part,buffer,0);
      water = {part,buffer};
    },
    finish() {
      if (!active()) return;
      if (window.__sailPerf) window.__sailPerf.initial.colourTrace = report;
      const id = ++report.submitted;
      if (report.pending >= 3) { report.skipped++; return; }
      const {RT, S, PR, reflectionTex, MirrorView} = sailQA, canvas = context.getCurrentTexture();
      const frame = {id,probeVersion,simT:S.simT,time:performance.now(),width:RT.w,height:RT.h,msaa:!!RT.ms,format:canvas.format};
      const early = water;
      water = null;
      const bands = (early ? [centre] : [.25,.5,.75]).map(y => {
        const rows = early ? 48 : 8;
        return {scene:strip(RT.sceneTex.texture,y,rows),canvas:strip(canvas,y,rows),
          bloom:strip(RT.bl[0].t.texture,y,Math.ceil(rows*RT.bl[0].h/RT.h)+2)};
      });
      const sky = Array.from({length:reflectionTex.levels},(_,i) => strip(reflectionTex.texture,.5,reflectionTex.height,i));
      const mirror = strip(MirrorView.tex.texture,.5,MirrorView.h);
      const parts = [...sky,mirror,...bands.flatMap(Object.values)];
      const block = PR.comp.groups[1].block, expected = arena.bytes.slice(block.offset,block.offset+block.bytes.length);
      const offset = parts.reduce((sum,p) => sum+p.size,0), buffer = readBuffer(offset+expected.length);
      let cursor = 0;
      for (const p of parts) { copy(p,buffer,cursor); cursor += p.size; }
      encoder().copyBufferToBuffer(arena.buffer,block.offset,buffer,offset,expected.length);
      report.pending++;
      afterSubmit.push(async () => {
        try {
          await Promise.all([buffer.mapAsync(GPUMapMode.READ),early?.buffer.mapAsync(GPUMapMode.READ)]);
          const bytes = buffer.getMappedRange();
          if (early) early.bytes = early.buffer.getMappedRange();
          const actual = new Uint8Array(bytes,offset,expected.length);
          frame.uploadMatches = expected.every((v,i) => actual[i] === v);
          frame.comp = Array.from(new Float32Array(bytes,offset,expected.length/4),v => Number.isFinite(v) ? v : String(v));
          frame.sky = sky.map(p => readHalf(p,bytes));
          frame.mirror = {width:mirror.w,height:mirror.h,...readHalf(mirror,bytes)};
          scan(frame,bands,bytes,early);
          report.frames.push(frame);
        } catch (error) { report.errors.push(String(error)); }
        finally { buffer.destroy(); early?.buffer.destroy(); report.pending--; }
      });
    }
  };
}
