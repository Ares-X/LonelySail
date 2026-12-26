'use strict';

const assert=require('node:assert/strict');
const {execFileSync,spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {test}=require('node:test');

test('a timed-out smoke cannot block the next test or the failure summary',
  {skip:process.platform==='win32'?'Requires a process that can ignore SIGTERM':false},()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-runner-test-'));
    try {
      const entry=path.join(dir,'run-all-smoke.cjs');
      fs.copyFileSync(path.join(__dirname,'run-all-smoke.cjs'),entry);
      const reportReady="require('node:fs').writeFileSync(__filename+'.ready',String(process.pid));";
      fs.writeFileSync(path.join(dir,'a-stubborn-smoke.cjs'),[
        "process.on('SIGTERM',()=>{});",
        "console.log('installed SIGTERM handler');",
        reportReady,
        "setTimeout(()=>process.exit(7),6500);"
      ].join('\n'));
      fs.writeFileSync(path.join(dir,'b-next-smoke.cjs'),reportReady+"\nprocess.exit(0);\n");
      // Wait for the fixture, not the runner: its real 1 s deadline still starts when spawn returns.
      const handshake=path.join(dir,'fixture-ready.cjs');
      fs.writeFileSync(handshake,`
        const {existsSync}=require('node:fs');
        const {basename,join}=require('node:path');
        const children=require('node:child_process'), spawn=children.spawn;
        const clock=new Int32Array(new SharedArrayBuffer(4));
        children.spawn=(command,args,options)=>{
          const child=spawn(command,args,options);
          const fixture=basename(args[0]);
          if(fixture==='a-stubborn-smoke.cjs'||fixture==='b-next-smoke.cjs'){
            const ready=join(__dirname,fixture+'.ready'), deadline=performance.now()+2500;
            while(!existsSync(ready)){
              if(performance.now()>=deadline){
                child.kill('SIGKILL');
                throw Error('Timeout fixture did not report startup readiness: '+fixture);
              }
              Atomics.wait(clock,0,0,10);
            }
          }
          return child;
        };
      `);
      const result=spawnSync(process.execPath,['--require',handshake,entry],{
        env:{...process.env,PLAYWRIGHT_PATH:entry,SMOKE_TIMEOUT_MS:'1000',TMPDIR:dir},
        encoding:'utf8',timeout:4500,killSignal:'SIGKILL'
      });
      assert.ifError(result.error);
      assert.equal(result.status,1);
      assert.match(result.stdout,/a-stubborn-smoke\.cjs/,result.stderr);
      assert.match(result.stderr,/失败.*ETIMEDOUT/);
      assert.match(result.stderr,/a-stubborn-smoke\.cjs\.log/);
      assert.match(result.stderr,/installed SIGTERM handler/);
      assert.match(result.stdout,/b-next-smoke\.cjs\s+通过/);
      assert.match(result.stdout,/通过 1 项，失败 1 项。/);
      for(const fixture of ['a-stubborn-smoke.cjs','b-next-smoke.cjs']){
        const pid=Number(fs.readFileSync(path.join(dir,fixture+'.ready'),'utf8'));
        assert.throws(()=>process.kill(pid,0),{code:'ESRCH'});
      }
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  });

test('a passing group does not overwrite or remove the same script’s failing group log', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-runner-groups-'));
  try {
    const tools=path.join(dir,'tools'), runner=path.join(tools,'run-all-smoke.cjs');
    fs.mkdirSync(tools);
    fs.copyFileSync(path.join(__dirname,'run-all-smoke.cjs'),runner);
    fs.copyFileSync(path.join(__dirname,'smoke-browser.cjs'),path.join(tools,'smoke-browser.cjs'));
    fs.writeFileSync(path.join(tools,'smoke-selection.cjs'),
      "exports.pickSmokes=()=>({run:[{name:'web-entry',group:'departure'},{name:'web-entry',group:'website'}],skipped:[]});");
    fs.writeFileSync(path.join(tools,'gpu-lock.cjs'),"exports.acquireGpuSlot=()=>({touch(){},release(){}});");
    fs.writeFileSync(path.join(tools,'build-game.cjs'),'');
    fs.writeFileSync(path.join(tools,'web-entry-smoke.cjs'),
      "console.log(process.env.SMOKE_GROUP);process.exit(process.env.SMOKE_GROUP==='departure'?1:0);");
    const git=(...args)=>execFileSync('git',args,{cwd:dir,stdio:'ignore'});
    git('init','-q');
    git('-c','user.name=CI test','-c','user.email=ci@example.test','commit','-q','--allow-empty','-m','test baseline');
    git('update-ref','refs/remotes/origin/release/next','HEAD');
    const result=spawnSync(process.execPath,[runner,'--changed'],{cwd:dir,
      env:{...process.env,SMOKE_BASE:'HEAD',TMPDIR:dir,PLAYWRIGHT_PATH:runner},encoding:'utf8',timeout:5000});
    assert.ifError(result.error);
    assert.equal(result.status,1);
    assert.match(result.stdout,/通过 1 项，失败 1 项。/);
    const logDir=fs.readdirSync(dir).find(name=>name.startsWith('lonely-sail-smoke-'));
    const failed=path.join(dir,logDir,'web-entry-smoke.cjs.departure.log');
    assert.match(result.stderr,/web-entry-smoke\.cjs\.departure\.log/);
    assert.equal(fs.readFileSync(failed,'utf8').trim(),'departure');
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
});

test('shader diagnostic CLI distinguishes incomplete, failed, negative control and complete runs', async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-diagnose-test-'));
  const entry=path.join(dir,'tools/webgpu/diagnose.cjs');
  const playwright=path.join(dir,'playwright.cjs');
  try {
    // Run the production CLI and the script from its generated HTML. Only the browser transport
    // and GPU are replaced, so these terminal-state checks run on a machine without a GPU.
    fs.mkdirSync(path.dirname(entry),{recursive:true});
    fs.copyFileSync(path.join(__dirname,'webgpu/diagnose.cjs'),entry);
    fs.copyFileSync(path.join(__dirname,'browser.cjs'),path.join(dir,'tools/browser.cjs'));
    fs.writeFileSync(path.join(dir,'tools/webgpu/run.cjs'),'exports.webgpuArgs=()=>[];');
    fs.writeFileSync(path.join(dir,'tools/wgsl-sources.cjs'),`
      exports.shippedPrograms=()=>({
        modules:{
          'test.vert.wgsl':'@vertex\\nfn main() -> @builtin(position) vec4<f32> {\\n  return vec4<f32>(0.0);\\n}',
          'test.frag.wgsl':'@fragment\\nfn main() -> @location(0) vec4<f32> {\\n  return vec4<f32>(1.0);\\n}'
        },
        programs:['first','interrupted','last'].map(id=>({id,vert:'test.vert.wgsl',frag:'test.frag.wgsl'}))
      });
    `);
    fs.writeFileSync(playwright,`
      const fs=require('node:fs'), vm=require('node:vm');
      const scenario=process.env.DIAGNOSE_TEST_SCENARIO;
      if (scenario==='snapshot-hung') {
        const realSetTimeout=global.setTimeout;
        global.setTimeout=(fn,ms,...args)=>realSetTimeout(fn,ms===3000?1:ms,...args);
      }
      let lose, stalled, throwsInPop=false, scopes=0;
      const pipelineStalled=new Promise(resolve=>{stalled=resolve;});
      const device={
        lost:new Promise(resolve=>{lose=resolve;}),
        pushErrorScope:()=>{scopes++;},
        popErrorScope:async()=>{
          if (scopes===0) {
            if (scenario==='throw') throw Error('second pop would mask the loss');
            throw Error('unbalanced validation scope');
          }
          scopes--;
          if (throwsInPop) {throwsInPop=false;throw new Error('Instance dropped in popErrorScope');}
          return null;
        },
        createShaderModule:({code,label})=>({
          invalid:code.includes('+ true'),
          getCompilationInfo:async()=>({messages:code.includes('+ true') || (scenario==='module-failure' && label==='test.frag.wgsl') ?
            [{type:'error',lineNum:1,linePos:1,message:'test compiler rejected shader'}]:[]})
        }),
        createRenderPipelineAsync:async desc=>{
          const {label,fragment}=desc;
          if (scenario==='lost' && label==='interrupted') {
            lose({reason:'unknown',message:'device disconnected during a pending pipeline'});
            return new Promise(()=>{});
          }
          if ((['hung','unreachable','snapshot-hung'].includes(scenario)) && label==='interrupted') {
            stalled();
            return new Promise(()=>{});
          }
          if (scenario==='throw' && label==='interrupted') throwsInPop=true;
          if ((fragment.module.invalid && scenario!=='control-resolved') || (label==='interrupted' && scenario==='pipeline-failure')) {
            throw Object.assign(new Error('bad test pipeline'),{reason:'validation'});
          }
        }
      };
      const pre={textContent:''};
      const document={getElementById:()=>pre,body:{dataset:{}}};
      const gpu={wgslLanguageFeatures:[],requestAdapter:async()=>scenario==='no-adapter' ? null : ({
        features:[],limits:{},requestDevice:async()=>device
      }),getPreferredCanvasFormat:()=> 'rgba8unorm'};
      let context;
      const page={
        goto:async url=>{
          const html=fs.readFileSync(new URL(url),'utf8');
          context=vm.createContext({document,location:{protocol:'file:'},navigator:{
            userAgent:'diagnose subprocess test', gpu:scenario==='no-gpu' ? undefined : gpu
          }});
          vm.runInContext(html.split('<script>')[1].split('</script>')[0],context);
        },
        waitForFunction:async()=>{
          if (['hung','unreachable','snapshot-hung'].includes(scenario)) {
            await pipelineStalled;
            throw Error('fixture simulated host timeout');
          }
          for(let i=0;i<50;i++) {
            if ('done' in document.body.dataset) return;
            await new Promise(resolve=>setTimeout(resolve,1));
          }
          throw Error('fixture timed out waiting for completion');
        },
        locator:()=>({innerText:async()=>pre.textContent}),
        evaluate:async fn=>{
          if (scenario==='unreachable') throw Error('target was closed');
          if (scenario==='snapshot-hung') return new Promise(()=>{});
          if (scenario==='short-summary') vm.runInContext('shaderCheckResult.pipelines.pop()',context);
          return vm.runInContext('('+fn.toString()+')()',context);
        }
      };
      exports.chromium={launch:async()=>({newContext:async()=>({newPage:async()=>page,addInitScript:async()=>{}}),close:async()=>{}})};
    `);
    const cases=[
      ['throw',2,/Instance dropped in popErrorScope/,/unchecked pipelines: interrupted, last/],
      ['lost',2,/device disconnected during a pending pipeline/,/unchecked pipelines: interrupted, last/],
      ['hung',2,/fixture simulated host timeout/,/unchecked pipelines: interrupted, last/],
      ['unreachable',2,/could not retrieve shader diagnostic results: target was closed/,/unconfirmed pipelines: first, interrupted, last/],
      ['snapshot-hung',2,/could not retrieve shader diagnostic results: snapshot timed out/,/unconfirmed pipelines: first, interrupted, last/],
      ['no-gpu',3,/navigator\.gpu: missing/,/unchecked modules: test\.vert\.wgsl, test\.frag\.wgsl/],
      ['module-failure',1,/test\.frag\.wgsl: FAILED/,/1 modules OK \/ 1 failed, 3 pipelines OK \/ 0 failed/],
      ['pipeline-failure',1,/interrupted: FAILED/,/2 pipelines OK \/ 1 failed/],
      ['no-adapter',3,/adapter: none/,/unchecked pipelines: first, interrupted, last/],
      ['short-summary',2,/summary: 2 modules OK \/ 0 failed, 3 pipelines OK \/ 0 failed/,/unchecked pipelines: last/],
      ['control-resolved',4,/pipeline: resolved \(unexpected\)/,/negative control failed/],
      ['complete',0,/pipeline rejected with:/,/summary: 2 modules OK \/ 0 failed, 3 pipelines OK \/ 0 failed/]
    ];
    for(const [scenario,code,...patterns] of cases) await t.test(scenario,()=>{
      const result=spawnSync(process.execPath,[entry,'--run'],{
        env:{...process.env,PLAYWRIGHT_PATH:playwright,DIAGNOSE_TEST_SCENARIO:scenario},encoding:'utf8',timeout:5000
      });
      assert.ifError(result.error);
      const output=result.stdout+result.stderr;
      assert.equal(result.status,code,output);
      for(const pattern of patterns) assert.match(output,pattern);
    });
    await t.test('HTML-only generation stays successful without a browser',()=>{
      const result=spawnSync(process.execPath,[entry],{
        env:{...process.env,PLAYWRIGHT_PATH:playwright,DIAGNOSE_TEST_SCENARIO:'no-gpu'},encoding:'utf8',timeout:5000
      });
      assert.ifError(result.error);
      assert.equal(result.status,0,result.stdout+result.stderr);
      assert.match(result.stdout,/output\/webgpu\/shader-check\.html/);
      assert.doesNotMatch(result.stdout,/unchecked|summary/);
    });
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
});

test('explicit smoke keywords select before the local cap without silently accepting typos',{timeout:3000},async()=>{
  const {EventEmitter}=require('node:events');
  const vm=require('node:vm');
  const selection=require('./smoke-selection.cjs');
  const source=fs.readFileSync(path.join(__dirname,'run-all-smoke.cjs'),'utf8');
  // These are #858's actual merge paths; renderer-recovery is eligible but not in the default three.
  const graphics=['src/render/coordinator.js','src/render/startup.js','src/startup/voyage.js',
    'src/voyage/temple-view.js','tools/startup-smoke.cjs'];
  const inventory=['startup-smoke.cjs','castoff-smoke.cjs','harbour-scene-smoke.cjs',
    'observer-smoke.cjs','renderer-recovery-smoke.cjs','webgl2-fallback-smoke.cjs',
    'web-entry-smoke.cjs','wiki-smoke.cjs','render-quality-check.cjs','deck-cargo-smoke.cjs','light-cycle-review.cjs'];
  const root=path.join(__dirname,'fixture'), tools=path.join(root,'tools');
  async function invoke(args,files=graphics,failed=[]) {
    const stop={}, log=[], children=[], automatic=[], timers=[];
    let finish, now=0;
    const finished=new Promise(resolve=>{finish=resolve;});
    const proc={argv:[process.execPath,path.join(tools,'run-all-smoke.cjs'),...args],
      execPath:process.execPath,env:{SMOKE_BASE:'fixture',PLAYWRIGHT_PATH:'fixture',CHROME_CHANNEL:'chrome-beta'},
      exit(code){finish(code);throw stop;},set exitCode(code){finish(code);}};
    const host={
      './smoke-selection.cjs':selection,
      './gpu-lock.cjs':{acquireGpuSlot(){automatic.push('lock');now+=15*60000;return{touch(){},release(){}};}},
      'node:child_process':{
        execFileSync(command,[verb]){
          if(command==='git'){
            if(verb==='diff')return files.join('\0');
            assert.equal(verb,'ls-files');return '';
          }
          assert.equal(command,process.execPath);assert.equal(path.basename(verb),'build-game.cjs');automatic.push('build');now+=60000;
          return '';
        },
        spawn(command,[script],options){
          assert.equal(command,process.execPath);const name=path.basename(script);
          children.push([name,options.env.SMOKE_GROUP??null,options.env.CHROME_CHANNEL]);
          const child=new EventEmitter();
          setImmediate(()=>child.emit('close',failed.includes(name)?13:0,null));
          return child;
        }
      },
      'node:fs':{
        readdirSync:()=>inventory,existsSync:name=>inventory.includes(path.basename(name)),
        mkdtempSync:()=>path.join(root,'logs'),openSync:()=>1,closeSync(){},unlinkSync(){},rmdirSync(){},
        readFileSync:()=>'fixture failure'
      }
    };
    try {
      vm.runInNewContext(source,{
        require:name=>host[name]??require(name),process:proc,__dirname:tools,
        console:{log:line=>log.push(line),error:line=>log.push(line)},Date:{now:()=>now},
        setTimeout(work,ms){timers.push(ms);return setTimeout(work,ms);},clearTimeout,setInterval,clearInterval
      });
    } catch(error) {if(error!==stop)throw error;}
    return {status:await finished,children,automatic,log,timers};
  }

  const explicit=await invoke(['--changed','renderer-recovery'],graphics,['renderer-recovery-smoke.cjs']);
  assert.equal(explicit.status,1);
  assert.deepEqual(explicit.children,[['renderer-recovery-smoke.cjs',null,'chrome-beta']]);
  assert.deepEqual(explicit.automatic,['lock','build']);
  // A 15-minute queue costs nothing; the one-minute build under the lock does.
  assert.equal(explicit.timers[0],9*60000);
  assert.match(explicit.log.join('\n'),/退出码 13[\s\S]*通过 0 项，失败 1 项/);

  const normal=await invoke(['--changed']);
  assert.deepEqual(normal.children.map(([name])=>name),['startup-smoke.cjs','castoff-smoke.cjs','harbour-scene-smoke.cjs']);
  const retired=await invoke(['--changed'],['tools/retired-smoke.cjs',...graphics]);
  assert.deepEqual(retired.children,normal.children);
  await assert.rejects(invoke(['--changed'],['tools/sounding-smoke.cjs']),/Missing selected smoke script: sounding-smoke/);
  const choose=['renderer-recovery, startup','harbour-scene','webgl2-fallback'];
  const selected=await invoke(['--changed',...choose]);
  assert.deepEqual(selected.children.map(([name,group])=>[name,group]),[
    ['startup-smoke.cjs',null],['harbour-scene-smoke.cjs','web'],['renderer-recovery-smoke.cjs',null]
  ]);
  const list=await invoke(['--changed','--list',...choose]);
  assert.equal(list.status,0);assert.deepEqual([list.children,list.automatic],[[],[]]);
  assert.match(list.log.join('\n'),/renderer-recovery-smoke\.cjs/);
  assert.match(list.log.join('\n'),/其余用例需另跑.*webgl2-fallback/);

  for(const spelling of [['renderer-recoverry'],['renderer-recovery','startup-typo'],[',']]){
    const miss=await invoke(['--changed',...spelling]);
    assert.equal(miss.status,2);assert.deepEqual([miss.children,miss.automatic],[[],[]]);
  }
  const wiki=await invoke(['--changed','wiki-smoke.cjs']);
  assert.equal(wiki.status,0);assert.deepEqual([wiki.children,wiki.automatic],[[],[]]);
  assert.match(wiki.log.join('\n'),/未运行.*不适用/);
  const wikiOnly=await invoke(['--changed','wiki'],['website/ost-player.js']);
  assert.deepEqual([wikiOnly.status,wikiOnly.automatic,wikiOnly.children[0][0]],[0,[],'wiki-smoke.cjs']);
  const empty=await invoke(['--changed'],[]);
  assert.deepEqual([empty.status,empty.children,empty.automatic,empty.log],[0,[],[],['这些改动没有对应的浏览器冒烟。']]);

  const nothingExplicit=await invoke(['--changed','renderer-recovery'],[]);
  assert.deepEqual([nothingExplicit.status,nothingExplicit.children,nothingExplicit.automatic],[0,[],[]]);
  assert.match(nothingExplicit.log.join('\n'),/未运行.*不适用/);

  const all=await invoke([]);
  assert.deepEqual([all.status,all.automatic,all.children.map(([name])=>name)],[0,[],inventory.slice().sort()]);
  const full=await invoke(['deck-cargo render-quality','light-cycle-review']);
  assert.equal(full.status,0);assert.deepEqual(full.automatic,[]);
  assert.deepEqual(full.children.map(([name])=>name),['deck-cargo-smoke.cjs','light-cycle-review.cjs','render-quality-check.cjs']);
  const listAll=await invoke(['--list']);
  assert.equal(listAll.status,0);assert.deepEqual([listAll.children,listAll.automatic],[[],[]]);
  assert.ok(listAll.log.includes('deck-cargo-smoke.cjs'));
});

test('fish market closes its voyage context before the parent retires the browser, including on navigation failure',async()=>{
  const vm=require('node:vm'), mod={exports:{}};
  const source=fs.readFileSync(path.join(__dirname,'fish-market-smoke.cjs'),'utf8');
  const host={
    './qa-build.cjs':{qaGamePath:()=>'/unused/fish-market.html'},
    './browser.cjs':{}, './fishing-smoke.cjs':{}, './fleet-fixture.cjs':{}
  };
  vm.runInNewContext(source,{module:mod,require:name=>host[name]??require(name),process:{argv:[]}});
  const failed=Error('navigation failed before the first port control');
  const events=[];
  let closing,finish;
  const beganClose=new Promise(resolve=>{closing=resolve;});
  const closed=new Promise(resolve=>{finish=resolve;});
  const page={on(){},async goto(){events.push('goto');throw failed;}};
  const context={async newPage(){return page;},async addInitScript(){},async close(){events.push('context.close');closing();await closed;}};
  const browser={async newContext(){return context;}};
  const voyage=mod.exports.checkMarketVoyage(browser);
  const recorded=assert.rejects(voyage,error=>error===failed);
  let returned=false;
  const settled=recorded.then(()=>{returned=true;});
  await Promise.race([beganClose,settled]);
  assert.deepEqual(events,['goto','context.close']);
  assert.equal(returned,false,'the parent must not retire the browser while this context is closing');
  finish();
  await settled;
});

test('a dead smoke client leaves the supervisor responsible through browser exit and profile removal', async t => {
  const {EventEmitter}=require('node:events');
  const {superviseBrowsers}=require('./smoke-browser.cjs');
  const profile=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-profile-'));
  const stub=path.join(profile,'fake-playwright.cjs');
  fs.writeFileSync(stub,'exports.chromium={}');
  const previous=process.env.PLAYWRIGHT_PATH;
  t.after(()=>{
    if (previous===undefined) delete process.env.PLAYWRIGHT_PATH;
    else process.env.PLAYWRIGHT_PATH=previous;
    delete require.cache[stub];
    fs.rmSync(profile,{recursive:true,force:true});
  });
  process.env.PLAYWRIGHT_PATH=stub;
  const browser={spawnargs:['--user-data-dir='+profile],exitCode:null,signalCode:null};
  const client=new EventEmitter();
  const retire=superviseBrowsers(client);
  let killed=false;
  require(stub).chromium.launchServer=async()=>({
    process:()=>browser, wsEndpoint:()=>'local',
    close:async()=>{throw Error('injected failure before close');},
    kill:async()=>{killed=true;browser.signalCode='SIGKILL';}
  });
  client.emit('message',{id:1,options:{}});
  const [held]=await retire();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(killed,true);
  assert.equal(held.cleaned(),false);
  fs.rmSync(profile,{recursive:true});
  await held.done;
  assert.equal(held.cleaned(),true);
});

test('a standalone smoke passes its browser options through, awaits cleanup and keeps its error exit',async()=>{
  const {runInNewContext}=require('node:vm');
  const source=fs.readFileSync(require.resolve('./browser.cjs'),'utf8');
  for(const failure of [null,'launch','run','close']) {
    const trace=[],messages=[],module={exports:{}};
    const process={env:{PLAYWRIGHT_PATH:'fixture'},platform:'darwin',exitCode:0};
    const browser={newContext:async opts=>{trace.push(opts.locale);return {addInitScript:async()=>{}};},async close(){
      await Promise.resolve();trace.push('close');if(failure==='close')throw Error('close');
    }};
    const chromium={async launch(opts){
      assert.equal(opts.channel,'other');
      assert.equal(opts.args[0],'--mute-audio');
      trace.push('launch');if(failure==='launch')throw Error('launch');return browser;
    }};
    runInNewContext(source,{module,process,require:name=>{
      assert.equal(name,'fixture');return {chromium};
    },console:{error:error=>messages.push(error.message)}});
    await module.exports.runBrowserSmoke(async received=>{
      assert.equal(received,browser);trace.push('run');
      await received.newContext({locale:'en-US'});
      if(failure==='run')throw Error('run');
    },{channel:'other',args:['--mute-audio']});
    assert.deepEqual(trace,failure==='launch'?['launch']:['launch','run','en-US','close']);
    assert.deepEqual(messages,failure?[failure]:[]);
    assert.equal(process.exitCode,failure?1:0);
  }
});
