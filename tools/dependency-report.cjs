'use strict';

// Use production entries and bundler options without building assets or starting a browser.
const path = require('node:path');
const bundleGame = require('./bundle-game.cjs');
const {bundleObserver} = require('./game-runtime.cjs');
const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log('node tools/dependency-report.cjs [--json] [src/path.js ...]\n'+
    'Reports production bundle bytes, static import cycles and shortest entry-to-module paths.\n'+
    'Use --json to retain complete cycles, paths and module byte counts for a later comparison.');
  process.exit(0);
}
const unknown = args.find(arg => arg.startsWith('-') && arg !== '--json');
if (unknown) throw Error('Unknown option: '+unknown);
const requested = args.filter(arg => arg !== '--json');
const targets = requested.length ? requested : [
  'src/startup/voyage.js', 'src/storage/account-schema.js', 'src/storage/save-archive.js',
  'src/fishing/angling.js', 'src/harbour/fish-market.js', 'src/community/encounter-network.js',
  'src/camping/shore.js'
];

function components(graph) {
  const indices = new Map(), low = new Map(), active = new Set(), stack = [], found = [];
  function visit(node) {
    indices.set(node, indices.size); low.set(node, indices.get(node));
    stack.push(node); active.add(node);
    for (const target of graph.get(node)) {
      if (!indices.has(target)) {
        visit(target); low.set(node, Math.min(low.get(node), low.get(target)));
      } else if (active.has(target)) low.set(node, Math.min(low.get(node), indices.get(target)));
    }
    if (low.get(node) !== indices.get(node)) return;
    const members = [];
    let current;
    do { current = stack.pop(); active.delete(current); members.push(current); } while (current !== node);
    if (members.length > 1 || graph.get(node).includes(node)) found.push(members.sort());
  }
  for (const node of graph.keys()) if (!indices.has(node)) visit(node);
  return found.sort((a,b) => b.length-a.length || a[0].localeCompare(b[0]));
}

function summarize(bundle, entry) {
  const inputs = bundle.metafile.inputs;
  const sources = Object.keys(inputs).filter(name => name.startsWith('src/')).sort();
  const sourceSet = new Set(sources);
  const graph = new Map(sources.map(name => [name,
    inputs[name].imports.filter(item => !item.external && sourceSet.has(item.path)).map(item => item.path)]));
  const paths = new Map([[entry,[entry]]]), queue = [entry];
  for (let i=0; i<queue.length; i++) {
    const from = queue[i];
    for (const to of graph.get(from)) {
      if (!paths.has(to)) { paths.set(to,[...paths.get(from),to]); queue.push(to); }
    }
  }
  const [output] = Object.values(bundle.metafile.outputs);
  const retained = sources.map(name => ({path:name, bytes:output.inputs[name]?.bytesInOutput || 0}))
    .filter(item => item.bytes > 0).sort((a,b) => b.bytes-a.bytes || a.path.localeCompare(b.path));
  const cycles = components(graph);
  return {
    entry, bytes:Buffer.byteLength(bundle.code), importedModules:sources.length,
    retainedModules:retained.length, importEdges:[...graph.values()].reduce((n,edges) => n+edges.length,0),
    largestCycle:cycles[0]?.length || 0, cycles,
    paths:Object.fromEntries(targets.map(target => [target,paths.get(target) || null])), retained
  };
}

const report = {
  game:summarize(bundleGame(root),'src/game-entry.js'),
  observer:summarize(bundleObserver(),'src/startup/spectator.js')
};
report.observerShare = report.observer.bytes/report.game.bytes;
if (args.includes('--json')) console.log(JSON.stringify(report,null,2));
else {
  for (const [name,summary] of [['game',report.game],['observer',report.observer]]) {
    console.log(`${name}: ${summary.bytes.toLocaleString('en-US')} B; `+
      `${summary.importedModules} imported / ${summary.retainedModules} retained src modules; `+
      `${summary.importEdges} import edges; largest cycle ${summary.largestCycle} modules`);
  }
  console.log(`Observer / game: ${(report.observerShare*100).toFixed(2)}%`);
  console.log('\nObserver import paths:');
  for (const [target,route] of Object.entries(report.observer.paths)) {
    const bytes = report.observer.retained.find(item => item.path===target)?.bytes || 0;
    console.log(`${target} (${bytes.toLocaleString('en-US')} B retained):\n  ${route ? route.join(' -> ') : 'not imported'}`);
  }
  console.log('\nLargest observer source contributions:');
  for (const item of report.observer.retained.slice(0,10)) console.log(`  ${item.bytes.toLocaleString('en-US')} B  ${item.path}`);
  console.log('\nCycles and paths describe the static import graph; retained bytes describe emitted code.\n'+
    'These are build measurements, not GPU, startup-time or memory measurements.');
}
