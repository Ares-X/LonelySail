'use strict';

// Writes docs/webgpu/checkpoint/shader-check.html: one self-contained page that takes every translated WGSL
// module through createShaderModule and every program through createRenderPipelineAsync, and prints the
// result as plain text to paste back. It exists for browsers that cannot be run here (Safari): a module that
// compiles is not a pipeline that builds, and the page shows what each browser rejects with.
//   node tools/webgpu/diagnose.cjs [--run]     --run opens the page in headless Chrome and prints its text
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('../browser.cjs');
const {webgpuArgs} = require('./run.cjs');

const root = path.resolve(__dirname, '../..');
const wgslDir = path.join(root, 'src/shaders/wgsl');
const outFile = path.join(root, 'docs/webgpu/checkpoint/shader-check.html');

// index.js imports each module under a name and maps program ids to {vert, frag} names.
function readPrograms() {
  const index = fs.readFileSync(path.join(wgslDir, 'index.js'), 'utf8');
  const files = Object.fromEntries([...index.matchAll(/^import (\w+) from '\.\/(.+)';$/gm)].map(m => [m[1], m[2]]));
  const modules = {};
  for (const file of Object.values(files)) modules[file] = fs.readFileSync(path.join(wgslDir, file), 'utf8');
  const programs = [...index.matchAll(/"([\w-]+)": \{vert:(\w+), frag:(\w+)\}/g)].map(m => ({id:m[1], vert:files[m[2]], frag:files[m[3]]}));
  return {modules, programs};
}

