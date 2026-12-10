'use strict';
// Shader inventory of the frozen WebGL2 baseline: every program the game links, with its final
// GLSL, interface and the targets, states and vertex layouts it is drawn with across scenes and
// quality tiers. usage: node tools/webgpu/inventory.cjs [--only=calm@1,storm@.7] [--frames=24]
const fs = require('node:fs'), path = require('node:path');
const {createHash} = require('node:crypto');
const root = path.resolve(__dirname, '../..');
const {BASELINE, baselineDir, baselineGameUnminified} = require('./baseline.cjs');
const scenes = require(path.join(baselineDir, 'tools/performance-scenes.cjs'));
const {launchBrowser, defaultBrowserArgs} = require('../browser.cjs');

// Runs before the game. Names come from the hook the baseline tool adds to program().
function inventoryHooks() {
  const P = WebGL2RenderingContext.prototype, G = P;
  const inv = window.__inv = {records:[], scene:'startup'};
  const byProgram = new WeakMap(), names = new WeakMap(), meta = new WeakMap(), source = new WeakMap(), kind = new WeakMap(), shaders = new WeakMap();
  const constant = {};
  for (const key in WebGL2RenderingContext) if (typeof WebGL2RenderingContext[key] === 'number') constant[WebGL2RenderingContext[key]] ??= key;
  const name = value => constant[value] ?? String(value);
  window.__programHook = (label, vs, fs, p) => names.set(p, label);
  const wrap = (method, before) => {
    const original = P[method];
    if (original) P[method] = function(...a) { before(this, a); return original.apply(this, a); };
  };
  const binding = {[G.TEXTURE_2D]:G.TEXTURE_BINDING_2D, [G.TEXTURE_2D_ARRAY]:G.TEXTURE_BINDING_2D_ARRAY, [G.TEXTURE_3D]:G.TEXTURE_BINDING_3D,
    [G.TEXTURE_CUBE_MAP]:G.TEXTURE_BINDING_CUBE_MAP};
  const note = (gl, target, patch) => {
    const texture = binding[target] && gl.getParameter(binding[target]);
    if (texture) meta.set(texture, Object.assign(meta.get(texture) ?? {}, patch));
  };
  wrap('texStorage2D', (gl, [target, levels, format, w, h]) => note(gl, target, {format:name(format), size:w + 'x' + h, levels}));
  wrap('texStorage3D', (gl, [target, levels, format, w, h, d]) => note(gl, target, {format:name(format), size:w + 'x' + h + 'x' + d, levels}));
  wrap('texImage2D', (gl, a) => { if (!a[1]) note(gl, a[0], {format:name(a[2]), size:a.length >= 9 ? a[3] + 'x' + a[4] : 'image', levels:1}); });
  wrap('texImage3D', (gl, a) => { if (!a[1]) note(gl, a[0], {format:name(a[2]), size:a[3] + 'x' + a[4] + 'x' + a[5], levels:1}); });
  wrap('generateMipmap', (gl, [target]) => note(gl, target, {levels:'generated'}));
  const create = P.createShader, shaderSource = P.shaderSource, attach = P.attachShader;
  P.createShader = function(type) { const s = create.call(this, type); kind.set(s, type === this.VERTEX_SHADER ? 'vert' : 'frag'); return s; };
  P.shaderSource = function(s, text) { source.set(s, text); return shaderSource.call(this, s, text); };
  P.attachShader = function(p, s) { (shaders.get(p) ?? shaders.set(p, {}).get(p))[kind.get(s)] = source.get(s); return attach.call(this, p, s); };
  wrap('linkProgram', (gl, [p]) => {
    const record = {name:names.get(p) ?? null, ...shaders.get(p), draws:{}, createdIn:inv.scene};
    byProgram.set(p, record); inv.records.push(record);
  });
  function reflect(gl, p, record) {
    record.uniforms = []; record.samplers = []; record.attributes = []; record.blocks = [];
    const inBlock = new Set();
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORM_BLOCKS); i++) {
      const members = [...gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_ACTIVE_UNIFORM_INDICES)];
      members.forEach(m => inBlock.add(m));
      record.blocks.push({name:gl.getActiveUniformBlockName(p, i), bytes:gl.getActiveUniformBlockParameter(p, i, gl.UNIFORM_BLOCK_DATA_SIZE),
        members:members.map(m => { const u = gl.getActiveUniform(p, m); return u.name + ':' + name(u.type) + (u.size > 1 ? '[' + u.size + ']' : ''); })});
    }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      if (inBlock.has(i)) continue;
      const u = gl.getActiveUniform(p, i), type = name(u.type), text = u.name.replace(/\[0\]$/, '') + ':' + type + (u.size > 1 ? '[' + u.size + ']' : '');
      if (/SAMPLER/.test(type)) record.samplers.push({name:u.name.replace(/\[0\]$/, ''), type, location:gl.getUniformLocation(p, u.name)});
      else record.uniforms.push(text);
    }
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES); i++) {
      const a = gl.getActiveAttrib(p, i);
      if (!a.name.startsWith('gl_')) record.attributes.push({name:a.name, type:name(a.type), location:gl.getAttribLocation(p, a.name)});
    }
  }
  const samplerTarget = type => /2D_ARRAY/.test(type) ? G.TEXTURE_2D_ARRAY : /3D/.test(type) ? G.TEXTURE_3D : /CUBE/.test(type) ? G.TEXTURE_CUBE_MAP : G.TEXTURE_2D;
  function targetText(gl) {
    const fbo = gl.getParameter(gl.DRAW_FRAMEBUFFER_BINDING);
    if (!fbo) return 'canvas RGBA8';
    const RT = window.sailQA?.RT, label = !RT ? 'startup' : fbo === RT.ms ? 'scene×MSAA' : fbo === RT.sceneFBO ? 'scene' : fbo === RT.mirrorFBO ? 'mirror' :
      fbo === RT.mirrorHalf?.fbo ? 'mirrorHalf' : fbo === RT.mistFBO ? 'mist' : fbo === RT.mistComposite ? 'mistComposite' :
      RT.bl.some(b => b.f === fbo) ? 'bloom' : 'other';
    const part = attachment => {
      const q = pname => gl.getFramebufferAttachmentParameter(gl.DRAW_FRAMEBUFFER, attachment, pname);
      if (q(gl.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE) === gl.NONE) return null;
      if (attachment === gl.DEPTH_ATTACHMENT) return 'depth' + q(gl.FRAMEBUFFER_ATTACHMENT_DEPTH_SIZE);
      return name(q(gl.FRAMEBUFFER_ATTACHMENT_COMPONENT_TYPE)).replace('UNSIGNED_NORMALIZED', 'unorm').toLowerCase() + q(gl.FRAMEBUFFER_ATTACHMENT_RED_SIZE) +
        (q(gl.FRAMEBUFFER_ATTACHMENT_ALPHA_SIZE) ? 'rgba' : 'rgb') + (q(gl.FRAMEBUFFER_ATTACHMENT_COLOR_ENCODING) === gl.SRGB ? '-srgb' : '');
    };
    const colours = [0, 1, 2, 3].map(i => gl.getParameter(gl.DRAW_BUFFER0 + i) === gl.NONE ? null : part(gl.COLOR_ATTACHMENT0 + i)).filter(Boolean);
    const depth = part(gl.DEPTH_ATTACHMENT), samples = gl.getParameter(gl.SAMPLES);
    return label + ' ' + (colours.join('+') || 'no colour') + (depth ? ' ' + depth : '') + (samples ? ' ×' + samples : '');
  }
  function stateText(gl) {
    const g = pname => gl.getParameter(pname), parts = [];
    if (g(gl.BLEND)) {
      const f = [gl.BLEND_SRC_RGB, gl.BLEND_DST_RGB, gl.BLEND_SRC_ALPHA, gl.BLEND_DST_ALPHA].map(x => ({0:'ZERO', 1:'ONE'})[g(x)] ?? name(g(x)));
      const e = [gl.BLEND_EQUATION_RGB, gl.BLEND_EQUATION_ALPHA].map(x => name(g(x)));
      parts.push('blend ' + (f[0] === f[2] && f[1] === f[3] ? f.slice(0, 2) : f).join(',') + (e.join() === 'FUNC_ADD,FUNC_ADD' ? '' : ' ' + e.join(',')));
    }
    parts.push(g(gl.DEPTH_TEST) ? 'depth ' + name(g(gl.DEPTH_FUNC)) + (g(gl.DEPTH_WRITEMASK) ? ' write' : '') : 'no depth');
    if (g(gl.CULL_FACE)) parts.push('cull ' + name(g(gl.CULL_FACE_MODE)));
    if (g(gl.FRONT_FACE) !== gl.CCW) parts.push('front CW');
    const mask = g(gl.COLOR_WRITEMASK);
    if (!mask.every(Boolean)) parts.push('mask ' + mask.map(on => +on).join(''));
    if (g(gl.POLYGON_OFFSET_FILL)) parts.push('offset ' + g(gl.POLYGON_OFFSET_FACTOR) + ',' + g(gl.POLYGON_OFFSET_UNITS));
    for (const flag of ['SCISSOR_TEST', 'STENCIL_TEST', 'SAMPLE_ALPHA_TO_COVERAGE', 'RASTERIZER_DISCARD']) if (g(gl[flag])) parts.push(flag.toLowerCase());
    return parts.join(' · ');
  }
  function layoutText(gl, record) {
    return record.attributes.map(a => {
      const q = pname => gl.getVertexAttrib(a.location, pname);
      if (!q(gl.VERTEX_ATTRIB_ARRAY_ENABLED)) return a.name + '@' + a.location + ' constant';
      return a.name + '@' + a.location + ' ' + name(q(gl.VERTEX_ATTRIB_ARRAY_TYPE)).toLowerCase() + 'x' + q(gl.VERTEX_ATTRIB_ARRAY_SIZE) +
        (q(gl.VERTEX_ATTRIB_ARRAY_NORMALIZED) ? ' norm' : '') + (q(gl.VERTEX_ATTRIB_ARRAY_INTEGER) ? ' int' : '') +
        ' stride' + q(gl.VERTEX_ATTRIB_ARRAY_STRIDE) + (q(gl.VERTEX_ATTRIB_ARRAY_DIVISOR) ? ' instance' : '');
    }).join('; ');
  }
  function samplerText(gl, p, record) {
    const active = gl.getParameter(gl.ACTIVE_TEXTURE), out = {};
    for (const s of record.samplers) {
      const unit = gl.getUniform(p, s.location), target = samplerTarget(s.type);
      gl.activeTexture(gl.TEXTURE0 + unit);
      const texture = gl.getParameter(binding[target]), m = texture && meta.get(texture);
      if (!texture) { out[s.name] = 'unbound'; continue; }
      const q = pname => name(gl.getTexParameter(target, pname)).toLowerCase();
      out[s.name] = (m ? m.format + ' ' + m.size + ' levels=' + m.levels : 'unknown') + ' min=' + q(gl.TEXTURE_MIN_FILTER) + ' mag=' + q(gl.TEXTURE_MAG_FILTER) +
        ' wrap=' + q(gl.TEXTURE_WRAP_S) + '/' + q(gl.TEXTURE_WRAP_T) + (gl.getTexParameter(target, gl.TEXTURE_COMPARE_MODE) !== gl.NONE ? ' compare=' + q(gl.TEXTURE_COMPARE_FUNC) : '');
    }
    gl.activeTexture(active);
    return out;
  }
  const callers = () => (new Error().stack ?? '').split('\n').slice(3).map(line => /at (?:\w+\.)*([\w$]+) /.exec(line)?.[1])
    .filter(f => f && !/^(drawFS|draw|wrap|render|record)$/.test(f)).slice(0, 3).join(' < ');
  const record = (gl, mode, indexed) => {
    const p = gl.getParameter(gl.CURRENT_PROGRAM), r = byProgram.get(p);
    if (!r) return;
    if (!r.uniforms) reflect(gl, p, r);
    const target = targetText(gl), state = stateText(gl), layout = layoutText(gl, r);
    const key = [target, state, layout, name(mode), indexed].join(' | ');
    const row = r.draws[key] ??= {target, state, layout, primitive:name(mode).toLowerCase() + (indexed ? ' indexed ' + indexed : ''), from:callers(), scenes:{}};
    if (!row.scenes[inv.scene]) row.samplers ??= samplerText(gl, p, r);
    row.scenes[inv.scene] = (row.scenes[inv.scene] ?? 0) + 1;
  };
  const indexType = (gl, type) => type === gl.UNSIGNED_INT ? 'u32' : type === gl.UNSIGNED_SHORT ? 'u16' : 'u8';
  wrap('drawArrays', (gl, a) => record(gl, a[0], ''));
  wrap('drawArraysInstanced', (gl, a) => record(gl, a[0], ''));
  wrap('drawElements', (gl, a) => record(gl, a[0], indexType(gl, a[2])));
  wrap('drawElementsInstanced', (gl, a) => record(gl, a[0], indexType(gl, a[2])));
  wrap('drawRangeElements', (gl, a) => record(gl, a[0], indexType(gl, a[4])));
  inv.collect = () => inv.records.map(r => ({...r, samplers:r.samplers?.map(s => s.name + ':' + s.type), attributes:r.attributes?.map(a => a.name + ':' + a.type + '@' + a.location)}));
}

