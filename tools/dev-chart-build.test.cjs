'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {buildSync}=require('esbuild');
const root=path.resolve(__dirname,'..'),entry=require('./dev-player-entry.cjs');
const stage=require('./dev-scenario-overlay.cjs'),manifest=require('./dev-scenario-sources.json');
const {installPrivateChart}=require('./dev-chart-overlay.cjs');
const auth={origin:'http://localhost:32147',buildId:'1'.repeat(32),scenario:true};
// Compile the real import graph. This does not run Chrome, naga, a GPU or a voyage.
test('only the origin-proved local scenario gets chart transport; ordinary game has no command',()=>{
 const out=path.join(root,'output');fs.mkdirSync(out,{recursive:true});const copy=fs.mkdtempSync(path.join(out,'chart-imports-'));
 try{
  fs.cpSync(path.join(root,'src'),path.join(copy,'src'),{recursive:true});
  const opts={absWorkingDir:copy,bundle:true,write:false,metafile:true,target:'es2022',loader:{'.wgsl':'text'},
    define:{STORY_CONTENT:JSON.stringify(require('./story-content.cjs')({test:false}))}};
  const stock=buildSync({...opts,entryPoints:['src/game-entry.js']});
  assert.equal(Object.keys(stock.metafile.inputs).some(f=>f.includes('dev-chart-')),false);
  assert.equal(stock.outputFiles[0].text.includes('privateChartPick'),false);
  stage.installPrivateScenario(copy,manifest);installPrivateChart(root,copy);
  for(const n of ['dev-scenario-binding.mjs','dev-panel-ui.mjs','dev-panel-core.cjs'])fs.copyFileSync(path.join(root,'tools',n),path.join(copy,n));
  const local=buildSync({...opts,stdin:{resolveDir:copy,contents:entry(auth)}});
  const inputs=Object.keys(local.metafile.inputs);
  for(const f of ['dev-chart-world.mjs','dev-chart-placement.mjs','dev-chart-sight.mjs','dev-chart-nearby-ui.mjs','dev-chart-water-safety.mjs','src/navigation/chart.js','src/voyage/simulation.js','src/render/coordinator.js'])assert.ok(inputs.includes(f),f);
  assert.ok(local.outputFiles[0].text.includes('privateChartPick'));
  assert.ok(!entry({...auth,scenario:false}).includes('dev-chart-world'));
 }finally{fs.rmSync(copy,{recursive:true,force:true});}
});
