import gpu from '../gpu-lock.cjs';
import {chromium} from 'playwright-core';
import {Compiler} from 'inkjs/full';
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import ready from '../game-ready.cjs';

const base=process.env.LAB_URL||'http://127.0.0.1:4179';
gpu.acquireGpuLock("story-lab live.js");
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu']});
try {
  const page=await browser.newPage({viewport:{width:430,height:932},hasTouch:true});
  const errors=[];
  page.on('pageerror',e=>{console.error(e.message);errors.push(e.message);});
  await page.goto(base+'/index.html');
  await page.click('#states summary');
  for (const key of ['photo','jonah','letter']) await page.check('input[value='+key+']');
  assert.equal(await page.locator('#states section p').first().innerText(),'→ confirm');
  await page.uncheck('input[value=letter]');
  assert.equal(await page.locator('#states section p').first().innerText(),'→ ∅');
  await page.locator('summary').last().click();
  await page.fill('input[type=search]','A light?');
  await page.selectOption('[name=engine]','storylets');
  await page.selectOption('[name=lang]','zh');
  await page.locator('tbody tr:visible a').click();
  await ready.waitForVoyageFrame(page);
  await page.waitForFunction(()=>window.storyLab?.state.id==='light');
  assert.ok((await page.innerText('#lab-caption')).includes('灯？'));
  assert.equal(await page.evaluate(()=>sailQA.Ledger.name),'story-lab.storylets.4.preview.light.harbour');
  assert.deepEqual(await page.evaluate(()=>storyLab.state.facts),{});
  await page.reload();
  await ready.waitForVoyageFrame(page);
  await page.waitForFunction(()=>window.storyLab?.state.id==='light');
  await page.click('#lab-next');
  await page.waitForFunction(()=>storyLab.state.id==='window');
  console.log('PASS inspector, branch preview, language, ledger, reload, rejoin');
  await page.goto(base+'/index.html');
  await page.click('button[name=new]');
  await ready.waitForVoyageFrame(page);
  await page.tap('#lab-begin');
  await page.waitForFunction(()=>storyLab.state.id==='sail');
  const before=await page.evaluate(()=>[sailQA.rendererInfo.actual,storyLab.state.world.range,sailQA.Snd.ctx.state]);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(1000);
  await page.keyboard.up('KeyD');
  const after=await page.evaluate(()=>storyLab.state.world.range);
  assert.notEqual(before[1],after);
  console.log('interactive',before,after);
  await page.screenshot({path:'output/story-lab/screens/mobile.png'});
  assert.deepEqual(errors,[]);

  // Run the unmodified game's advance() on an external wait with a later learn.
  // Only this private Playwright context gets the synthetic knot.
  const data=new Compiler('EXTERNAL learn(id)\nblocked # wait: arrive cape\n~ learn("after_wait")\nnext\n-> END').Compile().ToJson();
  const script=buildSync({stdin:{contents:"import {Story} from 'inkjs';window.fixture=new Story("+data+");",resolveDir:process.cwd()},bundle:true,write:false});
  await page.addScriptTag({content:script.outputFiles[0].text});
  const observation=await page.evaluate(async()=>{
    const {StoryRunner:runner,StoryDialogue:dialogue,Ledger}=sailQA;
    dialogue.init();
    runner.run={knot:'probe',learned:new Set(),heard:new Set()};
    runner.ink=window.fixture;
    runner.ink.BindExternalFunction('learn',id=>{runner.run.learned.add(id);},false);
    await runner.advance();
    return {waiting:runner.awaited?.type,early:!!Ledger.state.story.facts.after_wait};
  });
  console.log('baseline #731',observation);
} finally {await browser.close();}
