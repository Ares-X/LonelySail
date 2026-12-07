'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');

module.exports = function bundleScene(root) {
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  const build = buildSync({
    absWorkingDir: root,
    entryPoints: ['src/render/scene/index.js'],
    bundle: true,
    format: 'iife',
    globalName: 'VoyageScene',
    target: 'es2022',
    minify: true,
    legalComments: 'eof',
    banner: {js: '/*! Three.js\n' + license + '*/'},
    metafile: true,
    write: false
  });
  const [output] = Object.values(build.metafile.outputs);
  if (output.imports.length) throw Error('The voyage scene bundle must be self-contained');
  const sources = Object.keys(build.metafile.inputs).filter(file => file.startsWith('src/')).map(file => file.slice(4));
  return {code:build.outputFiles[0].text, sources};
};
