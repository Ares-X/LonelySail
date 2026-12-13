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
module.exports = function bundleDiagnostics(copy, options, diagnostics) {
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
  const lab = diagnostics === 'story-lab';
  if (lab) {
    fs.cpSync(path.join(__dirname,'story-lab'),path.join(copy,'tools/story-lab'),{recursive:true});
    // The TS runner's public barrel imports React. Resolve its headless modules from this copy too.
    const runner = 'node_modules/yarn-spinner-runner-ts/dist';
    fs.cpSync(path.resolve(__dirname,'..',runner),path.join(copy,runner),{recursive:true});
    const license=fs.readFileSync(path.resolve(__dirname,'../node_modules/@storylet-studio/runtime/LICENSE'),'utf8');
    options.banner.js+='\n/*! @storylet-studio/runtime & dependencies, yarn-spinner-runner-ts (MIT)\n'+license+'*/';
    const keys = path.join(copy,'src/storage/keys.js');
    fs.writeFileSync(keys,fs.readFileSync(keys,'utf8').replace('return slotPrefix(voyageSlot);',
      "return 'story-lab.' + QS.get('engine') + '.' + QS.get('act') + (QS.has('cue') ? '.preview.' + QS.get('cue') : '') + '.';"));
  }
  const entry = [
    ...(lab ? ['import "./tools/story-lab/lab.js";'] : []),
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
