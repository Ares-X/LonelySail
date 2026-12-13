// Engine only, no voyage, rendering, storage, network or audio in the timed section.
import {chromium} from 'playwright-core';
import {buildSync} from 'esbuild';
import {readFileSync,cpSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {cpus} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Compiler} from 'inkjs/full';
import {compileYarn} from './yarn-compile.js';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const read=file=>readFileSync(file,'utf8');
const scratch=mkdtempSync(join(tmpdir(),'sail-bench-'));
cpSync('storylets.storylets',join(scratch,'storylets.storylets'),{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
console.log(cpus()[0].model,process.version,'Chrome',browser.version());
try {
  for (const [name,file] of [['ink','compiled.json'],['storylets','storylets-bundle.json'],['yarn','compiled-yarn.json']]) {
    const builds=[], source=read(file);
    const compile=name==='ink'?()=>new Compiler(read('prologue.ink')).Compile().ToJson():
      name==='yarn'?()=>JSON.stringify(compileYarn(read('prologue.yarn'))):
      ()=>execFileSync(process.env.STORYLET_CLI||'storyletengine',['export','storylets.storylets'],{cwd:scratch});
    for (let i=0;i<5;i++) {
      const t=performance.now();
      compile();
      builds.push(performance.now()-t);
    }
    if (name==='storylets' && read(join(scratch,file))!==source) throw Error('Rebuild changed '+file);
    const bundle=buildSync({absWorkingDir:process.cwd(),entryPoints:[name+'.js'],bundle:true,minify:true,globalName:'engine',
      write:false,format:'iife',target:'es2022'}).outputFiles[0].contents;
    const page=await browser.newPage();
    const session=await page.context().newCDPSession(page);
    await page.addScriptTag({content:Buffer.from(bundle).toString()});
    const metrics=await page.evaluate(source=>{
      const factory=Object.values(window.engine)[0];
      const times={parse:[],init:[],next:[],path:[]};
      const now=()=>performance.now();
      for(let i=0;i<55;i++){
        let t=now();
        for(let j=0;j<20;j++) JSON.parse(source);
        const parse=(now()-t)/20;
        t=now();
        const runs=Array.from({length:10},()=>factory());
        const init=(now()-t)/10;
        t=now();
        let count=0;
        for (const run of runs) {
          let node;
          do {
            node=run.next(node?.choices?i%2:undefined);
            count++;
          } while(node.id!=='end');
        }
        const path=(now()-t)/10;
        if(i>=5) for (const [key,value] of Object.entries({parse,init,next:path*10/count,path})) times[key].push(value);
      }
      window.retain=()=>window.instances=Array.from({length:100},()=>{
        const vm=factory();
        while(vm.next().id!=='answer') { /* reach the branch */ }
        return vm;
      });
      return Object.fromEntries(Object.entries(times).map(([k,a])=>{
        a.sort((a,b)=>a-b);
        return [k,[a[24],a[47]].map(v=>+v.toFixed(5))];
      }));
    },source);
    async function heap() {
      await session.send('HeapProfiler.collectGarbage');
      return (await session.send('Runtime.getHeapUsage')).usedSize;
    }
    const before=await heap();
    await page.evaluate(()=>{window.retain();});
    const heapDelta=(await heap())-before;
    console.log(name,JSON.stringify({json:Buffer.byteLength(source),bundle:bundle.length,gzip:gzipSync(bundle).length,
      buildMs:+builds.sort((a,b)=>a-b)[2].toFixed(2),...metrics,heldBytes:Math.round(heapDelta/100)}));
    await page.close();
  }
} finally {await browser.close();rmSync(scratch,{recursive:true});}
