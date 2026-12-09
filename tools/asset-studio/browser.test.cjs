'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const {chromium}=require('playwright-core');
const path=require('node:path');

test('online Studio gallery, real images, deep link and no-WebGPU state', {timeout:90000}, async t=>{
  const root=path.resolve(__dirname,'../..');
  const child=spawn(process.execPath,['tools/build-assets.cjs','--serve'],{cwd:root,stdio:['ignore','pipe','pipe']});
  t.after(()=>child.kill());
  let output='';
  await new Promise((resolve,reject)=>{
    child.stdout.on('data',chunk=>{output+=chunk;if(output.includes('http://127.0.0.1:4174/'))resolve();});
    child.stderr.on('data',chunk=>{output+=chunk;});
    child.once('error',reject);child.once('exit',code=>reject(Error('Studio server exited '+code+': '+output)));
  });
  const browser=await chromium.launch({channel:'chrome',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  await page.addInitScript(()=>Object.defineProperty(navigator,'gpu',{value:undefined,configurable:true}));
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto('http://127.0.0.1:4174/');
  await page.locator('#title').getByText('黑珍珠号').waitFor();
  await page.waitForFunction(()=>document.querySelector('#hero').naturalWidth>0);
  assert.ok(await page.locator('#thumbs button').count()>1);
  await page.locator('#thumbs button').nth(1).click();
  assert.match(await page.locator('#caption').textContent(),/泻湖/);
  await page.locator('#search').fill('green-sea-turtle');
  assert.equal(await page.locator('#list button').count(),1);
  await page.locator('#list button').click();
  await page.waitForURL('**/?asset=green-sea-turtle');
  await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('不支持 WebGPU'));
  assert.match(await page.locator('#meta').textContent(),/green-sea-turtle/);
  await page.reload();
  await page.waitForFunction(()=>document.querySelector('#meta').textContent.includes('green-sea-turtle'));
  assert.deepEqual(errors,[]);
});
