'use strict';
const assert=require('node:assert/strict');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {qaGamePath}=require('./qa-build.cjs');
const {launchBrowser}=require('./browser.cjs');
const {renderBuild}=require('./build-game.cjs');

async function main(){
  const files=renderBuild(true,{previewWebsite:false});
  const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.woff2':'font/woff2','.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg','.glb':'model/gltf-binary'};
  const server=http.createServer((req,res)=>{
    const key=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
    const file=files.get(key);
    if(file===undefined)return res.writeHead(404).end();
    res.writeHead(200,{'content-type':mime[path.extname(key)]||'application/octet-stream'}).end(file);
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  const browser=await launchBrowser();
  try{
    for(const origin of ['http://127.0.0.1:'+server.address().port+'/',pathToFileURL(qaGamePath()).href]){
      for(const [safe,failures,expected] of [[true,2,3],[true,99,4],[false,99,1]]){
        const page=await browser.newPage({viewport:{width:720,height:440}});
        try{
          let documents=0;
          page.on('framenavigated',f=>{if(f===page.mainFrame())documents++;});
          await page.addInitScript(failures=>{
            const native=HTMLCanvasElement.prototype.getContext;
            window.gameContextAttempts=0;
            HTMLCanvasElement.prototype.getContext=function(type,...args){
              if(type==='webgl2'&&this.id==='c'&&++window.gameContextAttempts<=failures)return null;
              return native.call(this,type,...args);
            };
          },failures);
          await page.goto(origin+'?seed=1'+(safe?'&graphics=safe':''),{waitUntil:'commit'});
          if(failures===2){
            if(!origin.startsWith('http'))await page.waitForFunction(()=>window.sailQA?.rendererReady&&sailQA.gl&&!sailQA.gl.isContextLost(),null,{polling:100,timeout:90000});
            await page.locator('html[data-boot=ready][data-scene-presented]').waitFor({state:'attached',timeout:90000});
          }else{
            await page.locator('html[data-boot=error]').waitFor({state:'attached',timeout:30000});
            assert.match(await page.locator('#err').textContent(),safe?/已尝试以低显存模式.*无法建立 WebGL 2/:/当前无法建立 WebGL 2/);
            assert.equal(await page.locator('#err button').count(),1);
          }
          assert.equal(await page.evaluate(()=>window.gameContextAttempts),expected);
          assert.equal(documents,1,'bounded retry neither reloads nor loops');
          console.log(JSON.stringify({format:origin.startsWith('http')?'web':'offline',safe,failures,expected,documents}));
        }finally{await page.close();}
      }
    }
  }finally{await browser.close();server.closeAllConnections();server.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
