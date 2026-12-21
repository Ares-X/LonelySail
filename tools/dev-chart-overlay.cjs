'use strict';
// These are exact, single-occurrence edits in the disposable build copy. The published
// sources and the normal/observer build have no chart command or test-progress guard.
const fs=require('node:fs'),path=require('node:path');
function installPrivateChart(root,copy){
  const patches=[
    ['src/startup/frame-loop.js',[
      ['import ', "import {holdingPlacement} from '../../dev-chart-sight.mjs';\nimport ",true],
      ['  if (runtimeHalted) return;\n  try {', '  if (runtimeHalted) return;\n  if(holdingPlacement()){resetVoyageClock();if(running)requestAnimationFrame(frame);return;}\n  try {']]],
    ['src/navigation/chart.js',[
      ['const {x,y}=pointer(e), marker=this.markAt(x,y);',
       'const {x,y}=pointer(e); if(this.privateChartPick?.(e,this.view,{x,y}))return; const marker=this.markAt(x,y);']]],
    ['src/world/coastlines.js',[
      ["import ", "import {initialCoast} from '../../dev-chart-sight.mjs';\nimport ",true],
      ['if (this.found.has(I.id) || Math.hypot(I.x - ax, I.z - az) >= islandSightRange(I)) continue;',
       'const range=islandSightRange(I),near=Math.hypot(I.x-ax,I.z-az)<range; if(this.found.has(I.id)||initialCoast(I,range,near)||!near)continue;']]],
    ['src/navigation/chart-survey.js',[
      ['import ', "import {initialCell,initialPlace} from '../../dev-chart-sight.mjs';\nimport ",true],
      ['if (this.has(id)) continue;','if (this.has(id)||initialCell(this,id,surveyColumns,surveyRows,x,z)) continue;'],
      [`const range=Math.hypot(Globe.dx(place.x-x),place.z-z);
      const inSight=place.kind==='sea' ? SeaRegions.metric(place,x,z)<place.R :
        range<Math.max(240,Math.min(1000,islandSightRange(place)));
      if (!inSight) continue;`,`const sight=(a,b)=>place.kind==='sea' ? SeaRegions.metric(place,a,b)<place.R :
        Math.hypot(Globe.dx(place.x-a),place.z-b)<Math.max(240,Math.min(1000,islandSightRange(place)));
      if (initialPlace(place.id,sight,x,z)||!sight(x,z)) continue;`]]],
    ['src/voyage/simulation.js',[
      ['import ', "import {hasPlaced} from '../../dev-chart-sight.mjs';\nimport ",true],
      ['if(live){\n    const home=', 'if(live && !hasPlaced()){\n    const home=']]],
    ['src/voyage/survival.js',[
      ['import ', "import {hasPlaced} from '../../dev-chart-sight.mjs';\nimport ",true],
      ["tracking=this.phase==='aboard' && !departing","tracking=!hasPlaced() && this.phase==='aboard' && !departing"]]]
  ];
  const staged=patches.map(([name,edits])=>{
    const file=path.join(copy,name);let source=fs.readFileSync(file,'utf8');
    for(const [before,after,first] of edits){
      const at=source.indexOf(before);
      if(at<0 || (!first && source.indexOf(before,at+before.length)>=0))throw Error('Private chart source changed: '+name);
      source=source.slice(0,at)+after+source.slice(at+before.length);
    }
    return [file,source];
  });
  for(const [file,source] of staged)fs.writeFileSync(file,source);
  for(const name of ['dev-chart-placement.mjs','dev-chart-world.mjs','dev-chart-sight.mjs','dev-chart-nearby-ui.mjs','dev-chart-water-safety.mjs'])
    fs.copyFileSync(path.join(root,'tools',name),path.join(copy,name),fs.constants.COPYFILE_EXCL);
}
module.exports={installPrivateChart};
