// A local, read-only WebGL startup trace. This diagnostic is never bundled into the game.
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {renderBuild} = require('./build-game.cjs');
const {launchBrowser} = require('./browser.cjs');

const usage = 'Usage: node tools/startup-profile.cjs [--mode=normal|safe] [--rounds=1..10] [--seed=0..9999999] [--angle=swiftshader|metal|d3d11|vulkan|gl] [--headed]';
const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.jpg':'image/jpeg',
  '.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.mp3':'audio/mpeg',
  '.mp4':'video/mp4','.glb':'model/gltf-binary','.svg':'image/svg+xml'};

function options(args) {
  const out = {mode:'normal',rounds:1,seed:1,headed:false};
  const seen = new Set();
  for (const arg of args) {
    if (arg==='--headed' && !seen.has(arg)) {seen.add(arg);out.headed=true;continue;}
    const match = /^--(mode|rounds|seed|angle)=([^=]+)$/.exec(arg);
    if (!match || seen.has(match[1])) throw Error(usage);
    const [,key,value] = match;
    seen.add(key);
    if (key==='angle') {
      if (!['swiftshader','metal','d3d11','vulkan','gl'].includes(value)) throw Error(usage);
      out.angle=value;
      continue;
    }
    if (key==='mode') {
      if (!['normal','safe'].includes(value)) throw Error(usage);
      out.mode=value;
      continue;
    }
    const n=Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n>(key==='rounds'?10:9999999) || (key==='rounds' && n<1)) throw Error(usage);
    out[key]=n;
  }
  return out;
}

async function serve() {
  const files=renderBuild(true);
  const server=http.createServer((request,response)=>{
    const key=new URL(request.url,'http://localhost').pathname.slice(1)||'index.html';
    if (!files.has(key)) return response.writeHead(404).end();
    response.writeHead(200,{'Content-Type':types[path.extname(key)]||'application/octet-stream','Cache-Control':'no-store'}).end(files.get(key));
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>{
    server.close(resolve);
    server.closeAllConnections();
  })};
}

