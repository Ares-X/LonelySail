import ready from '../game-ready.cjs';
import gpu from '../gpu-lock.cjs';
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import drive from './world-drive.cjs';
const {sailToCape,leaveCape}=drive;
import cues from './compiled-cues.json' with {type:'json'};
const base=process.env.LAB_URL||'http://127.0.0.1:4179';
gpu.acquireGpuLock("story-lab play.js");
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu']});
const output='output/story-lab/screens';
mkdirSync(output,{recursive:true});
const names=process.argv.length>2?process.argv.slice(2):['ink','storylets','yarn'];
try {
  for (const engine of names) {
    const page=await browser.newPage({viewport:{width:1120,height:700}});
    page.setDefaultTimeout(20000);
    const errors=[];
    const voices=[],music=[];
    if (process.env.FULL) {
      await page.exposeFunction('recordLabSound',(type,id)=>{(type==='voice'?voices:music).push(id);});
      await page.addInitScript(()=>{
        const speak=speechSynthesis.speak.bind(speechSynthesis);
        speechSynthesis.speak=utterance=>{
          window.recordLabSound('voice',window.storyLab?.state.id);
          speak(utterance);
        };
        const play=HTMLMediaElement.prototype.play;
        HTMLMediaElement.prototype.play=function() {
          if(this.src.includes('/ost/')) {
            this.addEventListener('playing',()=>console.info('OST playing',window.storyLab?.state.id),{once:true});
            window.recordLabSound('ost',window.storyLab?.state.id);
          }
          return play.call(this);
        };
      });
    }
    page.on('pageerror',e=>{if (!errors.length) console.error(e);errors.push(e.message);});
    page.on('console',m=>{if (m.type()==='error' || m.text().startsWith('sail') || m.text().startsWith('OST')) console.log(m.text().slice(0,180));});
    const read=()=>page.evaluate(()=>window.storyLab?.state);
    const wait=id=>page.waitForFunction(id=>window.storyLab && !storyLab.state.busy && storyLab.state.id===id,id);
    const shot=async id=>{
      await page.evaluate(()=>window.sailQA.render());
      await page.waitForTimeout(150);
      await page.screenshot({path:output+'/'+engine+'-'+id+'.png'});
    };
    try {
      await page.goto(base+'/play.html?test&new=1&engine='+engine+'&act=1');
      await ready.waitForVoyageFrame(page);
      await wait('black');
      await page.click('#lab-begin');
      if (!process.env.FULL) await page.click('#lab-skip');
      await wait('hand');
      await page.waitForTimeout(1250);
      await shot('hand');
      if (!process.env.FULL) await page.click('#lab-skip');
      await wait('sail');
      await shot('sail');
      console.log('Renderer',await page.evaluate(()=>[sailQA.rendererInfo.actual]));
      const reload=async id=>{
        if (!process.env.RESTORE) return;
        const before=await read();
        assert.equal(before.id,id);
        await page.reload();
        await ready.waitForVoyageFrame(page);
        await wait(id);
        const after=await read();
        for(const key of ['answer','events','facts','claims','wait']) assert.deepEqual(after[key],before[key],key);
        console.log('RESTORE',id);
      };
      await reload('sail');
      await sailToCape(page,65);
      await page.evaluate(()=>storyLab.checkpoint());
      await reload('sail');
      assert.deepEqual((await read()).facts,{});
      console.log(engine,await sailToCape(page));
      await wait('call');
      await page.click('#lab-next');
      await wait('line');
      await page.click('#lab-next');
      await wait('tie');
      assert.equal((await read()).facts.cape_moored,undefined);
      await shot('tie');
      await page.click('#lab-action');
      await wait('aboard');
      await shot('aboard');
      for(let step=0;step<48;step++){
        await page.waitForFunction(()=>!storyLab.state.busy);
        const {id}=await read();
        if (['aboard','towel','answer','nothing','light','captain','release'].includes(id)) await reload(id);
        if(id==='towel' && engine!=='storylets') {
          await page.click('#lab-lang');
          assert.ok((await page.innerText('#lab-caption')).includes(cues[id].zh));
        }
        console.log(engine,id);
        if (['towel','still','log','captain','wrong','bailed','release'].includes(id)) await shot(id);
        if(id==='answer') await page.click('#lab-choice-'+(Number(engine==='storylets') ^ Number(!!process.env.REVERSE)));
        else if (id==='release') break;
        else if (!process.env.FULL || !cues[id].ms) await page.click(cues[id].ms?'#lab-skip':'#lab-next');
        await page.waitForFunction(id=>!storyLab.state.busy && storyLab.state.id!==id,id);
      }
      await page.click('#lab-action');
      await wait('depart');
      console.log(await leaveCape(page));
      await wait('title');
      await page.waitForTimeout(400);
      await page.evaluate(()=>storyLab.checkpoint());
      await reload('title');
      await page.waitForTimeout(3000);
      await page.evaluate(()=>{for(let i=0;i<36;i++) sailQA.step(.04);});
      await shot('title');
      if (!process.env.FULL) await page.click('#lab-skip');
      await wait('end');
      assert.ok((await read()).facts.prologue_complete);
      assert.deepEqual(errors,[]);
      assert.equal(await page.evaluate(()=>sailQA.Weather.paused),false);
      if(process.env.FULL) {
        console.log('Audio calls',voices,music);
        assert.deepEqual(voices,['captain','three','six','eight']);
        assert.ok(music.length && music.every(id=>id==='title'));
      }
      console.log('PASS',engine);
      if (process.env.RESTORE) for(const act of [2,3,4,5,6,7,8]) {
        await page.goto(base+'/play.html?test&new=1&engine='+engine+'&act='+act);
        await ready.waitForVoyageFrame(page);
        await wait(act===8?'release':Object.keys(cues).find(k=>cues[k].act===act));
        assert.deepEqual((await read()).facts,{});
        assert.equal(await page.evaluate(()=>sailQA.Ledger.name),'story-lab.'+engine+'.'+act+'.harbour');
        console.log('PREVIEW',act);
      }
    } catch(error) {
      console.log(await read(),await page.evaluate(()=>[location.href,document.documentElement.dataset.boot,document.body.innerText.slice(-250)]));
      await page.screenshot({path:output+'/error.png'});
      throw error;
    } finally {await page.close();}
  }
} finally {await browser.close();}