// Runs in the page. Everything it needs is in `data`.
function checkPage(data) {
  const output = document.getElementById('out');
  const print = (...lines) => { output.textContent += lines.join('\n') + '\n'; };
  const formats = {f32:'float32', i32:'sint32', u32:'uint32'};
  const attributeFormat = type => {
    const [, vec, scalar] = /^(?:vec([234])<)?([fiu]32)>?$/.exec(type);
    return formats[scalar] + (vec ? 'x' + vec : '');
  };
  // The vertex entry point's @location inputs, the fragment's @location outputs.
  const entry = source => /^fn main\(([^\n]*)\)( -> ([^\n{]*))? \{$/m.exec(source);
  const vertexBuffers = source => [...entry(source)[1].matchAll(/@location\((\d+)\) \w+: ([\w<>]+)/g)].map(m =>
    ({arrayStride:4 * (/vec(\d)/.exec(m[2])?.[1] ?? 1), attributes:[{shaderLocation:+m[1], offset:0, format:attributeFormat(m[2])}]}));
  const fragmentOutputs = source => [...(entry(source)[3] ?? '').matchAll(/@location\((\d+)\)/g)].length;
  const problem = (label, error) => `${label}: ${error.name ?? typeof error}: ${error.message}`;
  const text = value => (value === undefined ? 'undefined' : value === null ? 'null' : typeof value === 'string' ? JSON.stringify(value) : String(value));

  async function inspect(device, id, code) {
    device.pushErrorScope('validation');
    const module = device.createShaderModule({label:id, code});
    const scope = await device.popErrorScope();
    const errors = (await module.getCompilationInfo()).messages.filter(m => m.type === 'error');
    const lines = code.split('\n');
    return {module, errors, scope, report:errors.flatMap(m => [`    ${m.lineNum}:${m.linePos} ${m.message.split('\n')[0]}`, `        ${lines[m.lineNum - 1]}`])};
  }
  async function pipeline(device, label, vert, frag, format, depth) {
    const descriptor = {label, layout:'auto', vertex:{module:vert.module, entryPoint:'main', buffers:vertexBuffers(vert.code)},
      fragment:{module:frag.module, entryPoint:'main', targets:Array.from({length:fragmentOutputs(frag.code)}, () => ({format}))},
      primitive:{topology:'triangle-list', frontFace:'cw'}, multisample:{count:1}};
    if (depth) descriptor.depthStencil = {format:'depth24plus', depthWriteEnabled:true, depthCompare:'always'};
    device.pushErrorScope('validation');
    try { await device.createRenderPipelineAsync(descriptor); return {ok:true, scope:await device.popErrorScope()}; }
    catch (error) { return {ok:false, error, scope:await device.popErrorScope()}; }
  }

  return (async () => {
    print('LoneSail shader check', 'user agent: ' + navigator.userAgent, 'page: ' + location.protocol);
    if (!navigator.gpu) { print('navigator.gpu: missing'); return; }
    // The language-feature set is itself something this page reports, so it is read defensively.
    print('wgslLanguageFeatures: ' + ('wgslLanguageFeatures' in navigator.gpu ? [...navigator.gpu.wgslLanguageFeatures].sort().join(', ') || '(none)' : '(property missing)'));
    const adapter = await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
    if (!adapter) { print('adapter: none'); return; }
    print('adapter features: ' + [...adapter.features].sort().join(', '));
    const limits = ['maxUniformBufferBindingSize', 'minUniformBufferOffsetAlignment', 'maxTextureDimension2D', 'maxColorAttachments',
      'maxBindingsPerBindGroup', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage'];
    print('adapter limits: ' + limits.map(name => `${name}=${adapter.limits[name]}`).join(' '));
    const canvasFormat = navigator.gpu.getPreferredCanvasFormat();
    print('preferred canvas format: ' + canvasFormat);
    const device = await adapter.requestDevice();
    print('device created: yes', '');

    const compiled = {};
    let modulesOk = 0, modulesFailed = 0, pipelinesOk = 0, pipelinesFailed = 0;
    print('== modules ==');
    for (const [file, code] of Object.entries(data.modules)) {
      const result = compiled[file] = {...(await inspect(device, file, code)), code};
      if (result.errors.length || result.scope) { modulesFailed++; print(`${file}: FAILED`, ...result.report, ...(result.scope ? ['    error scope: ' + result.scope.message] : [])); }
      else { modulesOk++; print(`${file}: OK`); }
    }
    print('', '== pipelines (layout auto, one float buffer per vertex input, rgba16float targets, canvas format for comp, a depth target when the fragment writes depth or no colour) ==');
    for (const program of data.programs) {
      const result = await pipeline(device, program.id, compiled[program.vert], compiled[program.frag], program.id === 'comp' ? canvasFormat : 'rgba16float', /frag_depth/.test(compiled[program.frag].code) || !fragmentOutputs(compiled[program.frag].code));
      if (result.ok && !result.scope) { pipelinesOk++; print(`${program.id}: OK`); continue; }
      pipelinesFailed++;
      print(`${program.id}: FAILED`, '    ' + (result.error ? problem('rejected with', result.error) : 'resolved, but error scope reported'),
        ...(result.scope ? ['    error scope: ' + result.scope.message] : []));
    }

    print('', '== control: this module and pipeline are broken on purpose ==');
    const broken = await inspect(device, 'control', '@fragment fn main() -> @location(0) vec4<f32> { return vec4<f32>(1.0) + true; }');
    print('module error scope: ' + (broken.scope ? text(broken.scope.message) : 'none'), 'module compilation errors: ' + broken.errors.length);
    const vertex = await inspect(device, 'control vertex', data.modules[data.programs[0].vert]);
    device.pushErrorScope('validation');
    try {
      await device.createRenderPipelineAsync({label:'control', layout:'auto', vertex:{module:vertex.module, entryPoint:'main'}, fragment:{module:broken.module, entryPoint:'main', targets:[{format:'rgba16float'}]}});
      print('pipeline: resolved (unexpected)');
    } catch (error) {
      print('pipeline rejected with:', '    typeof: ' + typeof error, '    constructor: ' + error?.constructor?.name, '    name: ' + text(error?.name),
        '    message: ' + text(error?.message), '    reason: ' + text(error?.reason), '    stack: ' + text(error?.stack), '    String(error): ' + text(String(error)),
        '    instanceof Error: ' + (error instanceof Error));
    }
    const scope = await device.popErrorScope();
    print('pipeline error scope: ' + (scope ? text(scope.message) : 'none'));

    print('', `summary: ${modulesOk} modules OK / ${modulesFailed} failed, ${pipelinesOk} pipelines OK / ${pipelinesFailed} failed`);
  })();
}

function render() {
  const data = JSON.stringify(readPrograms()).replace(/</g, '\\u003c');
  return `<!doctype html>
<meta charset="utf-8">
<title>孤帆 着色器检查</title>
<style>body{font:14px/1.5 Menlo,monospace;margin:16px}pre{white-space:pre-wrap;word-break:break-all;user-select:all}</style>
<p>孤帆 WebGPU 着色器检查。运行完毕后，全选下面的文字，复制发回。</p>
<pre id="out">正在检查…
</pre>
<script>
const data = ${data};
document.getElementById('out').textContent = '';
(${checkPage.toString()})(data).catch(error => { document.getElementById('out').textContent += 'page error: ' + (error && error.stack || error) + '\\n'; })
  .finally(() => { document.body.dataset.done = ''; });
</script>
`;
}

async function main() {
  fs.writeFileSync(outFile, render());
  console.log(`${path.relative(root, outFile)}: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`);
  if (!process.argv.includes('--run')) return;
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(pathToFileURL(outFile).href);
    await page.waitForFunction(() => 'done' in document.body.dataset, null, {timeout:120000});
    console.log(await page.locator('#out').innerText());
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
