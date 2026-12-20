import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
const here=path.dirname(fileURLToPath(import.meta.url));
const sha=s=>createHash('sha256').update(s).digest('hex');
const bytes=async(file,expected)=>{
 const raw=await fs.readFile(file,'utf8');
 assert.equal(sha(raw),expected,'Frozen source hash changed: '+path.basename(file));
 return raw;
};
// Local, opt-in authoring seam only. V2 does not yet export desk,
// coat/neck/sleeve primitives. Expose them in this bundle's virtual
// module, not by editing V2 or duplicating its renderer.
export async function compileInk(checkout,source,{frames=true}={}){
 const root=path.resolve(checkout),dir=path.resolve(source),req=createRequire(path.join(root,'package.json'));
 const {build}=req('esbuild');
 const original=path.join(dir,'actor.js'),head=path.join(dir,'head.mjs'),pose=path.join(dir,'pose.mjs');
 const [stage]=await Promise.all([
  bytes(original,'ffb1d42126a6d525aa4675484d9fb85719e051f5179c881db94c016b787df0d0'),
  bytes(head,'bde61ee5c6a595fff494ff97062e79ee180e9ced31022f7b8bf2dc265007309d'),
  bytes(pose,'d4d8be415cb834da8e8471c578d5249140563fb67d2a1fad2548321899688f5f')
 ]);
 const {eliHead}=await import(pathToFileURL(head).href),{model}=eliHead(root,{frames});
 const film=path.join(root,'art/npc/lonelysail-actor/assets/amos/film');
 const sculpt=path.join(film,'sculpt.js');
 const sourceSculpt=await bytes(sculpt,'e43e098a3298f8f493f93a81724456dfd18b186cd570059cf1f3dc208fe4db74');
 const eye=' if(z<19)continue;';
 assert.equal(sourceSculpt.split(eye).length,2);
 const out=await build({absWorkingDir:here,entryPoints:['ink-stage.js'],bundle:true,format:'iife',
  globalName:'EliInk',target:'es2022',write:false,metafile:true,minify:true,
  plugins:[{name:'Isolated V2 authoring hooks',setup(b){
   b.onResolve({filter:/^#eli-v2$/},()=>({path:original,namespace:'eli-v2-stage'}));
   b.onLoad({filter:/.*/,namespace:'eli-v2-stage'},()=>({loader:'js',resolveDir:dir,
    contents:stage+'\nexport {room,coat,neckcloth,table,shapedArm,fingers};\n'}));
   b.onResolve({filter:/^#eli-sculpt$/},()=>({path:sculpt}));
   b.onResolve({filter:/^#actor-paint$/},()=>({path:path.join(film,'paint.js')}));
   b.onLoad({filter:/sculpt\.js$/},a=>a.path===sculpt?{loader:'js',
    contents:sourceSculpt.replace(eye,' if(i>=data.faceVertexCount||z<19)continue;')}:null);
   b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===sculpt?{path:'eli-v2-authored-rings',namespace:'eli-material'}:null);
   b.onLoad({filter:/.*/,namespace:'eli-material'},()=>({loader:'json',contents:JSON.stringify(model)}));
   b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===sculpt?{path:'eli-v2-inline-hair',namespace:'eli-locks'}:null);
   b.onLoad({filter:/.*/,namespace:'eli-locks'},()=>({loader:'js',contents:'export function locks(){}'}));
  }}]});
 const inputs=Object.keys(out.metafile.inputs);
 assert.ok(inputs.some(x=>x.endsWith('/amos/film/sculpt.js'))&&inputs.some(x=>x.endsWith('/amos/film/paint.js')));
 assert.ok(!inputs.some(x=>/(?:^|\/)assets\/(?:tess-postmark|ruth-memory)(?:\/|$)|\.(?:png|mp3)(?:$|[?#])/i.test(x)));
 return {source:out.outputFiles[0].text,inputs};
}
