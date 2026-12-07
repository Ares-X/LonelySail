'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');

module.exports = function bundleThree(root) {
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  const build = buildSync({
    absWorkingDir: root,
    entryPoints: ['src/experimental/three/index.js'],
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: true,
    legalComments: 'eof',
    banner: {js: '/*! Three.js\n' + license + '*/'},
    metafile: true,
    write: false
  });
  // Every local ESM file consumed by this entry is accounted for in --check.
  const sources = Object.keys(build.metafile.inputs).filter(file => file.startsWith('src/')).map(file => file.slice(4));
  return {code: build.outputFiles[0].text, sources};
};
