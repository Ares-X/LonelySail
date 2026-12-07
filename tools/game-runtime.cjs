'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {transformSync} = require('esbuild');

const source = path.resolve(__dirname, '../src');
const read = file => fs.readFileSync(path.join(source, file), 'utf8');
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;
const observerSources = ['startup/spectator-cover.js','voyage/observer-scene.js','startup/spectator.js'];

function pageTemplate() {
  return read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
}

function compileGameScripts(scripts) {
  // Classic-script scope and declaration order are shared by the renderer and its review tools.
  return transformSync(scripts.map(read).join('\n'), {
    target:'es2022', charset:'utf8', minifyWhitespace:true, lineLimit:240, legalComments:'inline'
  }).code;
}

function gameRuntime(scene, game, assetURL, observer = false) {
  const models = new Map();
  function scriptAssets(source) {
    const withModels = source.replace(/(["'])(assets\/[\w/-]+\.glb)\1/g, (_,quote,file) => {
      if (!models.has(file)) models.set(file,models.size);
      return 'voyageModelFiles['+models.get(file)+']';
    });
    return withModels.replace(mediaReference,assetURL);
  }
  const sceneCode = scriptAssets(scene.code), gameCode = scriptAssets(game);
  const modelFiles = JSON.stringify(Array.from(models.keys(),assetURL));
  const prepare = observer ? '\nwindow.voyageAssetsReady=Promise.resolve();' :
    '\nwindow.voyageAssetsReady=Promise.all([window.voyageAssetsReady,VoyageScene.prepareVoyageModels(voyageModelFiles)]).then(()=>{});'+
    '\nwindow.voyageAssetsReady.catch(()=>{});';
  return "'use strict';\nconst voyageModelFiles="+modelFiles+';\n'+sceneCode+prepare+'\n'+gameCode;
}

function observerPage(scene, asset, mediaURL, passages) {
  const manifest = JSON.parse(read('manifest.json'));
  // The world up to the entry point is the game's own. Replace the interactive
  // startup rather than launching a saved voyage and hiding its controls.
  if (manifest.scripts.at(-1) !== 'startup/voyage.js') throw Error('Unknown sailing entry point');
  const scripts = [...manifest.scripts.slice(0,-1), ...observerSources.slice(1)];
  const shots = Object.fromEntries(passages.map(({id,shot}) => [id,shot]));
  const program = 'const observerShots='+JSON.stringify(shots)+';\n'+compileGameScripts(scripts);
  const runtime = gameRuntime(scene,program,mediaURL,true);
  const url = asset('assets/website/observer.js',runtime);
  // Shared modules still look up game DOM nodes. Keep them inert and strip UI
  // art at build time; only the renderer's coastline layers get an image src.
  const shell = pageTemplate().split('<body>')[1].split('<!-- game -->')[0]
    .replace(/\s(?:data-src|src)="assets\/[^"]*"/g,'')
    .replace(/\sstyle="[^"]*assets\/[^"]*"/g,'')
    .replace(/data-coast-src="([^"]+)"/g,(_,file) => 'src="'+mediaURL(file)+'"')
    .replace('<!-- departure-passages -->','').replace('<!-- discover-link -->','');
  return '<!doctype html>\n<html lang="zh-CN" data-observer data-boot="loading"><head>\n'+
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta name="robots" content="noindex"><title>孤帆 · LonelySail</title>\n'+
    '<style>html,body,#c{margin:0;width:100%;height:100%;overflow:hidden;background:#112027}'+
    'body>:not(#c){display:none!important}#c{display:block;pointer-events:none}</style>\n'+
    '<script>\n'+read(observerSources[0])+'</script></head>\n<body inert>'+shell+
    '<script src="'+url+'"></script>\n</body></html>\n';
}

module.exports = {compileGameScripts,gameRuntime,mediaReference,observerPage,observerSources,pageTemplate};
