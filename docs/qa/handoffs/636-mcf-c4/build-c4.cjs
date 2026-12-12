'use strict';
/* Verify fixtures and build confirmations only. Never call browser here. */
const A=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),C=require('node:crypto');
const [mode,...args]=process.argv.slice(2),sha=bytes=>C.createHash('sha256').update(bytes).digest('hex');
const read=f=>fs.readFileSync(f), text=f=>read(f).toString('utf8');
const base='c33475df74a1b98bc827370445f5fae5461c9a5a';
const tarHull='41034c6c1c1a4d38b0ea2ceb030ad41717e442c4682e6397b9268c86228e0b2f', manifest='6357f47e75f145b07c1f1b962c9300bf728686be264c369c352d7668e2290505';
const expected={
 'A.html':'e226e74d4cc7a902ceaa7d7df1d4d4734c59523e26466f1bb35f08a98ec0fcd2',
 'B.html':'44eea1375a225be185788aa9eca1ef00dc7124f437b8014609a9ab7b7b447fdc',
 'starter.glb':tarHull,
};
const relativeManifest='.cache/asset-blobs/manifest-'+manifest+'.json';
function single(s,a,b){A.equal(s.split(a).length,2,a);return s.replace(a,()=>b);}
const dst=(root,f)=>path.join(root,f);
const sourceMirror='src/shaders/wgsl/qa-mcf-mirror.frag.wgsl';
const layouts=async root=>{
 const d=dst(root,'src/shaders/wgsl'), {shippedPrograms}=require(dst(root,'tools/wgsl-sources.cjs'));
 const {reflect}=await import(require('node:url').pathToFileURL(dst(root,'src/render/wgsl-reflect.js')));
 const sources=shippedPrograms(d).modules, m=sources['qa-mcf-mirror.frag.wgsl'], p=sources['qa-mcf.frag.wgsl'];
 A.equal(sha(read(dst(root,sourceMirror))),'052a3224d718dad96d6dd47dc74b293fa960b9fc64bef153e7c87be873d29a2c');
 A.equal(sha(m),'6bc1394198e672952ab9ad9b11b94f95927a6c43605d901fcd71bf6361940e76');
 A.equal(sha(p),'0d1bb50cc1a32ca1088026ed262c0cf711a7a00e98049275b4c69822f0820154');
 A.equal(sha(sources['qa-mcf.vert.wgsl']),'db097a247fd2b4566fd285fd8308a26be09f099e6d525f7f9d8d8373fb33c3c5');
 const bind=reflect(m);A.deepEqual(bind,reflect(p));A.equal(bind.length,7);
 const uniform=bind.find(e=>e.members); A.equal(uniform.size,400);A.equal(uniform.members.length,30);
 return {block:uniform.size,fields:uniform.members.length,bindings:bind.length};
};
function extract(html){
 const m=html.match(/<script type="application\/json" id="voyage-glsl">([^<]*)<\/script>/);
 A.ok(m,'official offline ES300 script missing');return JSON.parse(m[1]);
}
function compare(a,b){
 const name='qa-mcf-mirror.frag.wgsl', before=Object.keys(a.modules),after=Object.keys(b.modules);
 A.equal(before.length,97);A.equal(after.length,98);
 A.deepEqual(after.filter(k=>!Object.hasOwn(a.modules,k)),[name]);
 for(const k of before)A.equal(sha(b.modules[k]),sha(a.modules[k]),'legacy changed '+k);
 const oldPrograms=Object.keys(a.programs);for(const k of oldPrograms)A.deepEqual(a.programs[k],b.programs[k]);
 A.deepEqual(Object.keys(b.programs).filter(k=>!Object.hasOwn(a.programs,k)),['qa-mcf-mirror']);
 A.deepEqual(b.programs['qa-mcf-mirror'],['qa-mcf.vert.wgsl',name]);
 const m=b.modules[name], p=a.modules['qa-mcf.frag.wgsl'], vertex=a.modules['qa-mcf.vert.wgsl'];
 A.equal(sha(vertex),'cf32eb654e4fb18a3be37f379f263bcd5bf75e1829c07f3d3c47abc4595e1f34');
 A.equal(sha(p),'d1f5dd665cbefdeb78f7c215f5eea96d53bb3bc89556d9f51b49850c9a716bac');
 const entry=m.lastIndexOf('\nvoid main() {');A.ok(entry>=0);
 A.equal(sha(m.slice(0,entry)),sha(p.slice(0,p.lastIndexOf('\nvoid main() {'))),'PBR or binding prefix changed');
 const tail=m.slice(entry);
 A.ok(m.startsWith('#version 300 es\n')); A.doesNotMatch(m,/uReflectionPass|gl_SampleMask/);
 A.match(tail,/V\(\);\nif \(\(vSceneWorld\.y < 0\.0\)\) \{\ndiscard;\n\}/);
 return {unmodifiedES300:before.length,totalES300:after.length,mirrorSHA:sha(m)};
}
async function main(){
 if(mode==='assets'){
  const [source,target]=args.map(s=>path.resolve(s));const bytes=read(dst(source,relativeManifest));A.equal(sha(bytes),manifest);
  const files=JSON.parse(bytes).files;A.equal(files.length,47);A.equal(new Set(files.map(x=>x.path)).size,47);
  const save=(r,bytes)=>{const f=dst(target,r);fs.mkdirSync(path.dirname(f),{recursive:true});fs.writeFileSync(f,bytes,{flag:'wx'});};
  save(relativeManifest,bytes);
  for(const e of files){A.match(e.path,/^assets\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.[a-z\d]+$/);
   const f=dst(source,e.path); A.ok(fs.lstatSync(f).isFile());const bytes=read(f);A.equal(bytes.length,e.bytes,e.path);A.equal(sha(bytes),e.sha256,e.path);
   const dest=dst(target,e.path);
   if(fs.existsSync(dest))A.equal(sha(read(dest)),e.sha256,e.path);else save(e.path,bytes);
  } console.log('47/47 exact immutable formal assets; no network');
 }else if(mode==='layout'){
  console.log(await layouts(path.resolve(args[0])));
 }else if(mode==='patch'){
  const root=path.resolve(args[0]), shader=dst(root,sourceMirror), props=dst(root,'src/render/props.js');
  const old=text(shader), p=text(props);
  const frag=single(single(old,'    uReflectionPass: f32,\n',''),'    if (unnamed.uReflectionPass > 0.5f) && (vSceneWorld.y < 0f) {\n        discard;\n    }','    if vSceneWorld.y < 0f { discard; }');
  A.equal(sha(frag),'052a3224d718dad96d6dd47dc74b293fa960b9fc64bef153e7c87be873d29a2c');
  const product=single(p,"  if (mirrorMcf) setU(P, 'uReflectionPass', 1);\n",'');
  fs.writeFileSync(shader,frag);fs.writeFileSync(props,product);
  console.log(await layouts(root));
 }else if(mode==='build'){
  const [root,html]=args.map(s=>path.resolve(s));const {renderBuild}=require(dst(root,'tools/build-game.cjs'));
  fs.writeFileSync(html,renderBuild(false,{diagnostics:true}).get('lonelysail.html'),{flag:'wx'});
 }else if(mode==='seal'){
  const [packageDir,r1,out,c4root]=args.map(s=>path.resolve(s)), get=(r,s)=>read(dst(r,s));
  for(const [name,x] of Object.entries(expected))A.equal(sha(get(r1,name)),x,'Exact reference '+name);
  const {stockTools,baseTree,packageLock,qaTrees}=JSON.parse(text(dst(packageDir,'reference.json')));
  const keep={base,baseTree,packageLock}; const blocks=await layouts(c4root);
  const c=compare(extract(text(dst(r1,'B.html'))),extract(text(dst(out,'C4.html'))));
  const outFiles={'C4.html':sha(get(out,'C4.html')),'cpu-receipt.json':null};
  const receipt={status:'CPU-compiled, not native',base,unmodifiedES300:c.unmodifiedES300,totalES300:c.totalES300,
    candidateFragment:'6bc1394198e672952ab9ad9b11b94f95927a6c43605d901fcd71bf6361940e76'};
  const evidence=JSON.stringify({...receipt,...blocks,mirrorES300:c.mirrorSHA,exactReferences:expected},null,2);
  outFiles['cpu-receipt.json']=sha(evidence);
  for(const [root,n,obj] of [[r1,'seal.json',{...keep,stockTools,qaTrees,files:expected}],[out,'cpu-receipt.json',evidence],[out,'seal.json',{...keep,previousQaTrees:qaTrees,c4:receipt,files:outFiles}]]){
   fs.writeFileSync(dst(root,n),typeof obj==='string'?obj:JSON.stringify(obj,null,2),{flag:'wx'});
  }
  console.log(evidence);
 }else throw Error('Use assets, patch, build or seal mode');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
module.exports={extract,compare};
