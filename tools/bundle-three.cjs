'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');

const entries = [
  {id:'three-experiment', asset:'three', entry:'src/experimental/three/index.js'},
  {id:'three-classic', asset:'three-classic', entry:'src/render/three-classic/index.js'}
];

module.exports = function bundleRenderers(root) {
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  return entries.map(({id, asset, entry}) => {
    const build = buildSync({
      absWorkingDir: root,
      entryPoints: [entry],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      minify: true,
      legalComments: 'eof',
      banner: {js: '/*! Three.js\n' + license + '*/'},
      metafile: true,
      write: false
    });
    // Each backend is a standalone module, including in the downloadable HTML.
    const [output] = Object.values(build.metafile.outputs);
    if (output.imports.length) throw Error('Renderer has external imports: ' + entry);
    const sources = Object.keys(build.metafile.inputs).filter(file => file.startsWith('src/')).map(file => file.slice(4));
    return {id, asset, code: build.outputFiles[0].text, sources};
  });
};
