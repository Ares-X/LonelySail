'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');

module.exports = function bundleGame(root, {diagnostics = false, entry} = {}) {
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  const options = {
    absWorkingDir: root,
    ...(entry ? {stdin: {...entry, resolveDir:root}} : {entryPoints: ['src/game-entry.js']}),
    bundle: true,
    format: 'iife',
    target: 'es2022',
    charset: 'utf8',
    loader: {'.wgsl': 'text'},
    minify: true,
    legalComments: 'eof',
    banner: {js: '/*! Three.js\n' + license + '*/'},
    metafile: true,
    write: false
  };
  if (diagnostics) return require('./qa-bundle.cjs')(root, options);
  const build = buildSync(options);
  const [output] = Object.values(build.metafile.outputs);
  if (output.imports.length) throw Error('The voyage bundle must be self-contained');
  return {code: build.outputFiles[0].text, sources: Object.keys(build.metafile.inputs)};
};
