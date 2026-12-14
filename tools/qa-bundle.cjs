'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const bindings = require('./qa-bindings.cjs');
const probeMarker = '/*! LonelySail browser probes v1 */';

// These probes temporarily replace the actual frame, fishing and streaming callbacks.
const writable = new Set([
  'advanceFrame', 'bindCampGround', 'courseTo', 'drawHarbourPass', 'islHeightJ', 'needleSurveyMesh',
  'pickFeedingFish', 'polarSceneryView', 'presentVoyage', 'render', 'running', 'showDockModels',
  'simulateVoyage', 'underway', 'updateBoat', 'wildlifeFrameTime'
]);

// Bundles bundle-game.cjs's copy of the sources with each module's probes appended.
module.exports = function bundleDiagnostics(copy, options) {
  // Observe the actual submission in the diagnostic copy. WebGPU native method
  // wrappers may miss it on Safari, and the release renderer needs no hook.
  const probeEdits = {
    'gpu-webgpu.js': [
      ['function beginCommands() {', 'let qaSubmitLabels;\nfunction beginCommands() {\n  qaSubmitLabels = window.gpuLossProbe?.beginSubmission(device);'],
      ['return encoder.beginRenderPass({label, ...descriptor});', 'qaSubmitLabels?.push(label ?? null);\n  return encoder.beginRenderPass({label, ...descriptor});'],
      ['device.queue.submit([encoder.finish()]);', 'device.queue.submit([encoder.finish()]);\n  window.gpuLossProbe?.recordSubmit(device, qaSubmitLabels);']
    ],
    'static-targets.js': [
      ["import { COLOR_FORMAT, DEPTH_FORMAT } from './context.js';", "import { COLOR_FORMAT, DEPTH_FORMAT, device } from './context.js';"],
      ["waveDetail=bakeSurfaceTexture(waveDetailProgram,'rgba16float','海浪频谱');\n  submitCommands();",
        "waveDetail=bakeSurfaceTexture(waveDetailProgram,'rgba16float','海浪频谱');\n  submitCommands();\n  return window.gpuLossProbe?.observeOceanBake(device);"],
      ['function initializeStaticTargets(){',
        'function qaAfterFirstFence(work, skip) {\n  const fence = window.gpuLossProbe?.startupFence();\n  return fence ? fence.then(ok => ok ? work() : skip?.()) : work();\n}\nfunction initializeStaticTargets(onGatedReady){\n  return createStaticTargets(targets=>{'],
      ['pineShadowTex,pineShadowFBO}=createStaticTargets());\n}', 'pineShadowTex,pineShadowFBO}=targets);\n    if (window.gpuLossProbe?.startupFence()) onGatedReady?.();\n  });\n}'],
      ['function createStaticTargets(){', 'function createStaticTargets(install){'],
      ['  const [shadowFBO, worksFBO]=shadowLayers;', '  return qaAfterFirstFence(() => {\n  const [shadowFBO, worksFBO]=shadowLayers;'],
      ['  return {cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,worksFBO,showerLight,showerDepth,showerFBO,\n    reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO};',
        '  return install({cloudNoise,coastMaterials,shoreSurvey,shadowTex,shadowFBO,worksFBO,showerLight,showerDepth,showerFBO,\n    reflectionTex,reflectionFBO,pineShadowTex,pineShadowFBO});\n  });'],
      ['.then(upload);', '.then(bitmaps=>qaAfterFirstFence(()=>upload(bitmaps), ()=>bitmaps.forEach(bitmap=>bitmap.close())));']
    ],
    'startup.js': [
      ['  bakeOceanTextures();', '  return bakeOceanTextures();'],
      ['    finishStartupPrograms();\n    pipelinesReady=true;\n    onReady();', [
        '    const bakeFence=finishStartupPrograms();',
        '    const ready=()=>{',
        '      if (runtimeHalted) return;',
        '      pipelinesReady=true;',
        '      onReady();',
        '    };',
        '    const firstFrame=bakeFence ? bakeFence.then(ok=>{ if (ok) ready(); }) : ready();'
      ].join('\n')],
      ['      if (!runtimeHalted) console.error(error);\n    });\n  }).catch(error=>{',
        '      if (!runtimeHalted) console.error(error);\n    });\n    return firstFrame;\n  }).catch(error=>{']
    ],
    '../startup/voyage.js': [
      ['  initializeStaticTargets();\n  watchGraphicsRecovery();', [
        '  window.gpuLossProbe?.enableStartupFence();',
        '  const staticReady=initializeStaticTargets(()=>{',
        "    if (bootRoot.dataset.boot==='loading') continueVoyageStartup(modelsReady);",
        '  });',
        '  watchGraphicsRecovery();',
        '  if (staticReady instanceof Promise) {',
        '    staticReady.catch(error=>window.LoneSailCover.startupError({error}));',
        '  } else continueVoyageStartup(modelsReady);',
        '}',
        'function continueVoyageStartup(modelsReady) {'
      ].join('\n')]
    ],
    '../world/coastlines.js': [
      ['  function slice(deadline){', [
        '  function slice(deadline){',
        '    const fence=window.gpuLossProbe?.blockedStartupFence();',
        '    if (fence) {',
        '      fence.then(ok=>{ coastWorkScheduled=false; if (ok) scheduleCoastWork(); });',
        '      return;',
        '    }'
      ].join('\n')]
    ],
    'targets.js': [
      ['function resize() {', "const qaSmallStartupTarget = new URLSearchParams(location.search).get('labtarget')==='485x844';\nfunction resize() {"],
      ['  const w=Math.max(16,Math.floor(width*scale)), h=Math.max(16,Math.floor(height*scale));',
        '  let w=Math.max(16,Math.floor(width*scale)), h=Math.max(16,Math.floor(height*scale));\n'+
        '  if (qaSmallStartupTarget && !recoveringGraphics && w===570 && h===993) { w=485; h=844; }']
    ]
  };
  for (const [name, edits] of Object.entries(probeEdits)) {
    const file = path.join(copy, 'src/render', name);
    let source = fs.readFileSync(file, 'utf8');
    for (const [line, replacement] of edits) {
      const at = source.indexOf(line);
      if (at < 0 || at !== source.lastIndexOf(line)) throw Error('Expected a single QA probe site for '+line);
      source = source.replace(line, replacement);
    }
    fs.writeFileSync(file, source);
  }

  require('./qa-colour.cjs')(copy);
  const modules = Object.keys(bindings);
  for (const file of modules) {
    const names = bindings[file].split(' ');
    const checkedExports = names.map(symbol => symbol + ' as probe_' + symbol).join(',');
    const descriptors = names.map(symbol =>
      symbol + ':{get:()=>' + symbol + (writable.has(symbol) ? ',set:value=>{' + symbol + '=value;}' : '') + '}'
    );
    fs.appendFileSync(path.join(copy, 'src', file),
      '\nexport const browserProbeBindings = {' + descriptors.join(',') + '};\nexport {' + checkedExports + '};');
  }
  const entry = [
    'import "./src/story/preview.js";', // before the game boots and starts the story runner
    'import "./src/game-entry.js";',
    ...modules.map((file, i) => 'import {browserProbeBindings as probe' + i + '} from "./src/' + file + '";'),
    'const diagnostics=Object.create(null);',
    ...modules.map((_, i) => 'Object.defineProperties(diagnostics,probe' + i + ');'),
    'Object.defineProperty(window,"sailQA",{value:Object.freeze(diagnostics)});'
  ].join('\n');
  const {entryPoints, ...shared} = options;
  const result = buildSync({...shared, stdin:{contents:entry, resolveDir:copy, sourcefile:'browser-probes.js'}});
  if (Object.values(result.metafile.outputs).some(output => output.imports.length)) {
    throw Error('The browser probe build must be self-contained');
  }
  return {code:probeMarker+'\n'+result.outputFiles[0].text, sources:Object.keys(result.metafile.inputs)};
};

module.exports.probeMarker = probeMarker;
