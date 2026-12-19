// Offline browser smoke for the rain manuscript. No game boot or account access.
import assert from 'node:assert/strict';
import {mkdirSync, readFileSync} from 'node:fs';
import {chromium} from 'playwright-core';
const dir='output/story-desk';
mkdirSync(dir,{recursive:true});
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
try {
  const page=await browser.newPage({viewport:{width:1350,height:850},offline:true});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(4000);
  await page.goto(new URL('../../output/story-desk/index.html',import.meta.url).href);
  const click=(action,key)=>page.locator('[data-action="'+action+'"]'+(key?'[data-key="'+key+'"]':'')).first().click();
  const view=key=>page.locator('nav [data-key="'+key+'"]').click();
  const text=selector=>page.locator(selector).innerText();
  const shot=name=>page.screenshot({path:dir+'/'+name+'.png'});
  await page.selectOption('#book','rain');
  await shot('home');
  await click('source');
  assert.match(await text('dialog'),/=== hearth/);
  await click('close');
  await click('scene','followed');
  assert.match(await text('.inspector'),/A light\?/);
  await page.fill('#search','记不起来');
  assert.match(await text('main'),/remember/);
  await view('lines');
  assert.equal(await page.locator('.line').count(),24);
  await click('group','选项');
  assert.equal(await page.locator('.line').count(),2);
  for (const [action,n] of [['export',24],['voice',4]]) {
    if(action==='voice') await view('assets');
    const pending=page.waitForEvent('download');
    await click(action);
    const file=await (await pending).path();
    assert.equal(readFileSync(file,'utf8').split('\r\n').length,n+1);
  }
  await view('cast');
  await click('person','ruth');
  assert.match(await text('.inspector'),/父女/);
  await view('plan');
  await click('group','支线');
  assert.equal(await page.locator('.beat').count(),4);
  await view('history');
  assert.match(await text('main'),/32 年前/);
  await view('clues');
  assert.match(await text('main'),/船志与梦游信/);
  await view('bridge');
  assert.match(await text('main'),/类型冲突/);
  await view('tasks');
  await page.check('input[value=cape_arrival]');
  assert.match(await text('main'),/进行中/);
  await page.check('input[value=cape_moored]');
  assert.match(await text('main'),/已完成/);
  await shot('tasks');
  await click('reset');
  for(const choice of ['memory','follow']){
    await page.locator('header button').click();
    const waits=[];
    for(let i=0;i<60;i++) {
      const controls=await text('#controls');
      if(controls.includes('排演结束')) break;
      if(controls.includes('模拟事件')) {
        waits.push(controls.split(' · ')[1]);
        if(waits.length===1) assert.equal(await text('#changes'),'尚无新增记录');
      }
      if(await page.locator('[data-action=choose]').count()){
        if(choice==='memory') await shot('choice');
        await click('choose',choice);
      } else await click('next');
    }
    assert.deepEqual(waits,['arrived','canTie','moored','released','departed']);
    assert.equal(await text('#controls'),'排演结束');
    assert.equal((await text('#status')).match(/已完成/g).length,5);
    const transcript=await text('#transcript');
    assert.ok(transcript.includes(choice==='memory'?'Nothing at all?':'A light?'));
    assert.ok(transcript.includes('The Ninth Light'));
    await click('close');
    assert.doesNotMatch(await text('main'),/已完成/);
  }
  assert.equal(await page.evaluate(()=>localStorage.length),0);
  await page.setViewportSize({width:390,height:844});
  await view('graph');
  await page.locator('.inspector button[data-action=play]').click();
  assert.ok(await page.locator('dialog').isVisible());
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  console.log('PASS offline desktop & mobile viewport, source, search, exports, relationships, plan, preview gates, 2 branches and 5 tasks');
} finally {await browser.close();}
