'use strict';

// Writes output/webgpu/shader-check.html: one self-contained page that takes every translated WGSL
// module through createShaderModule and every program through createRenderPipelineAsync, and prints the
// result as plain text to paste back. It exists for browsers that cannot be run here (Safari): a module that
// compiles is not a pipeline that builds, and the page shows what each browser rejects with.
//   node tools/webgpu/diagnose.cjs [--run]     --run opens the page in headless Chrome and prints its text
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('../browser.cjs');
const {webgpuArgs} = require('./run.cjs');
const {shippedPrograms} = require('../wgsl-sources.cjs');

const root = path.resolve(__dirname, '../..');
const wgslDir = path.join(root, 'src/shaders/wgsl');
const outFile = path.join(root, 'output/webgpu/shader-check.html');

// The modules and programs as the game ships them (minified), so the page checks what a player's browser compiles.
function readPrograms() {
  const {modules, programs} = shippedPrograms(wgslDir);
  return {modules, programs:programs.map(({id, vert, frag}) => ({id, vert, frag}))};
}

// Runs in the page. Everything it needs is in `data`.
async function checkPage(data) {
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
    let error;
    try { await device.createRenderPipelineAsync(descriptor); }
    catch (cause) { error = cause; }
    // Pop exactly once. A rejected pop is an interruption, not a pipeline verdict.
    const scope = await device.popErrorScope();
    if (error && !['validation', 'internal'].includes(error.reason)) throw error;
    return {ok:!error, error, scope};
  }

  const modules = [], pipelines = [];
  // Leave completed IDs readable while a driver call is pending. The page only replaces
  // this progress record with a terminal verdict when the run actually finishes.
  globalThis.shaderCheckResult = {status:'incomplete', modules, pipelines};
  let controlPassed = false;
  async function checkDevice(device, canvasFormat) {
    const compiled = {};
    print('== modules ==');
    for (const [file, code] of Object.entries(data.modules)) {
      const result = compiled[file] = {...(await inspect(device, file, code)), code};
      const ok = !result.errors.length && !result.scope;
      modules.push([file, ok]);
      if (ok) print(`${file}: OK`);
      else print(`${file}: FAILED`, ...result.report, ...(result.scope ? ['    error scope: ' + result.scope.message] : []));
    }
    print('', '== pipelines (layout auto, one float buffer per vertex input, rgba16float targets, canvas format for comp, a depth target when the fragment writes depth or no colour) ==');
    for (const program of data.programs) {
      const result = await pipeline(device, program.id, compiled[program.vert], compiled[program.frag], program.id === 'comp' ? canvasFormat : 'rgba16float', /frag_depth/.test(compiled[program.frag].code) || !fragmentOutputs(compiled[program.frag].code));
      const ok = result.ok && !result.scope;
      pipelines.push([program.id, ok]);
      if (ok) { print(`${program.id}: OK`); continue; }
      print(`${program.id}: FAILED`, '    ' + (result.error ? problem('rejected with', result.error) : 'resolved, but error scope reported'),
        ...(result.scope ? ['    error scope: ' + result.scope.message] : []));
    }

    print('', '== control: this module and pipeline are broken on purpose ==');
    const badFragment = '@fragment\nfn main() -> @location(0) vec4<f32> {\nreturn vec4<f32>(1.0) + true;\n}';
    // A vertex with no attributes makes the malformed fragment the only deliberate fault.
    const controlVertex = '@vertex\nfn main() -> @builtin(position) vec4<f32> {\nreturn vec4<f32>(0.0, 0.0, 0.0, 1.0);\n}';
    const broken = await inspect(device, 'control', badFragment);
    print('module error scope: ' + (broken.scope ? text(broken.scope.message) : 'none'), 'module compilation errors: ' + broken.errors.length);
    const vertex = await inspect(device, 'control vertex', controlVertex);
    const result = await pipeline(device, 'control', {...vertex, code:controlVertex}, {...broken, code:badFragment}, 'rgba16float', false);
    if (result.ok) print('pipeline: resolved (unexpected)');
    else {
      const {error} = result;
      print('pipeline rejected with:', '    typeof: ' + typeof error, '    constructor: ' + error.constructor?.name, '    name: ' + text(error.name),
        '    message: ' + text(error.message), '    reason: ' + text(error.reason), '    stack: ' + text(error.stack),
        '    String(error): ' + text(String(error)), '    instanceof Error: ' + (error instanceof Error));
    }
    print('pipeline error scope: ' + (result.scope ? text(result.scope.message) : 'none'));
    controlPassed = !vertex.errors.length && !vertex.scope && broken.errors.length > 0 && result.error?.reason === 'validation';
    if (!controlPassed) print('negative control failed: expected a compiler error and a validation rejection for the invalid fragment');
  }

  let status = 'incomplete';
  try {
    print('LoneSail shader check', 'user agent: ' + navigator.userAgent, 'page: ' + location.protocol);
    const gpu = navigator.gpu;
    if (!gpu) print('navigator.gpu: missing');
    else {
      // The language-feature set is itself something this page reports, so it is read defensively.
      print('wgslLanguageFeatures: ' + ('wgslLanguageFeatures' in gpu ? [...gpu.wgslLanguageFeatures].sort().join(', ') || '(none)' : '(property missing)'));
    }
    const adapter = gpu && await gpu.requestAdapter({powerPreference:'high-performance'});
    if (!adapter) {
      if (gpu) print('adapter: none');
      status = 'unavailable';
    } else {
      print('adapter features: ' + [...adapter.features].sort().join(', '));
      const limits = ['maxUniformBufferBindingSize', 'minUniformBufferOffsetAlignment', 'maxTextureDimension2D', 'maxColorAttachments',
        'maxBindingsPerBindGroup', 'maxSampledTexturesPerShaderStage', 'maxSamplersPerShaderStage'];
      print('adapter limits: ' + limits.map(name => `${name}=${adapter.limits[name]}`).join(' '));
      const canvasFormat = gpu.getPreferredCanvasFormat();
      print('preferred canvas format: ' + canvasFormat);
      const device = await adapter.requestDevice();
      print('device created: yes', '');
      const lost = device.lost.then(info => { throw new Error(`WebGPU device lost (${info.reason}): ${info.message}`); });
      // An outstanding driver call need not reject when a device disappears.
      await Promise.race([lost, checkDevice(device, canvasFormat)]);
      status = 'complete';
    }
  } catch (error) {
    print('page error: ' + (error.stack || error));
  }

  const modulesOk = modules.filter(([, ok]) => ok).length, pipelinesOk = pipelines.filter(([, ok]) => ok).length;
  const unchecked = (ids, finished) => {
    const checked = new Set(finished.map(([id]) => id));
    return ids.filter(id => !checked.has(id));
  };
  const missingModules = unchecked(Object.keys(data.modules), modules), missingPipelines = unchecked(data.programs.map(({id}) => id), pipelines);
  print('', `${status === 'complete' ? 'summary' : 'partial summary'}: ${modulesOk} modules OK / ${modules.length - modulesOk} failed, ${pipelinesOk} pipelines OK / ${pipelines.length - pipelinesOk} failed`);
  if (missingModules.length) print('unchecked modules: ' + missingModules.join(', '));
  if (missingPipelines.length) print('unchecked pipelines: ' + missingPipelines.join(', '));
  // Snapshot the results: a driver promise may settle after the loss was recorded.
  return {status, modules:modules.slice(), pipelines:pipelines.slice(), controlPassed};
}

