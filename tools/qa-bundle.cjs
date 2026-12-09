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

// esbuild's synchronous API takes no plugins, so bundle a copy of the sources
// with each module's probes appended. The copy sits inside the repository so
// package imports resolve as usual.
module.exports = function bundleDiagnostics(root, options) {
  fs.mkdirSync(path.join(root, 'output'), {recursive:true});
  const copy = fs.mkdtempSync(path.join(root, 'output', 'probes-'));
  try {
    fs.cpSync(path.join(root, 'src'), path.join(copy, 'src'), {recursive:true});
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
      'import "./src/game-entry.js";',
      'import {RenderPassProfiler} from ' + JSON.stringify(path.join(root, 'tools/runtime/render-pass-profiler.mjs')) + ';',
      ...modules.map((file, i) => 'import {browserProbeBindings as probe' + i + '} from "./src/' + file + '";'),
      'const diagnostics=Object.create(null);',
      'Object.defineProperty(diagnostics,"RenderPassProfiler",{value:RenderPassProfiler});',
      ...modules.map((_, i) => 'Object.defineProperties(diagnostics,probe' + i + ');'),
      'Object.defineProperty(window,"sailQA",{value:Object.freeze(diagnostics)});'
    ].join('\n');
    const {entryPoints, ...shared} = options;
    const result = buildSync({
      ...shared, absWorkingDir:copy,
      stdin:{contents:entry, resolveDir:copy, sourcefile:'browser-probes.js'}
    });
    if (Object.values(result.metafile.outputs).some(output => output.imports.length)) {
      throw Error('The browser probe build must be self-contained');
    }
    return {code:probeMarker+'\n'+result.outputFiles[0].text, sources:Object.keys(result.metafile.inputs)};
  } finally { fs.rmSync(copy, {recursive:true, force:true}); }
};

module.exports.probeMarker = probeMarker;
