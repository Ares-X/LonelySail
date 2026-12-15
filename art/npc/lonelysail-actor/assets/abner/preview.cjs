'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const digest=str=>createHash('sha256').update(str).digest('hex');
function inRepo(relative,root){return path.resolve(root,relative);}
const defaultRoot=path.resolve(__dirname,'../../../../..');
async function build(root,inOut){
 const req=createRequire(path.join(root,'package.json'));
 const {build}=req('esbuild');
 const {abnerHead}=await import('./head.mjs');
 const {model,...stats}=abnerHead(root);
 const film=inRepo('art/npc/lonelysail-actor/assets/amos/film',root);
 const source=path.join(film,'sculpt.js');
 const body=fs.readFileSync(source,'utf8');
 const gitHash=createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
 assert.equal(gitHash,'6c526e53ad238aa1584b9f5d22207ac8af430adb','Inspect renderer drift before rebuilding');
 const out=await build({absWorkingDir:__dirname,entryPoints:['actor.js'],bundle:true,format:'iife',globalName:'Abner',
  target:'es2022',write:false,metafile:true,minify:true,plugins:[{name:'use original NPC painter with only Abner identity',setup(b){
   b.onResolve({filter:/^#abner-sculpt$/},()=>({path:source}));
   b.onResolve({filter:/^\.\.\/amos\/film\/(paint|timeline)\.js$/},a=>({path:path.join(film,path.basename(a.path))}));
   b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===source?{path:'abner-authored-geometry',namespace:'identity'}:null);
   b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===source?{path:'abner-hair-integrated-in-mesh',namespace:'identity'}:null);
   b.onLoad({filter:/.*/,namespace:'identity'},a=>a.path.includes('geometry')?{loader:'json',contents:JSON.stringify(model)}:
     {loader:'js',contents:'export function locks(){}'});
  }}]});
 const inputs=Object.keys(out.metafile.inputs);
 assert.ok(inputs.some(s=>s.endsWith('/amos/film/sculpt.js'))&&inputs.some(s=>s.endsWith('/amos/film/paint.js')));
 assert.ok(!inputs.some(s=>/\.(png|jpg|mp3)(?:$|\?)/.test(s)||s.endsWith('/amos/film/head-geometry.json')||s.endsWith('/amos/film/locks.js')));
 const html=fs.readFileSync(path.join(__dirname,'preview.html'),'utf8').replace('/*ABNER_SOURCE*/',()=>out.outputFiles[0].text);
 fs.mkdirSync(path.dirname(inOut),{recursive:true});
 fs.writeFileSync(inOut,html);
 return {htmlSHA256:digest(html),size:Buffer.byteLength(html),...stats,inputs};
}
module.exports={build,digest,defaultRoot};
if(require.main===module){
 const output=process.argv[2];
 if(!output){console.error('node preview.cjs /new/file.html [--game-root path]');process.exit(2);}
 const flag=process.argv.indexOf('--game-root'),root=flag===-1?defaultRoot:path.resolve(process.argv[flag+1]);
 build(root,path.resolve(output)).then(v=>console.log(JSON.stringify(v,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
}
