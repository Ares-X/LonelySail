// Play the same flow against local Worker/SQLite or the published staging site.
'use strict';
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium, devices} = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {renderBuild} = require('./build-game.cjs');

async function serve(handler) {
  const server=http.createServer(handler);
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>server.close()};
}

async function localSite() {
  const {default:worker}=await import('../backend/worker.mjs');
  const {openTestD1}=await import('../backend/test-support/d1.mjs');
  const db=openTestD1();
  const calls=[];
  const env={DB:db,CHALLENGE_SECRET:'local-browser-test-secret-minimum-32-bytes'};
  const api=await serve(async (req,res)=>{
    try {
      const chunks=[];
      for await (const chunk of req) chunks.push(chunk);
      const body=chunks.length ? Buffer.concat(chunks) : undefined;
      calls.push({path:req.url,method:req.method});
      const answer=await worker.fetch(new Request(api.origin+req.url,{method:req.method,headers:req.headers,body}),env);
      res.writeHead(answer.status,Object.fromEntries(answer.headers));
      res.end(Buffer.from(await answer.arrayBuffer()));
    } catch (error) {
      res.writeHead(500).end();
      console.error(error);
    }
  });
  const savedApi=process.env.LONELYSAIL_COMMUNITY_API;
  process.env.LONELYSAIL_COMMUNITY_API=api.origin;
  const files=renderBuild(true);
  if (savedApi===undefined) delete process.env.LONELYSAIL_COMMUNITY_API;
  else process.env.LONELYSAIL_COMMUNITY_API=savedApi;
  const types={'.js':'text/javascript','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.webp':'image/webp',
    '.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.mp4':'video/mp4','.css':'text/css'};
  const site=await serve((req,res)=>{
    const file=new URL(req.url,site.origin).pathname.slice(1) || 'index.html';
    if (!files.has(file)) return res.writeHead(404).end();
    res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(files.get(file));
  });
  env.ALLOWED_ORIGIN=site.origin;
  return {url:site.origin,api:api.origin,calls,close:()=>{ site.close(); api.close(); db.close(); }};
}

async function ready(page,url) {
  await page.bringToFront();
  await page.goto(url,{waitUntil:'commit',timeout:90000});
  await page.locator('html[data-boot=ready]').waitFor({state:'attached',timeout:90000});
}
async function hitControl(page,selector,touch=true) {
  const hit=await page.waitForFunction(selector=>{
    const button=document.querySelector(selector);
    if (!button || button.disabled) return false;
    button.scrollIntoView({block:'nearest',inline:'nearest'});
    const box=button.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2;
    return box.width && box.height && button.contains(document.elementFromPoint(x,y)) && {x,y};
  },selector,{polling:100,timeout:90000});
  const {x,y}=await hit.jsonValue();
  await hit.dispose();
  if (touch) await page.touchscreen.tap(x,y);
  else await page.mouse.click(x,y);
}
async function setConsent(page,expected,touch=false) {
  const selector='#sea-bottles-enabled';
  // Require the pointer to hit the actual, enabled checkbox; do not bypass the UI.
  await hitControl(page,selector,touch);
  assert.equal(await page.locator(selector).isChecked(),expected);
}
async function open(page,touch=false) {
  await page.bringToFront();
  if (!await page.locator('#chart').evaluate(dialog=>dialog.open)) {
    if (touch) await hitControl(page,'#chart-open');
    else await page.keyboard.press('g');
  }
  await page.locator('#chart[open]').waitFor({state:'attached',timeout:90000});
  if (touch) await hitControl(page,'#sea-bottles-open');
  else await page.locator('#sea-bottles-open').press('Enter');
  await page.locator('#sea-bottles[open]').waitFor();
}
async function status(page,message) {
  await page.waitForFunction(message=>document.getElementById('sea-bottles-status').textContent.includes(message),message);
}