const runs = [];
for (const scene of ['harbour', 'calm', 'storm', 'glacier', 'fishing', 'pine-camp', 'myth', 'black-pearl'])
  for (const quality of [1, .9, .7]) runs.push({scene, quality});
runs.push({scene:'storm', quality:1, night:true}, {scene:'calm', quality:1, night:true}, {scene:'harbour', quality:1, dock:true}, {scene:'harbour', quality:.7, dock:true});
const label = run => run.scene + (run.night ? '-night' : '') + (run.dock ? '-dock' : '') + '@' + ({1:'high', .9:'medium', .7:'low'})[run.quality];

async function capture(browser, run, frames, file) {
  const o = {width:1280, height:720, dpr:1, renderScale:1, quality:run.quality, file};
  const context = await browser.newContext({viewport:{width:o.width, height:o.height}, deviceScaleFactor:1});
  try {
    const page = await context.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.addInitScript(scenes.seedGame, scenes.captureSeed);
    await page.addInitScript(inventoryHooks);
    await page.goto(scenes.gameURL(o, run.scene, true), {timeout:120000});
    await page.waitForFunction(() => window.sailQA?.rendererReady, null, {timeout:180000});
    // The audio and landing steps of some scenes wait for a presented frame.
    await page.evaluate(() => sailQA.render());
    await scenes.configureScene(page, o, run.scene);
    if (run.dock) {
      await page.keyboard.press('b');
      await page.waitForFunction(() => document.getElementById('fleet').open);
    }
    await page.evaluate(async ({name, night, frames}) => {
      window.__inv.scene = name;
      if (night) { sailQA.Weather.hour = 23; sailQA.Weather.hourTgt = null; }
      for (let i = 0; i < 240; i++) { sailQA.step(1 / 30); if (i % 4 === 0) sailQA.render(); }
      const deadline = performance.now() + 40000;
      for (;;) {
        sailQA.render();
        if ((!sailQA.coastMaterials || sailQA.coastMaterials.ready) && !sailQA.pendingCoastalTiles.size && !sailQA.pendingScenery.size && !sailQA.pendingGroves.size) break;
        if (performance.now() > deadline) throw Error('Scene streaming did not settle');
        await new Promise(resolve => setTimeout(resolve, 30));
      }
      for (let i = 0; i < frames; i++) { sailQA.step(1 / 30); sailQA.render(); await new Promise(resolve => setTimeout(resolve, 20)); }
    }, {name:label(run), night:!!run.night, frames});
    if (errors.length) throw Error(label(run) + ': ' + errors[0]);
    return {records:await page.evaluate(() => window.__inv.collect()),
      renderer:await page.evaluate(() => { const gl = sailQA.gl, i = gl.getExtension('WEBGL_debug_renderer_info'); return i ? gl.getParameter(i.UNMASKED_RENDERER_WEBGL) : null; })};
  } finally { await context.close(); }
}

