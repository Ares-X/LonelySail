'use strict';

const fs = require('node:fs');
const path = require('node:path');
const bundleGame = require('./bundle-game.cjs');
const {passages} = require('./website-passages.cjs');

const source = path.resolve(__dirname, '../src');
const read = file => fs.readFileSync(path.join(source, file), 'utf8');
const mediaReference = /(?<=["'(])assets\/(?:[\w-]+\/)+[\w-]+\.[a-z0-9]+(?=["')])/g;

// Files that no first frame draws or sounds: the chart, journal and office art,
// and the models for the camp, the turtle, the cabin and the wreck. The shell
// keeps them out of its startup gate and streams them once the voyage's own
// files are in the document; each consumer awaits its copy, or keeps its
// fallback, when one is still late. Anything unlisted stays a startup resource.
const onDemandPrefixes = [
  'assets/ui/favicon', 'assets/ui/chart-', 'assets/ui/logbook-paper', 'assets/ui/nature-site', 'assets/ui/port-office',
  'assets/ui/cargo-plates', 'assets/ui/mail-boat', 'assets/camp/', 'assets/wildlife/', 'assets/vessels/cabin-',
  'assets/archaeology/'
];
function isOnDemand(url) { return onDemandPrefixes.some(prefix => url.startsWith(prefix)); }

function pageTemplate() {
  return read('page.html').replace(/<!-- include (views\/[\w-]+\.html) -->/g,
    (_, file) => read(file).trimEnd());
}

// Keep a single mapping of stable model IDs to hashed URLs or embedded data on each page.
function runtimeAssets(program, assetURL) {
  const modelFiles = {};
  const runtime = program.replace(mediaReference, file => {
    if (!file.endsWith('.glb')) return assetURL(file);
    modelFiles[file] = assetURL(file);
    return file;
  });
  return {runtime, modelFiles};
}

function bundleObserver() {
  const shots = Object.fromEntries(passages.map(({id,shot}) => [id,shot]));
  return bundleGame(path.dirname(source), {entry:{
    sourcefile:'observer-entry.js',
    contents:"import {startSpectator} from './src/startup/spectator.js';\nstartSpectator("+JSON.stringify(shots)+");"
  }});
}

function observerPage(bundle, asset, mediaURL) {
  const {runtime, modelFiles} = runtimeAssets(bundle.code,mediaURL);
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
    '<script>\n'+read('startup/spectator-cover.js')+'</script></head>\n<body inert>'+shell+
    '<script id="observer-runtime" data-models=\''+JSON.stringify(modelFiles)+'\' src="'+url+'"></script>\n</body></html>\n';
}

module.exports = {bundleObserver, isOnDemand, mediaReference, observerPage, onDemandPrefixes, pageTemplate, runtimeAssets};