(async()=>{
  const deployed=process.env.LONELYSAIL_COMMUNITY_TEST_URL || process.env.LONELYSAIL_STAGING_URL;
  const fixture=deployed ? null : await localSite();
  const site=deployed || fixture.url;
  const url=new URL('/?nostart',site).href;
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin' ? ['--use-angle=metal'] : []});
  try {
    const captain=await browser.newPage(), visitor=await browser.newPage(devices['Pixel 7']);
    const errors=[], calls=[];
    for (const page of [captain,visitor]) {
      page.on('pageerror',error=>errors.push(error.message));
      page.on('request',request=>{ if (new URL(request.url()).pathname.startsWith('/v1/')) calls.push(request.url()); });
    }
    await ready(captain,url);
    await open(captain);
    assert.equal(await captain.locator('#sea-bottles-enabled').isChecked(),false);
    assert.equal(await captain.locator('#sea-bottles-controls').isVisible(),false);
    assert.equal(calls.length,0);
    await setConsent(captain,true);
    assert.equal(calls.length,0,'Consent leaves identity and network idle');
    if (fixture) assert.equal(fixture.calls.length,0);
    const caption='海上预生产验收 '+crypto.randomUUID()+' <b>帆</b>';
    await captain.locator('#sea-bottles-message').fill(caption);
    await captain.locator('#sea-bottles-send').click();
    await status(captain,'已投放漂流瓶');

    await ready(visitor,url);
    await open(visitor,true);
    await setConsent(visitor,true,true);
    await visitor.locator('#sea-bottles-nearby').click();
    await status(visitor,'附近海域');
    const remote=visitor.locator('#sea-bottles-list li').filter({hasText:caption});
    await remote.waitFor();
    assert.equal(await remote.locator('b').count(),0,'Anonymous text stays literal');
    await remote.getByRole('button',{name:'标到海图'}).click();
    await visitor.locator('#chart[open]').waitFor();
    assert.equal(await visitor.locator('#chart-destination').textContent(),'共享航点');
    await open(visitor,true);
    await visitor.locator('#sea-bottles-nearby').click();
    await remote.waitFor();
    await remote.getByRole('button',{name:'举报'}).click();
    await status(visitor,'已提交举报');
    assert.equal(await remote.count(),0);

    await ready(captain,url);
    await open(captain);
    assert.equal(await captain.locator('#sea-bottles-enabled').isChecked(),true,'Consent persists locally');
    await captain.locator('#sea-bottles-mine').click();
    await status(captain,'我的漂流瓶');
    const own=captain.locator('#sea-bottles-list li').filter({hasText:caption});
    await own.getByRole('button',{name:'撤回'}).click();
    await status(captain,'已撤回漂流瓶');
    assert.equal(await own.count(),0);
    await setConsent(captain,false);
    assert.equal(await captain.locator('#sea-bottles-controls').isVisible(),false);

    await visitor.bringToFront();
    const api=new URL(calls[0]).origin;
    await visitor.route(api+'/v1/bottles?*',route=>route.fulfill({
      status:429,headers:{'Access-Control-Allow-Origin':new URL(site).origin,'Retry-After':'60'}
    }));
    await visitor.locator('#sea-bottles-nearby').click();
    await status(visitor,'请求已达限额');
    await visitor.unroute(api+'/v1/bottles?*');
    await visitor.route(api+'/v1/bottles?*',route=>route.abort('internetdisconnected'));
    await visitor.locator('#sea-bottles-nearby').click();
    await status(visitor,'可以继续航行');
    await visitor.locator('#sea-bottles .panel-close').click();
    await visitor.locator('#chart .panel-close').click();
    if (!await visitor.locator('html[data-underway]').count()) await visitor.locator('#launch').tap();
    const distance = () => document.querySelector('#status').textContent.match(/已航 ([\d.]+ (?:米|海里))/)?.[1];
    const before = await visitor.evaluate(distance);
    await visitor.waitForFunction(previous => {
      const travelled = document.querySelector('#status').textContent.match(/已航 ([\d.]+ (?:米|海里))/)?.[1];
      return document.documentElement.hasAttribute('data-underway') && travelled && travelled!==previous;
    },before);
    assert.deepEqual(errors,[]);
    console.log('Two browser contexts passed consent, publish, discovery, chart, report, withdrawal and failure fallback.');
  } finally {
    await browser.close();
    fixture?.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
