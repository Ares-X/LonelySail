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
    'import {createCapeHalfRoom,capeHalfRoomCollector} from "./src/render/cape-half-room-native.js";',
    'import {installCapeShore} from '+JSON.stringify(path.join(__dirname,'cape-shore-preview.mjs'))+';',
    'import {installCapePainter} from '+JSON.stringify(path.join(__dirname,'cape-visual/present.mjs'))+';',
    ...modules.map((file, i) => 'import {browserProbeBindings as probe' + i + '} from "./src/' + file + '";'),
    'const diagnostics=Object.create(null);',
    ...modules.map((_, i) => 'Object.defineProperties(diagnostics,probe' + i + ');'),
    'const capeShore = installCapeShore(diagnostics);',
    'if (capeShore) { capeShore.bindNative(createCapeHalfRoom,capeHalfRoomCollector); Object.defineProperty(diagnostics,"capeShore",{value:capeShore}); const capeArt=installCapePainter(diagnostics,capeShore); if (capeArt) Object.defineProperty(diagnostics,"capeArt",{value:capeArt}); }',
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
