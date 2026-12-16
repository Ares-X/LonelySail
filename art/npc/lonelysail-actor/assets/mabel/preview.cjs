'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {createRequire}=require('node:module');
const {createHash}=require('node:crypto');
const assert=require('node:assert/strict');
const digest=b=>createHash('sha256').update(b).digest('hex');
const defaultRoot=path.resolve(__dirname,'../../../../..');
const rendererBlob='6c526e53ad238aa1584b9f5d22207ac8af430adb';
function useMabelMaterial(source){
 const palette='const palette=bytes(data.palette);';
 assert.equal(source.split(palette).length,2);
 const from='   const warm=(light-.62)*.21+(.06*heat-.05);',to='   cb[i]=blue*(lumen-.16*rim)+6*(1-heat);';
 const a=source.indexOf(from),b=source.indexOf(to);
 assert.ok(a>=0&&b>a&&source.indexOf(from,a+from.length)===-1);
 const lighting=`   const ni=i*3, nx=(meshNormals[ni]-127)/126, ny=(meshNormals[ni+1]-127)/126, nz=(meshNormals[ni+2]-127)/126;
   const nSide=nx*cy+nz*sy, ndt=nz*cy-nx*sy;
   const nUp=ny*cp+ndt*sp, nForward=ndt*cp-ny*sp;
   const key=s.mabelKey;
   const direct=clamp((nSide*ca-nUp*sa)*key[0]+(nSide*sa+nUp*ca)*key[1]+nForward*key[2]);
   cr[i]=red*(.59+.46*direct); cg[i]=green*(.61+.35*direct); cb[i]=blue*(.65+.25*direct);`;
 return (source.slice(0,a)+lighting+source.slice(b+to.length)).replace(palette,palette+'\nconst meshNormals=bytes(data.normals);');
}
async function build(root,output,{includeFloat=false}={}){
 const req=createRequire(path.join(root,'package.json')),{build}=req('esbuild'),{mabelHead}=await import('./head.mjs');
 const {model,...sculpture}=mabelHead(root),film=path.join(root,'art/npc/lonelysail-actor/assets/amos/film'),sculpt=path.join(film,'sculpt.js');
 const original=fs.readFileSync(sculpt,'utf8');
 assert.equal(createHash('sha1').update('blob '+Buffer.byteLength(original)+'\0').update(original).digest('hex'),rendererBlob);
 const result=await build({absWorkingDir:__dirname,entryPoints:[includeFloat?'float-preview.entry.js':'actor.js'],bundle:true,format:'iife',globalName:'MabelAuthor',
  write:false,metafile:true,minify:true,target:'es2022',plugins:[{name:'Mabel isolated author plugin',setup(b){
   b.onResolve({filter:/^#mabel-sculpt$/},()=>({path:sculpt}));
   b.onResolve({filter:/^\.\.\/amos\/film\/(paint|timeline)\.js$/},a=>({path:path.join(film,path.basename(a.path))}));
   b.onLoad({filter:/sculpt\.js$/},a=>a.path===sculpt?{loader:'js',contents:useMabelMaterial(original)}:null);
   b.onResolve({filter:/^\.\/(head-geometry\.json|locks\.js)$/},a=>a.importer===sculpt?{path:a.path,namespace:'mabel-sculpture'}:null);
   b.onLoad({filter:/.*/,namespace:'mabel-sculpture'},a=>a.path.endsWith('.json')?{loader:'json',contents:JSON.stringify(model)}
    :{loader:'js',contents:'export function locks(){}'});
  }}]});
 const inputs=Object.keys(result.metafile.inputs);
 assert.ok(inputs.some(v=>v.endsWith('/amos/film/sculpt.js'))&&inputs.some(v=>v.endsWith('/amos/film/paint.js')));
 assert.ok(!inputs.some(v=>/\.(png|svg|jpe?g|mp3|wav)(\?|$)/i.test(v)||v.endsWith('/amos/film/head-geometry.json')||v.endsWith('/amos/film/locks.js')));
 const html=fs.readFileSync(path.join(__dirname,'preview.html'),'utf8').replace('/*MAUD_AUTHOR*/',()=>result.outputFiles[0].text);
 fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,html);
 return {...sculpture,rendererBlob,bytes:Buffer.byteLength(html),sha:digest(html),inputs};
}
module.exports={build,defaultRoot,digest};
if(require.main===module){
 const output=process.argv[2],flag=process.argv.indexOf('--game-root');
 if(!output){console.error('node preview.cjs /output/mabel.html [--game-root path] [--include-float]');process.exit(2);}
 build(flag<0?defaultRoot:path.resolve(process.argv[flag+1]),path.resolve(output),{includeFloat:process.argv.includes('--include-float')})
  .then(r=>console.log(JSON.stringify(r,null,2))).catch(e=>{console.error(e);process.exitCode=1;});
}
