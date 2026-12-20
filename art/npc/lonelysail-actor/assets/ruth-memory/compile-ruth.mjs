// Authoring only: build one actor, not a browser entry/player. Original
// shared raster/sculpt source is passed to esbuild byte-for-byte; override
// its two authored dependencies only for this module instance.
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';
import {createRuthHead} from './scalp.mjs';
const here=path.dirname(fileURLToPath(import.meta.url));
const shared=path.resolve(here,'../amos/film/sculpt.js');
export async function compileRuth(){
 const authored=createRuthHead();
 const result=await build({absWorkingDir:here,entryPoints:[path.join(here,'performance.js')],target:'es2022',bundle:true,write:false,
    metafile:true,minify:true,format:'iife',globalName:'RuthMemory',platform:'browser',
    plugins:[{name:'ruth-original-actor-data-slots',setup(b){
        b.onResolve({filter:/^#ruth-head$/},()=>({path:shared}));
        b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===shared?
            {path:'editable-signed-ruth',namespace:'ruth-author'}:null);
        b.onLoad({filter:/.*/,namespace:'ruth-author'},()=>({loader:'json',contents:JSON.stringify(authored.data)}));
        b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===shared?{path:path.join(here,'hair-edges.js')}:null);
    }}]});
 const inputs=Object.keys(result.metafile.inputs).map(x=>x.replaceAll('\\','/'));
 assert.ok(inputs.some(x=>x.endsWith('/amos/film/sculpt.js')));
 assert.ok(inputs.some(x=>x.endsWith('/amos/film/table.js')));
 assert.ok(inputs.some(x=>x.endsWith('/amos/film/hands.js')));
 assert.ok(!inputs.some(x=>/head-geometry\.json|\/amos\/film\/locks\.js|\.png|\.mp3/.test(x)));
 return {source:result.outputFiles[0].text,inputs,stats:authored.stats};
}
