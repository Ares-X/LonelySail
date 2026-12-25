'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {stageShaders} = require('./wgsl-sources.cjs');
const {translate} = require('./wgsl-glsl.cjs');
const storyContent = require('./story-content.cjs');

let atlas;
// The bundle is built from a copy of the sources in which the WGSL modules are minified and, for an entry that draws
// only some of the shader programs (the website observer), limited to those: esbuild's synchronous API takes no plugins
// to do that on the way in. The copy sits inside the repository so package imports resolve as usual.
module.exports = function bundleGame(root, {diagnostics = false, entry, programs, observerScenes, rehearsal, developerPlayer} = {}) {
  if (developerPlayer && (diagnostics || entry || programs || observerScenes || rehearsal))
    throw Error('Developer player cannot share another bundle entry');
  const license = fs.readFileSync(path.resolve(path.dirname(require.resolve('three')), '../LICENSE'), 'utf8');
  const inkLicense = fs.readFileSync(path.resolve(path.dirname(require.resolve('inkjs')), '../LICENSE.md'), 'utf8');
  fs.mkdirSync(path.join(root, 'output'), {recursive:true});
  const copy = fs.mkdtempSync(path.join(root, 'output', 'bundle-'));
  try {
    fs.cpSync(path.join(root, 'src'), path.join(copy, 'src'), {recursive:true});
    // Like the shader set, the read-only website has only its authored scenes.
    // The game and its diagnostics still compile the full original catalog.
    if (observerScenes) {
      const exports=Object.entries(observerScenes).map(([name,data])=>`export const ${name}=${JSON.stringify(data)};`);
      exports.push('export const sceneOrigin=({station,dx=0,dz=0})=>({x:station.x+dx,z:station.z+dz});');
      fs.writeFileSync(path.join(copy,'src/world/vantage-scenes.js'),exports.join('\n')+'\n');
      // The observer has no scene inspector or telemetry export. Its scenery
      // still shares lookup keys, without bundling the player's names.
      const {OVR}=require('../src/world/weather-presets.js');
      const weatherNames=JSON.stringify(Object.fromEntries(OVR.map(({labelKey,name})=>[labelKey,name])));
      fs.writeFileSync(path.join(copy,'src/core/scene-identifiers.js'),
        'export default new Proxy(Object.create(null),{get:(_,key)=>key});\n'+
        'const keyOf=key=>key; export {keyOf as authoredPlace,keyOf as authoredPort,keyOf as authoredFish,keyOf as authoredShip,keyOf as authoredNavigation,keyOf as originalBoatyard,keyOf as originalFitting};\n'+
        'const weatherNames='+weatherNames+'; export const authoredWeather=key=>weatherNames[key];\n');
      // Its shots never meet an eclipse, so it leaves out their schedule. Its shaders stay the game's own (web-entry-smoke).
      fs.writeFileSync(path.join(copy,'src/world/eclipse.js'),'export const Eclipse={sun:[0,0,1,0],moon:[0,9,1,2],update(){},dim:()=>0};\n');
      // Its loop never runs the meteor schedule either (presentVoyage), so its sky only ever has none in flight.
      fs.writeFileSync(path.join(copy,'src/world/night-meteors.js'),'export const NightMeteors={head:new Float32Array(4),tail:new Float32Array(4),update(){}};\n');
      // No shot comes near a wood with close trees (near-tree.vert is not among its programs), so its woods stay cards.
      fs.writeFileSync(path.join(copy,'src/world/near-trees.js'),'export const TURNS=8,low={under:0},stand={from:190,to:260,over:12},nearTreeLayout=[[]];\n'+
        'export function* growTrees(){return []}\nexport const sorts={},boleAt=(plant,up)=>[0,up,0],standNear=()=>{},standing=()=>[];\n');
      fs.writeFileSync(path.join(copy,'src/world/mangroves.js'),'export function* stilts(){}\n');
      // It only ever sails the Evernight. These ships are in its fleet for their figures alone, so their timbers stay behind.
      for (const [part,names] of Object.entries({'parts/junk-hull':'bulwarkFace,buildJunkHull,oiled','parts/junk-house':'buildJunkHouse',
        'parts/junk-stern':'buildRudderGantry,buildJunkRudder','parts/junk-rig':'rigJunkMast','parts/junk-gear':'stowJunkGear','night-crow':'buildNightCrow','double-canoe':'buildDoubleCanoe',
        'parts/sloop-hull':'buildSloopHull,sloopStock','parts/sloop-deck':'buildSloopDeck','parts/sloop-rig':'buildGaffRig','parts/sloop-gear':'stowDeckGear',
        'parts/sloop-cuddy':'buildCuddy,buildHatch,buildTackle,companion,hatch,roof','parts/sloop-fittings':'buildRailWear,buildRudder,buildSternLantern,hangFender'}))
        fs.writeFileSync(path.join(copy,`src/vessels/${part}.js`),`const unbuilt=()=>{ throw Error('The observer never builds this ship'); };\nexport {${names.split(',').map(name=>'unbuilt as '+name).join(',')}};\n`);
    }
    stageShaders(path.join(root, 'src/shaders/wgsl'), path.join(copy, 'src/shaders/wgsl'), programs);
    let developerEntry;
    if (developerPlayer) {
      if(developerPlayer.scenario===true){
        require('./dev-scenario-overlay.cjs').installPrivateScenario(copy,require('./dev-scenario-sources.json'));
        require('./dev-chart-overlay.cjs').installPrivateChart(root,copy);
        fs.copyFileSync(path.join(root,'tools/dev-scenario-binding.mjs'),path.join(copy,'dev-scenario-binding.mjs'));
      }
      fs.copyFileSync(path.join(root,'tools/dev-panel-core.cjs'),path.join(copy,'dev-panel-core.cjs'));
      fs.copyFileSync(path.join(root,'tools/dev-panel-ui.mjs'),path.join(copy,'dev-panel-ui.mjs'));
      developerEntry={sourcefile:'developer-player-entry.js',resolveDir:copy,
        contents:require('./dev-player-entry.cjs')(developerPlayer)};
    }
    const options = {
      absWorkingDir: copy,
      ...(developerEntry ? {stdin:developerEntry} : entry ? {stdin: {...entry, resolveDir:copy}} : {entryPoints: ['src/game-entry.js']}),
      bundle: true,
      format: 'iife',
      target: 'es2022',
      charset: 'utf8',
      loader: {'.wgsl': 'text'},
      define: {STORY_CONTENT: JSON.stringify(storyContent({test: diagnostics}))},
      minify: true,
      legalComments: 'eof',
      banner: {js: '/*! Three.js\n' + license + '*/\n/*! inkjs\n' + inkLicense + '*/'},
      metafile: true,
      write: false
    };
    // naga's GLSL of the same modules, for the WebGL2 backend of the game: shipped beside the bundle, read only where
    // WebGPU is missing. The website observer draws with WebGPU only.
    const glsl = entry ? null : JSON.stringify(translate(path.join(root, 'src/shaders/wgsl'), programs));
    if (!observerScenes) {
      atlas ??= JSON.stringify(require('./chart-atlas.mjs').surveyChart());
      options.define.CHART_ATLAS = atlas;
    }
    if (rehearsal) rehearsal(copy, options);
    if (diagnostics) return {...require('./qa-bundle.cjs')(copy, options), glsl};
    const build = buildSync(options);
    const [output] = Object.values(build.metafile.outputs);
    if (output.imports.length) throw Error('The voyage bundle must be self-contained');
    return {code: build.outputFiles[0].text, sources: Object.keys(build.metafile.inputs), glsl};
  } finally { fs.rmSync(copy, {recursive:true, force:true}); }
};
