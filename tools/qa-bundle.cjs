'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const bindings = require('./qa-bindings.cjs');
const probeMarker = '/*! LonelySail browser probes v1 */';

// These probes temporarily replace the actual frame, fishing and streaming callbacks.
const writable = new Set([
  'advanceFrame', 'bindCampGround', 'courseTo', 'drawHarbourPass', 'islHeightJ', 'needleSurveyMesh',
  'pickFeedingFish', 'polarSceneryView', 'presentVoyage', 'render', 'running', 'showDockModels',
  'simulateVoyage', 'underway', 'updateBoat', 'wildlifeFrameTime'
]);

async function compile(options) {
  const sourceDir = path.join(options.absWorkingDir, 'src');
  const definition = 'export const browserProbeBindings = ';
  const modules = Object.keys(bindings);
  const imports = modules.map((file, i) =>
    'import {browserProbeBindings as probe' + i + '} from "./src/' + file + '";');
  const entry = [
    'import "./src/game-entry.js";',
    'import {RenderPassProfiler} from "./tools/runtime/render-pass-profiler.mjs";',
    ...imports,
    'const diagnostics=Object.create(null);',
    'Object.defineProperty(diagnostics,"RenderPassProfiler",{value:RenderPassProfiler});',
    ...modules.map((_, i) => 'Object.defineProperties(diagnostics,probe' + i + ');'),
    'Object.defineProperty(window,"sailQA",{value:Object.freeze(diagnostics)});'
  ].join('\n');

  const probes = {
    name:'lonelysail-browser-probes',
    setup(build) {
      build.onLoad({filter:/\.js$/}, args => {
        const name = path.relative(sourceDir, args.path).split(path.sep).join('/');
        if (!Object.hasOwn(bindings, name)) return;
        const names = bindings[name].split(' ');
        const checkedExports = names.map(symbol => symbol + ' as probe_' + symbol).join(',');
        const descriptors = names.map(symbol =>
          symbol + ':{get:()=>' + symbol + (writable.has(symbol) ? ',set:value=>{' + symbol + '=value;}' : '') + '}'
        );
        let source=fs.readFileSync(args.path, 'utf8');
        // Local cold-allocation fixture; only the diagnostic bundle contains this hook.
        if (name==='render/targets.js') {
          const sceneState='// Sample an occasional sea frame';
          const fboCheck='const status=gl.checkFramebufferStatus(gl.FRAMEBUFFER);';
          if(!source.includes(sceneState)||!source.includes(fboCheck))throw Error('The QA mirror fixture needs its original allocation anchors');
          source=source.replace(sceneState,`
const coldMirrorQA=window.__lonelySailColdMirrorQA;
if (coldMirrorQA?.mode==='omit') {RT.sceneMirrorAllocation=false;RT.sceneMirrorEnabled=false;}
else if (coldMirrorQA?.mode==='drawOff') RT.sceneMirrorEnabled=false;
`+sceneState).replace(fboCheck,`
const nativeStatus=gl.checkFramebufferStatus(gl.FRAMEBUFFER);
const kind=label==='水面倒影'?'mirror':label==='场景合成'?'scene':null;
const reject=kind!==null && nativeStatus===gl.FRAMEBUFFER_COMPLETE && coldMirrorQA?.fail===kind && !coldMirrorQA.rejected;
if (kind!==null && coldMirrorQA && coldMirrorQA.events.length<24) {
  if(reject)coldMirrorQA.rejected=true;
  coldMirrorQA.events.push({kind,reject,canvas:[gl.drawingBufferWidth,gl.drawingBufferHeight],phase:document.documentElement?.dataset.boot??null});
}
const status=reject?gl.FRAMEBUFFER_UNSUPPORTED:nativeStatus;
`);
        }
        const contents = source + '\n' + definition + '{' + descriptors.join(',') + '};\nexport {' + checkedExports + '};';
        return {contents, loader:'js', resolveDir:path.dirname(args.path)};
      });
    }
  };
  const {entryPoints, ...shared} = options;
  const result = await require('esbuild').build({
    ...shared,
    stdin:{contents:entry, resolveDir:options.absWorkingDir, sourcefile:'browser-probes.js'},
    plugins:[probes]
  });
  if (Object.values(result.metafile.outputs).some(output => output.imports.length)) {
    throw Error('The browser probe build must be self-contained');
  }
  return {code:probeMarker+'\n'+result.outputFiles[0].text, sources:Object.keys(result.metafile.inputs)};
}

// The release builder is synchronous. Only the diagnostic build needs an esbuild plugin.
module.exports = function bundleDiagnostics(root, options) {
  const result = execFileSync(process.execPath, [__filename], {
    cwd:root, input:JSON.stringify(options), encoding:'utf8', maxBuffer:64*1024*1024
  });
  return JSON.parse(result);
};

module.exports.probeMarker = probeMarker;

if (require.main === module) {
  compile(JSON.parse(fs.readFileSync(0, 'utf8')))
    .then(result => process.stdout.write(JSON.stringify(result)))
    .catch(error => {console.error(error); process.exitCode=1;});
}
