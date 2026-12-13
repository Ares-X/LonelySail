'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {stageShaders} = require('./wgsl-sources.cjs');
const {translate} = require('./wgsl-glsl.cjs');
const storyContent = require('./story-content.cjs');

// The bundle is built from a copy of the sources in which the WGSL modules are minified and, for an entry that draws
// only some of the shader programs (the website observer), limited to those: esbuild's synchronous API takes no plugins
// to do that on the way in. The copy sits inside the repository so package imports resolve as usual.
module.exports = function bundleGame(root, {diagnostics = false, entry, programs, sourceInventory = false} = {}) {
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  const inkLicense = fs.readFileSync(path.resolve(path.dirname(require.resolve('inkjs')), '../LICENSE.md'), 'utf8');
  fs.mkdirSync(path.join(root, 'output'), {recursive:true});
  const copy = fs.mkdtempSync(path.join(root, 'output', 'bundle-'));
  try {
    fs.cpSync(path.join(root, 'src'), path.join(copy, 'src'), {recursive:true});
    stageShaders(path.join(root, 'src/shaders/wgsl'), path.join(copy, 'src/shaders/wgsl'), programs);
    const options = {
      absWorkingDir: copy,
      ...(entry ? {stdin: {...entry, resolveDir:copy}} : {entryPoints: ['src/game-entry.js']}),
      bundle: true,
      format: 'iife',
      target: 'es2022',
      charset: 'utf8',
      loader: {'.wgsl': 'text'},
      define: {
        STORY_CONTENT: JSON.stringify(storyContent({test: diagnostics})),
        'globalThis.__LONELYSAIL_HARBOUR_INTERIOR_QA__': String(diagnostics===true),
        CAPE_SHORE_QA: String(diagnostics===true)
      },
      minify: true,
      legalComments: 'eof',
      banner: {js: '/*! Three.js\n' + license + '*/\n/*! inkjs\n' + inkLicense + '*/'},
      metafile: true,
      write: false
    };
    // naga's GLSL of the same modules, for the WebGL2 backend of the game: shipped beside the bundle, read only where
    // WebGPU is missing. The website observer draws with WebGPU only.
    const glsl = entry || sourceInventory ? null : JSON.stringify(translate(path.join(root, 'src/shaders/wgsl'), programs));
    if (diagnostics) return {...require('./qa-bundle.cjs')(copy, options), glsl};
    const build = buildSync(options);
    const [output] = Object.values(build.metafile.outputs);
    if (output.imports.length) throw Error('The voyage bundle must be self-contained');
    return {code: build.outputFiles[0].text, sources: Object.keys(build.metafile.inputs), glsl};
  } finally { fs.rmSync(copy, {recursive:true, force:true}); }
};