function installProbe() {
  const boot={},calls={},slow=[],top=[];
  window.lonelySailStartupProfile={boot,calls,slow,top};
  let first;
  for (const type of ['webglcontextlost','webglcontextrestored']) {
    document.addEventListener(type,event=>{
      if (event.target?.id!=='c') return;
      // Preserve events across a document reload without altering restoration.
      window.reportLonelySailStartupContext({
        type, atMs:performance.now(), timeOrigin:performance.timeOrigin,
        boot:document.documentElement?.dataset.boot??null
      }).catch(()=>{});
    },true);
  }
  const create=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(kind,...args) {
    const context=create.call(this,kind,...args);
    if (kind==='webgl2' && this.id==='c' && context && !first) {
      first=context;
      boot.context=performance.now();
      window.lonelySailStartupContext=context;
    }
    return context;
  };
  new MutationObserver(()=>{
    const root=document.documentElement, now=performance.now();
    if (root.hasAttribute('data-scene-presented')) boot.sceneSubmitted??=now;
    if (root.dataset.boot==='ready') boot.ready??=now;
    if (root.hasAttribute('data-underway')) boot.underway??=now;
  }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-scene-presented','data-boot','data-underway']});
  if (typeof PerformanceObserver!=='undefined' && PerformanceObserver.supportedEntryTypes.includes('longtask')) {
    new PerformanceObserver(entries=>{
      for (const e of entries.getEntries()) if (e.startTime<(boot.ready??Infinity))
        slow.push({atMs:e.startTime,ms:e.duration});
    }).observe({type:'longtask',buffered:true});
  }
  const proto=WebGL2RenderingContext.prototype;
  const track=['compileShader','linkProgram','getProgramParameter','getActiveUniform',
    'getUniformLocation','getExtension','getParameter','checkFramebufferStatus','generateMipmap','texSubImage3D'];
  for (const method of track) {
    const original=proto[method];
    proto[method]=function(...args) {
      if (this!==first || boot.ready!==undefined) return original.apply(this,args);
      const time=performance.now();
      try {return original.apply(this,args);}
      finally {
        const suffix=method==='getProgramParameter'?args[1]:['getExtension','getParameter'].includes(method)?args[0]:null;
        const name=suffix===null?method:method+':'+suffix;
        const aggregate=calls[name]??={count:0,totalMs:0,maxMs:0};
        const ms=performance.now()-time;
        aggregate.count++;aggregate.totalMs+=ms;aggregate.maxMs=Math.max(aggregate.maxMs,ms);
        if (ms>=10) {
          top.push({name,atMs:time,ms});
          if (top.length>32) {top.sort((a,b)=>b.ms-a.ms);top.length=24;}
        }
      }
    };
  }
}

async function sample(site, config) {
  const browser=await launchBrowser({headless:!config.headed,...(config.angle && {args:['--use-angle='+config.angle,
    ...(config.angle==='swiftshader' ? ['--enable-unsafe-swiftshader'] : [])]})});
  const contextLifecycle=[], navigations=[], start=performance.now();
  const startup=()=>({contextLifecycle:contextLifecycle.slice(),mainNavigationsMs:navigations.slice()});
  try {
    const page=await browser.newPage({viewport:{width:960,height:600},serviceWorkers:'block'});
    const bad=[];
    await page.exposeBinding('reportLonelySailStartupContext',({frame},event)=>{
      if (frame===page.mainFrame() && contextLifecycle.length<24) contextLifecycle.push(event);
    });
    page.on('framenavigated',frame=>{
      if (frame===page.mainFrame() && navigations.length<24) navigations.push(performance.now()-start);
    });
    page.on('pageerror',error=>bad.push(error.message));
    await page.route('**/*',route=>{
      const url=route.request().url();
      const local=url.startsWith(site.url+'/') || url.startsWith('data:') || url.startsWith('blob:'+site.url+'/');
      return local?route.continue():route.abort();
    });
    await page.addInitScript(installProbe);
    const url=new URL(site.url);
    url.searchParams.set('seed',config.seed);
    if (config.mode==='safe') url.searchParams.set('graphics','safe');
    await page.goto(url.href,{waitUntil:'commit'});
    await page.locator('html:is([data-boot=ready],[data-boot=error])').waitFor({state:'attached',timeout:120000});
    const bootState=await page.evaluate(()=>({
      state:document.documentElement.dataset.boot,
      message:document.getElementById('err')?.textContent?.trim(),
      webglCreated:!!window.lonelySailStartupContext
    }));
    if (bootState.state!=='ready') throw Error('Game reported a startup error (WebGL2 context '+
      (bootState.webglCreated?'created':'not created')+'): '+(bootState.message||'no visible message'));
    await page.locator('#launch').press('Enter',{timeout:20000});
    await page.locator('html[data-underway]').waitFor({state:'attached',timeout:30000});
    const result=await page.evaluate(()=>{
      const gl=window.lonelySailStartupContext, sample=window.lonelySailStartupProfile;
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      return {
        renderer:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):null,
        contextStatus:{parallelShaderCompile:!!gl.getExtension('KHR_parallel_shader_compile'),error:gl.getError()},
        bootMs:sample.boot,webglCalls:sample.calls,
        slowCalls:sample.top.sort((a,b)=>b.ms-a.ms).slice(0,12),longTasks:sample.slow
      };
    });
    const {context,sceneSubmitted,ready,underway}=result.bootMs;
    assert.ok(Number.isFinite(context) && context<=sceneSubmitted && sceneSubmitted<=ready && ready<=underway,
      'Expected real frame submission, ready state and departure in order');
    assert.equal(result.contextStatus.error,0);
    assert.deepEqual(bad,[]);
    assert.ok(!contextLifecycle.some(event=>event.type==='webglcontextlost'),'WebGL2 context lost during startup');
    return {browser:browser.version(),...result,startup:startup()};
  } catch (error) {
    error.startup=startup();
    throw error;
  } finally {await browser.close();}
}

async function main() {
  const args=process.argv.slice(2);
  if (args.length===1 && args[0]==='--help') {console.log(usage);return;}
  const config=options(args);
  const server=await serve();
  try {
    for (let round=1;round<=config.rounds;round++) {
      try {
        console.log(JSON.stringify({schema:1,round,config,...await sample(server,config)}));
      } catch (error) {
        console.log(JSON.stringify({schema:1,round,config,error:String(error),startup:error.startup}));
        process.exitCode=1;
      }
    }
  } finally {await server.close();}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
