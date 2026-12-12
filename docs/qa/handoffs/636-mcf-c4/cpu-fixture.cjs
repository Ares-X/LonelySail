const fs=require('node:fs'), path=require('node:path'), A=require('node:assert/strict'), cp=require('node:child_process'), C=require('node:crypto'), os=require('node:os'), Module=require('node:module');
const sha=x=>C.createHash('sha256').update(x).digest('hex'), blob=x=>C.createHash('sha1').update('blob '+Buffer.byteLength(x)+'\0'+x).digest('hex');
const [base,r1,r2,c3]=process.argv.slice(2), root=path.resolve(base), abs=s=>path.resolve(root,s);
const tar=(file,member)=>cp.execFileSync('tar',['xOf',file,'./'+member],{maxBuffer:20*1024*1024});
const tree=new Map(),get=(file)=>tree.get(file)??fs.readFileSync(abs(file),'utf8');
for(const [arc,p] of [[r1,'B.patch'],[r2,'C-r2-only.patch'],[c3,'C3-over-R2.patch']]){
 const s=tar(arc,p).toString('utf8');
 for(const part of s.split(/^diff --git a\/[^\n]+$/m).slice(1)){
  const f=part.match(/^\+\+\+ b\/(.+)$/m)[1];
  const [_,prior,after]=part.match(/^index ([a-f0-9]+)\.\.([a-f0-9]+)/m);
  const fresh=/^--- \/dev\/null$/m.test(part);
  const old=fresh?'':get(f);
  if(!fresh) A.equal(blob(old),prior,'source '+f);
  const a=old.split('\n');A.equal(a.pop(),'');
  let offset=0;
  for(const chunk of part.split(/^@@ /m).slice(1)){
   const lines=chunk.split('\n'),h=lines.shift().match(/^-(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/);
   const oldLines=lines.filter(l=>l[0]==='-'||l[0]===' ').map(l=>l.slice(1)),newLines=lines.filter(l=>l[0]==='+'||l[0]===' ').map(l=>l.slice(1));
   A.equal(oldLines.length,h[2]===undefined?1:+h[2],'old hunk size '+f);A.equal(newLines.length,h[4]===undefined?1:+h[4],'new hunk size '+f);
   const start=Math.max(0,+h[1]-1)+offset;
   A.deepEqual(a.splice(start,oldLines.length,...newLines),oldLines,'hunk '+f);
   offset+=newLines.length-oldLines.length;
  }
  const value=a.join('\n')+'\n';A.equal(blob(value),after,'result '+f);tree.set(f,value);
 }
}
const qpath='src/shaders/wgsl/';
const cand=new Map(tree), v=get(qpath+'qa-mcf.vert.wgsl'),frag=get(qpath+'qa-mcf.frag.wgsl'),
 mirror=frag.replace('    let _e13 = pc_fragColor;\n    return _e13;', '    if vSceneWorld.y < 0f { discard; }\n    let _e13 = pc_fragColor;\n    return _e13;');
const c3mirror=get(qpath+'qa-mcf-mirror.frag.wgsl');
A.equal(c3mirror.replace('    uReflectionPass: f32,\n','').replace('    if (unnamed.uReflectionPass > 0.5f) && (vSceneWorld.y < 0f) {\n        discard;\n    }','    if vSceneWorld.y < 0f { discard; }'),mirror);
A.equal(sha(mirror),'052a3224d718dad96d6dd47dc74b293fa960b9fc64bef153e7c87be873d29a2c');
const writeLine="  if (mirrorMcf) setU(P, 'uReflectionPass', 1);\n";
A.equal(get('src/render/props.js').split(writeLine).length,2);
cand.set('src/render/props.js',get('src/render/props.js').replace(writeLine,''));
cand.set(qpath+'qa-mcf-mirror.frag.wgsl',mirror);
const shader=require(abs('tools/minify-wgsl.cjs'));
A.equal(sha(shader.minify(mirror)),'6bc1394198e672952ab9ad9b11b94f95927a6c43605d901fcd71bf6361940e76');
const es=require(abs('node_modules/esbuild'));
const compare=(a,b)=>A.deepEqual(a,b);
const overrides=(overlay,{stripQaWrites=false}={})=>({name:'sealed in-memory source overlay',setup(b){
 b.onResolve({filter:/^\.\/qa-mcf.*\.wgsl$/},args=>{ const p=path.resolve(args.resolveDir,args.path);if(overlay.has(path.relative(root,p)))return {path:p}; });
 b.onLoad({filter:/\.[ct]?js$|\.wgsl$/},args=>{
   const rel=path.relative(root,args.path); if(!overlay.has(rel))return;
   return {contents:args.path.endsWith('.wgsl')?shader.minify(overlay.get(rel)):overlay.get(rel),loader:args.path.endsWith('.wgsl')?'text':'js'};
 });
}});
const script=tar(c3,'test-pass-local.cjs').toString('utf8');
const runScript=async (overlay,scheme)=>{
 let code=script.replace("const asset=fs.readFileSync('starter.glb');","const asset=globalThis.__sealedGlb;")
               .replace("plugins:[plugin]","plugins:[plugin,globalThis.__sealedOverlay]")
               .replace("scheme==='split'","isSplit").replaceAll("scheme==='split'","isSplit")
               .replace("const [arg,scheme]=process.argv.slice(2), root=path.resolve(arg);","const [arg,scheme]=process.argv.slice(2), root=path.resolve(arg), isSplit=['c4','split'].includes(scheme);")
               .replace("if(isSplit) A.deepEqual(ws,", "if(scheme==='split') A.deepEqual(ws,")
               .replace(' console.log(JSON.stringify(capture,null,2));',' return capture;')
               .replace(/main\(\)\.catch.*$/m,'return main();');
 A.ok(code.includes('else A.deepEqual(ws,[]);'));A.ok(code.includes('const model=(material)=>'));
 const sim=await new Function('require','process','globalThis','Buffer',code)(require,{...process,argv:['node','fixture',root,scheme]},globalThis,Buffer);
 return sim;
};
;(async()=>{
 const match=(l,r)=>A.deepEqual(l,r);const original=globalThis.fetch;
 globalThis.__sealedGlb=tar(r1,'starter.glb');globalThis.__sealedOverlay=overrides(tree);
 const b=await runScript(tree,'split');
 globalThis.fetch=original;globalThis.__sealedOverlay=overrides(cand);
 const c=await runScript(cand,'c4');
 match(b.beforeProbe,[]);match(c.beforeProbe,[]);match(b.boot,c.boot);match(b.old,c.old);
 match(b.mainKeys,c.mainKeys);match(b.mirrorKeys,c.mirrorKeys);match(b.uploads,c.uploads);match(b.encounteredKeys,c.encounteredKeys);
 match(b.afterProbe[0],c.afterProbe[0]);match(b.afterProbe[1].shader[0],c.afterProbe[1].shader[0]);
 A.equal(b.afterProbe[1].bytes[1],416);A.equal(c.afterProbe[1].bytes[1],400);
 A.ok(c.stateTable.every(x=>x.writes===0));A.equal(b.stateTable.filter(x=>x.writes>0).length,2);
 const {reflect}=await import(abs('src/render/wgsl-reflect.js')); const aRef=reflect(shader.minify(frag)),cRef=reflect(shader.minify(mirror));
 match(cRef,aRef);A.equal(cRef.length,7);A.equal(cRef.find(b=>b.members).members.length,30);
 const eag=new Map(cand), pgm='src/render/programs.js';
 const out=eag.get(pgm).replace('export { PR };','void PR.qaMcf;\nexport { PR };');A.notEqual(out,eag.get(pgm));eag.set(pgm,out);
 globalThis.fetch=original;globalThis.__sealedOverlay=overrides(eag);
 await A.rejects(runScript(eag,'c4'),(error)=>{A.equal(error.code,'ERR_ASSERTION');A.equal(error.actual,1);A.equal(error.expected,0);return true;});
 console.log(JSON.stringify({eagerNegative:'pre-probe count 1, blocked by existing 0 assertion',patchBlobsMatched:tree.size,classification:'actual official source + minifier, same signed fixture, esbuild native onLoad overlay, CPU host boundary only; no GL compile/raster',caseCount:c.stateTable.length,legacyCases:c.old.length,firstUse:{c3:b.beforeProbe,c4:c.beforeProbe,legacyBoot:c.boot},programs:c.afterProbe,stateTable:c.stateTable,before:b.stateTable},null,2));
})().catch(error=>{console.error(error.stack);process.exitCode=1});
