'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const digest=b=>createHash('sha256').update(b).digest('hex');
const defaultRoot=path.resolve(__dirname,'../../../../..');
function withHattieLight(source){
 const pos='const palette=bytes(data.palette);';
 assert.equal(source.split(pos).length,2);
 const from='   const warm=(light-.62)*.21+(.06*heat-.05);',to='   cb[i]=blue*(lumen-.16*rim)+6*(1-heat);';
 const start=source.indexOf(from),end=source.indexOf(to);
 assert.ok(start>=0&&end>start&&source.indexOf(from,start+from.length)===-1);
 // Only this author's material stage in the isolated bundle. Retain the
 // original triangle/depth/color output, lids and projected occlusion.
 const lighting=`   const ni=i*3, nx=(localNormals[ni]-127)/126, ny=(localNormals[ni+1]-127)/126, nz=(localNormals[ni+2]-127)/126;
   const nside=nx*cy+nz*sy, ndt=nz*cy-nx*sy;
   const nup=ny*cp+ndt*sp, nfwd=ndt*cp-ny*sp;
   const key=s.hattieKey;
   const direct=clamp((nside*ca-nup*sa)*key[0]+(nside*sa+nup*ca)*key[1]+nfwd*key[2]);
   const base=.63+.29*direct;
   cr[i]=red*(base+(s.warm?.126:0)*direct);
   cg[i]=green*(base+(s.warm?.024:0)*direct);
   cb[i]=blue*(base-(s.warm?.102:0)*direct);`;
 return (source.slice(0,start)+lighting+source.slice(end+to.length)).replace(pos,pos+'\nconst localNormals=bytes(data.normals);');
}
async function build(root,output){
 const req=createRequire(path.join(root,'package.json')),{build}=req('esbuild');
 const info=await import('./head.mjs');
 const {model,...stats}=info.hattieHead(root);
 const film=path.join(root,'art/npc/lonelysail-actor/assets/amos/film'),file=path.join(film,'sculpt.js');
 const body=fs.readFileSync(file,'utf8');
 const gitHash=createHash('sha1').update('blob '+Buffer.byteLength(body)+'\0').update(body).digest('hex');
 assert.equal(gitHash,'6c526e53ad238aa1584b9f5d22207ac8af430adb','Inspect baseline renderer changes before rebuilding');
 const compiled=await build({absWorkingDir:__dirname,entryPoints:['actor.js'],bundle:true,format:'iife',globalName:'HattieAuthor',
  write:false,metafile:true,minify:true,target:'es2022',plugins:[{name:'standalone Hattie identity and material stage',setup(b){
   b.onResolve({filter:/^#hattie-sculpt$/},()=>({path:file}));
   b.onResolve({filter:/^\.\.\/amos\/film\/(paint|timeline)\.js$/},a=>({path:path.join(film,path.basename(a.path))}));
   b.onLoad({filter:/sculpt\.js$/},a=>a.path===file?{loader:'js',contents:withHattieLight(body)}:null);
   b.onResolve({filter:/^\.\/head-geometry\.json$/},a=>a.importer===file?{path:'editable-hattie',namespace:'identity'}:null);
   b.onResolve({filter:/^\.\/locks\.js$/},a=>a.importer===file?{path:'hattie-has-own-bun',namespace:'identity'}:null);
   b.onLoad({filter:/.*/,namespace:'identity'},a=>a.path==='editable-hattie'?{loader:'json',contents:JSON.stringify(model)}
    :{loader:'js',contents:'export function locks(){}'});
  }}]});
 const inputs=Object.keys(compiled.metafile.inputs);
 assert.ok(inputs.some(s=>s.endsWith('/amos/film/sculpt.js'))&&inputs.some(s=>s.endsWith('/amos/film/paint.js')));
 assert.ok(!inputs.some(s=>/\.(png|jpg|mp3)(?:$|\?)/.test(s)||s.endsWith('/amos/film/head-geometry.json')||s.endsWith('/amos/film/locks.js')));
 const html=fs.readFileSync(path.join(__dirname,'preview.html'),'utf8').replace('/*HATTIE_AUTHOR*/',()=>compiled.outputFiles[0].text);
 fs.mkdirSync(path.dirname(output),{recursive:true});
 fs.writeFileSync(output,html);
 return {htmlSHA256:digest(html),bytes:Buffer.byteLength(html),...stats,inputs,rendererBlob:gitHash};
}
module.exports={build,digest,defaultRoot};
if(require.main===module){
 const out=process.argv[2],flag=process.argv.indexOf('--game-root');
 if(!out){console.error('node preview.cjs /output/hattie.html [--game-root path]');process.exit(2);}
 build(flag===-1?defaultRoot:path.resolve(process.argv[flag+1]),path.resolve(out))
  .then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
}