(async () => {
  const args = Object.fromEntries(process.argv.slice(2).map(a => /^--([^=]+)=(.+)$/.exec(a).slice(1)));
  const selected = args.only ? runs.filter(run => args.only.split(',').includes(label(run))) : runs, frames = Number(args.frames ?? 24);
  const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
  const merged = new Map(), file = baselineGameUnminified(), glslDir = path.join(root, 'output/webgpu/glsl');
  let renderer;
  const failed = [];
  const lock = require('../gpu-lock.cjs').acquireGpuLock('webgpu inventory');
  const browser = await launchBrowser({args:defaultBrowserArgs()});
  try {
    for (const run of selected) {
      const started = Date.now();
      let result;
      try { result = await capture(browser, run, frames, file); }
      catch (error) { failed.push(label(run) + ': ' + String(error.message).split('\n')[0]); console.log('FAILED ' + failed.at(-1)); lock.touch(); continue; }
      renderer = result.renderer; lock.touch();
      for (const r of result.records) {
        const key = [r.name ?? 'three', hash(r.vert), hash(r.frag)].join(':');
        const entry = merged.get(key) ?? merged.set(key, {name:r.name, source:r.name ? 'program()' : 'three', vert:r.vert, frag:r.frag,
          hash:{vert:hash(r.vert), frag:hash(r.frag)}, bytes:{vert:r.vert.length, frag:r.frag.length}, linkedIn:[], draws:{}}).get(key);
        entry.linkedIn.push(label(run));
        for (const field of ['uniforms', 'samplers', 'attributes', 'blocks']) if (r[field]) entry[field] = r[field];
        for (const [drawKey, row] of Object.entries(r.draws)) {
          const kept = entry.draws[drawKey] ??= {...row, scenes:{}};
          for (const [scene, count] of Object.entries(row.scenes)) kept.scenes[scene === 'startup' ? 'startup' : scene] = count;
        }
      }
      console.log(`${label(run)}: ${result.records.length} programs, ${((Date.now() - started) / 1000).toFixed(0)} s`);
    }
  } finally { await browser.close(); lock.release(); }
  fs.rmSync(glslDir, {recursive:true, force:true}); fs.mkdirSync(glslDir, {recursive:true});
  const programs = [...merged.values()].sort((a, b) => (a.name ?? '~').localeCompare(b.name ?? '~') || a.hash.frag.localeCompare(b.hash.frag));
  const seen = {}, completed = selected.length - failed.length;
  for (const p of programs) {
    const base = (p.name ?? 'three').replace(/[^\w]+/g, '-'), n = seen[base] = (seen[base] ?? 0) + 1;
    p.id = n === 1 ? base : base + '-' + n;
  }
  for (const p of programs) {
    fs.writeFileSync(path.join(glslDir, p.id + '.vert'), p.vert); fs.writeFileSync(path.join(glslDir, p.id + '.frag'), p.frag);
    p.pointSprite = /gl_PointSize|gl_PointCoord/.test(p.vert + p.frag);
    p.linkedIn = p.linkedIn.length === completed ? 'every run' : p.linkedIn;
    p.draws = Object.values(p.draws).map(row => ({...row, scenes:Object.keys(row.scenes).length >= completed ? 'every run' : Object.keys(row.scenes)}));
    delete p.vert; delete p.frag;
  }
  const manifest = {baseline:BASELINE, renderer, runs:selected.map(label).filter(name => !failed.some(f => f.startsWith(name + ':'))), failedRuns:failed, framesPerRun:frames,
    programs:programs.map(({id, name, source, ...rest}) => ({id, name, source, ...rest}))};
  if (!args.only) {
    fs.mkdirSync(path.join(root, 'docs/webgpu'), {recursive:true});
    fs.writeFileSync(path.join(root, 'docs/webgpu/shader-inventory.json'), JSON.stringify(manifest, null, 1) + '\n');
  }
  fs.writeFileSync(path.join(glslDir, 'inventory.json'), JSON.stringify(manifest, null, 1));
  console.log(`${programs.length} programs (${programs.filter(p => p.draws.length).length} drawn), ${programs.filter(p => p.pointSprite).length} point sprites → ${glslDir}`);
  if (failed.length) process.exitCode = 1;
})().catch(error => { console.error(error); process.exit(1); });
