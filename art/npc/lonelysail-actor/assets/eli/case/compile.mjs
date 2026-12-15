import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {eliHead} from './head.mjs';

const authorDir=path.dirname(fileURLToPath(import.meta.url));
export async function compileEli(root,{frames=true}={}){
 const req=createRequire(path.join(root,'package.json')),{build}=req('esbuild');
 const film=path.join(root,'art/npc/lonelysail-actor/assets/amos/film'),sculpt=path.join(film,'sculpt.js');
 const {model,...stats}=eliHead(root,{frames});
 const original=await fs.readFile(sculpt,'utf8');
 assert.equal(createHash('sha256').update(original).digest('hex'),'e43e098a3298f8f493f93a81724456dfd18b186cd570059cf1f3dc208fe4db74');
 const selector=' if(z<19)continue;';
 assert.equal(original.split(selector).length,2);
 const stageSource=original.replace(selector,' if(i>=data.faceVertexCount||z<19)continue;');
 const out=await build({absWorkingDir:authorDir,entryPoints:['actor.js'],bundle:true,format:'iife',
  globalName:'EliSpecimen',target:'es2022',write:false,metafile:true,minify:true,
  plugins:[{name:'Eli isolated original software actor',setup(b){
   b.onResolve({filter:/^#eli-sculpt$/},()=>({path:sculpt}));
   b.onResolve({filter:/^#actor-paint$/},()=>({path:path.join(film,'paint.js')}));
   b.onLoad({filter:/sculpt\.js$/},a=>a.path===sculpt?{loader:'js',contents:stageSource}:null);
   b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===sculpt?{path:'eli-authored-rings',namespace:'eli-material'}:null);
   b.onLoad({filter:/.*/,namespace:'eli-material'},()=>({loader:'json',contents:JSON.stringify(model)}));
   b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===sculpt?{path:'integrated-eli-hair',namespace:'eli-locks'}:null);
   b.onLoad({filter:/.*/,namespace:'eli-locks'},()=>({loader:'js',contents:'export function locks(){}'}));
  }}]});
 const inputs=Object.keys(out.metafile.inputs);
 assert.ok(inputs.some(x=>x.endsWith('/amos/film/sculpt.js'))&&!inputs.some(x=>/tess-postmark|ruth-memory|png|mp3/.test(x.replace(root,''))));
 return {source:out.outputFiles[0].text,stats,inputs};
}
