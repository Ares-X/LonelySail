import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';
import {tessHead} from './head.mjs';
const root=path.dirname(fileURLToPath(import.meta.url)),raster=path.resolve(root,'../amos/film/sculpt.js');

export async function compileTess({headDetail='stock'}={}){
 const {mesh,stats}=tessHead({detail:headDetail});
 const result=await build({absWorkingDir:root,entryPoints:['actor.js'],target:'es2022',bundle:true,
  write:false,metafile:true,format:'iife',globalName:'TessPostmark',minify:true,
  plugins:[{name:'tess-author-edited-head-slots',setup(b){
   b.onResolve({filter:/^#tess-head$/},()=>({path:raster}));
   b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===raster?{path:'tess-rings',namespace:'actor-tess'}:null);
   b.onLoad({filter:/.*/,namespace:'actor-tess'},()=>({loader:'json',contents:JSON.stringify(mesh)}));
   b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===raster?{path:path.join(root,'hair.js')}:null);
  }}]});
 const inputs=Object.keys(result.metafile.inputs);
 for(const f of ['sculpt.js','paint.js','hands.js','mesh.cjs','timeline.js'])assert.ok(inputs.includes('../amos/film/'+f));
 assert.ok(!inputs.some(k=>/head-geometry\.json|ruth-memory|\.(png|mp3)$/.test(k)));
 return {source:result.outputFiles[0].text,stats,inputs};
}