function render(programs) {
  const data = JSON.stringify(programs).replace(/</g, '\\u003c');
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
(${checkPage.toString()})(data).then(result => { globalThis.shaderCheckResult = result; }).catch(error => { document.getElementById('out').textContent += 'page error: ' + (error && error.stack || error) + '\\n'; })
  .finally(() => { document.body.dataset.done = ''; });
</script>
`;
}

async function main() {
  fs.mkdirSync(path.dirname(outFile), {recursive: true});
  const programs = readPrograms();
  fs.writeFileSync(outFile, render(programs));
  console.log(`${path.relative(root, outFile)}: ${(fs.statSync(outFile).size / 1024).toFixed(0)} KB`);
  if (!process.argv.includes('--run')) return;
  const browser = await launchBrowser({args:webgpuArgs()});
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(pathToFileURL(outFile).href);
    let finished = true, result;
    try { await page.waitForFunction(() => 'done' in document.body.dataset, null, {timeout:120000}); }
    catch (error) {
      finished = false;
      console.error('shader diagnostic did not reach a terminal state: ' + error.message);
    }
    let timer;
    try {
      // A tab that stopped answering the 120-second diagnostic wait might not answer
      // evaluate either. Let this short final read fail closed instead of hanging the CLI.
      const snapshot = await Promise.race([
        page.evaluate(() => ({
          output:document.getElementById('out').textContent,
          result:globalThis.shaderCheckResult
        })),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('snapshot timed out')), 3000);
        })
      ]);
      console.log(snapshot.output);
      result = snapshot.result;
    } catch (error) {
      console.error('could not retrieve shader diagnostic results: ' + error.message);
    } finally {
      clearTimeout(timer);
    }
    if (finished && result?.status === 'unavailable') { process.exitCode = 3; return; }
    const modules = result?.modules ?? [], pipelines = result?.pipelines ?? [];
    const expectedModules = Object.keys(programs.modules), expectedPipelines = programs.programs.map(({id}) => id);
    const sameChecks = (checks, ids) => checks.length === ids.length && checks.every(([id], i) => id === ids[i]);
    if (!finished || result?.status !== 'complete' || !sameChecks(modules, expectedModules) || !sameChecks(pipelines, expectedPipelines)) {
      const unreported = (ids, checks) => ids.filter(id => !checks.some(([check]) => check === id)).join(', ') || '(none)';
      const qualifier = result ? 'unchecked' : 'unconfirmed';
      console.error(`shader checks incomplete; ${qualifier} modules: ` + unreported(expectedModules, modules));
      console.error(`${qualifier} pipelines: ` + unreported(expectedPipelines, pipelines));
      process.exitCode = 2;
    } else if ([...modules, ...pipelines].some(([, ok]) => !ok)) process.exitCode = 1;
    else if (!result.controlPassed) process.exitCode = 4;
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
