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
      fs.writeFileSync(path.join(dir,'a-stubborn-smoke.cjs'),[
        "process.on('SIGTERM',()=>{});",
        "console.log('installed SIGTERM handler');",
        "setTimeout(()=>process.exit(7),6500);"
      ].join('\n'));
      fs.writeFileSync(path.join(dir,'b-next-smoke.cjs'),"process.exit(0);\n");
      const result=spawnSync(process.execPath,[entry],{
        env:{...process.env,PLAYWRIGHT_PATH:entry,SMOKE_TIMEOUT_MS:'1000',TMPDIR:dir},
        encoding:'utf8',timeout:4500,killSignal:'SIGKILL'
      });
      assert.ifError(result.error);
      assert.equal(result.status,1);
      assert.match(result.stdout,/a-stubborn-smoke\.cjs/);
      assert.match(result.stderr,/失败.*ETIMEDOUT/);
      assert.match(result.stderr,/a-stubborn-smoke\.cjs\.log/);
      assert.match(result.stderr,/installed SIGTERM handler/);
      assert.match(result.stdout,/b-next-smoke\.cjs\s+通过/);
      assert.match(result.stdout,/通过 1 项，失败 1 项。/);
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  });

test('a passing group does not overwrite or remove the same script’s failing group log', () => {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-runner-groups-'));
  try {
    const tools=path.join(dir,'tools'), runner=path.join(tools,'run-all-smoke.cjs');
    fs.mkdirSync(tools);
    fs.copyFileSync(path.join(__dirname,'run-all-smoke.cjs'),runner);
    fs.writeFileSync(path.join(tools,'smoke-selection.cjs'),
      "exports.pickSmokes=()=>({run:[{name:'web-entry',group:'departure'},{name:'web-entry',group:'website'}],skipped:[]});");
    fs.writeFileSync(path.join(tools,'gpu-lock.cjs'),"exports.acquireGpuLock=()=>({touch(){},release(){}});");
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
      exports.chromium={launch:async()=>({newContext:async()=>({newPage:async()=>page}),close:async()=>{}})};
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

test('the entry smoke server serves the fallback shaders advertised by the built page', async t => {
  const {url, server} = await require('./web-entry-smoke.cjs').startSite();
  t.after(() => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }));
  const html = await (await fetch(url)).text();
  const asset = html.match(/data-glsl="(glsl\.[a-f0-9]+\.json)"/);
  assert.ok(asset, 'entry page must point to the hashed shader bundle');
  const file = asset[1];
  const response = await fetch(new URL(file,url), {signal:AbortSignal.timeout(10000)});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'application/json');
  const {modules, programs} = await response.json();
  assert.ok(Object.keys(modules).length && Object.keys(programs).length);
  assert.equal((await fetch(new URL('missing-fallback.json',url))).status, 404);
});
