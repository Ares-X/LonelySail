// Replay one short sail and a skipper's fishing session at each charted sea.
// Example: FISHING_VOYAGE_OUTPUT=./output/grounds node tools/fishing-ground-voyages.cjs
// Pass an HTTPS or file URL and optionally region IDs to replay a subset.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const game = new URL(process.argv[2] || pathToFileURL(qaGamePath()));
const output = process.env.FISHING_VOYAGE_OUTPUT;
const voyages = [
  ['cloud-mirror', 'halfbeak', 'float', 'shrimp', 6.25],
  ['rose-swell', 'red-bream', 'lure', 'jig'],
  ['star-tide', 'star-trevally', 'lure', 'spoon'],
  ['flying-fish', 'flying-fish', 'float', 'worm'],
  ['lantern-gyre', 'lanternbelly', 'float', 'shrimp'],
  ['squall-passage', 'atlantic-herring', 'float', 'worm'],
  // Fusiliers take worms; the resident rainbow runners and honeycomb groupers do not.
  ['verdant-atoll', 'fusilier', 'float', 'worm'],
  ['polar-drift', 'pacific-halibut', 'float', 'live-scad']
];

function render() { sailQA.render(); }
async function capture(page, name) {
  await page.evaluate(render);
  if (output) await page.screenshot({path:path.join(output, name+'.png')});
}

// Work from the same left/right and distance indications shown at the rail.
async function aim(page) {
  const message=page.locator('#fish-message');
  const hint=await message.innerText();
  const match=hint.match(/(正前方|左侧|右侧) (\d+) 米/);
  assert.ok(match, hint);
  const range=page.locator('#fish-range');
  const metres=Math.min(Number(await range.getAttribute('max')),Number(match[2]));
  await range.press('Home');
  for (let i=5;i<metres;i++) await range.press('ArrowRight');
  for (let i=0;i<10;i++) {
    const direction=(await message.innerText()).match(/^(左侧|右侧)/)?.[1];
    if (!direction) break;
    await page.locator(direction==='左侧'?'#fish-left':'#fish-right').click();
  }
  return message.innerText();
}

function playCast() {
  const f=sailQA.Fishing, dt=1/30;
  const space=down=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{
    key:' ',code:'Space',bubbles:true,cancelable:true
  }));
  let cue=null, bite=null, hooked=false;
  for(let i=0;i<240*30;i++) {
    if(f.phase==='wait' && f.bottomState==='short' && f.method==='bottom') break;
    if(f.phase==='wait' && !f.take && i>=150*30) break;
    if(f.phase==='retrieve') {
      // Alternate a slow retrieve with short pauses.
      const reel=(i%43)<24;
      if(reel!==f.held) space(reel);
    } else if(f.phase==='bite') {
      bite=f.catchFish.species.name;
      if (f.held) space(false);
      else { space(true); space(false); }
    } else if(f.phase==='fight') {
      hooked=true;
      if(f.canLand && !Number.isFinite(f.rail.netAge)) document.getElementById('fish-land').click();
      const reel=f.held ? f.tension<.72 : f.tension<.46;
      if(reel!==f.held) space(reel);
    } else if(['landed','lost','ready'].includes(f.phase)) break;
    const signal=f.takeCue();
    if(signal && !signal.ready && !cue) cue=signal.text;
    sailQA.step(dt);
  }
  if(f.held) space(false);
  const landed=f.phase==='landed' ? f.catchFish : null;
  return {phase:f.phase, cue, bite, hooked, fish:landed?.species.name,
    id:landed?.species.id, length:landed?.length, kg:landed?.weight,
    biteDepth:landed?.bite.depth, ground:landed?.bite.ground, note:f.message,
    count:landed ? f.records[landed.species.id]?.count : undefined,
    method:f.method,bait:f.baitId,weather:sailQA.fishingConditions().weather};
}

async function castFromRail(page) {
  const aimed=await aim(page);
  await page.locator('#fish-action').click();
  await page.waitForFunction(()=>sailQA.Fishing.phase==='cast');
  return {...await page.evaluate(playCast),aimed};
}

async function acknowledgeCatchNotice(page) {
  // A catch can finish before its diagnostic Ink dialogue has committed the catch fact.
  await page.waitForFunction(()=>sailQA.StoryRunner.idle || !!document.querySelector('#story-dialogue:popover-open'));
  const notice=page.locator('#story-dialogue:popover-open');
  if (!await notice.isVisible()) return;
  const identity=await page.evaluate(()=>{
    const {StoryRunner,StoryDialogue}=sailQA;
    return [StoryRunner.run?.knot,StoryDialogue.lines.length,StoryDialogue.index,StoryDialogue.choices.length];
  });
  assert.deepEqual(identity,['test_catch',1,0,0],'A fishing voyage must not dismiss other story passages');
  assert.equal(await notice.locator('#story-line').innerText(),'测试：钓获。','Only the diagnostic catch notice may be acknowledged');
  await notice.getByRole('button',{name:'继续',exact:true}).click();
  await notice.waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'landed','Acknowledge the notice without automatically recasting');
}

async function survey(browser, [ground,target,method,bait,hour], index) {
  const context=await browser.newContext({viewport:{width:1040,height:650},offline:game.protocol==='file:'});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const url=new URL(game); url.searchParams.set('test','');
    url.searchParams.set('scene',ground); url.searchParams.set('seed',String(31415+index));
    await page.goto(url.href,{timeout:90000,waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.sailQA?.rendererReady,null,{timeout:90000});
    await page.evaluate(render);
    await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded);
    const start=await page.evaluate(hour=>{
      if (hour!==null) sailQA.Weather.hour=hour;
      sailQA.Weather.paused=true;
      return {x:sailQA.Weather.absX(),z:sailQA.Weather.absZ()};
    },hour ?? null);
    await page.keyboard.down('w');
    await page.evaluate(()=>sailQA.warm(1));
    await page.keyboard.up('w');
    const route=await page.evaluate(start=>{
      for(let n=0;n<30*14;n++) sailQA.step(1/30);
      return {route:sailQA.voyage.id,name:sailQA.voyage.region.name,hour:sailQA.Weather.hour,...sailQA.fishingConditions(),
        sailed:Math.hypot(sailQA.Globe.dx(sailQA.Weather.absX()-start.x),sailQA.Weather.absZ()-start.z),grounded:sailQA.Boat.ground,
        bundle:[...document.scripts].map(s=>s.src).find(s=>/game\.[a-f0-9]+\.js/.test(s))};
    },start);
    assert.equal(route.route,ground);
    assert.ok(route.sailed>2 && route.grounded<.01,JSON.stringify(route));
    await capture(page,ground+'-sail');
    await page.locator('#fish-open').click();
    assert.equal(await page.evaluate(()=>sailQA.Fishing.location().id),ground);
    await page.locator('#fish-journal').click();
    await page.locator('#fish-waters').selectOption(ground);
    const entry=page.locator('#fish-records [data-species="'+target+'"] button');
    await entry.click();
    const plan={species:await page.locator('#fish-name').innerText(),facts:await page.locator('#fish-facts').innerText()};
    await page.locator('#fish-track').click();
    await page.locator('#fish-book-close').click();
    await page.locator('#fish-kit').click();
    await page.locator('#fish-method-'+method).click();
    await page.locator('#fish-rod').selectOption(method==='lure'?'spinning':ground==='polar-drift'?'boat':'shore');
    await page.locator('#fish-bait').selectOption(bait);
    if(ground==='polar-drift') await page.locator('#fish-float-depth').selectOption('6');
    const water=await page.locator('#fish-water-note').innerText();
    await page.locator('#fish-kit-done').click();
    const sign=await aim(page);
    await capture(page,ground+'-school');
    let sounding;
    const casts=[];
    if(ground==='polar-drift'){
      await page.locator('#fish-sound').click();
      sounding=await page.evaluate(()=>{
        for(let i=0;i<1100 && sailQA.Fishing.phase==='sound';i++) sailQA.step(1/30);
        return sailQA.FishingLead.marks[0] && sailQA.FishingLead.describe(sailQA.FishingLead.marks[0]);
      });
      assert.ok(sounding);
      await page.locator('#fish-kit').click();
      await page.locator('#fish-method-bottom').click();
      await page.locator('#fish-bait').selectOption('live-scad');
      await page.locator('#fish-kit-done').click();
      const bottom=await castFromRail(page);
      casts.push(bottom);
      if(bottom.phase!=='ready') await page.locator('#fish-action').click();
      assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready');
      // Try the guide's cloudy morning window with a suspended bait once the lead has sounded the site.
      await page.evaluate(()=>{
        sailQA.Weather.init(sailQA.OVR.find(p=>p.name==='阴天'));
        sailQA.Waves.setSea(sailQA.Weather.cur.wind,sailQA.Weather.cur.swell,sailQA.Weather.cur.chop,sailQA.Weather.cur.ripple);
        sailQA.step(1/30);
      });
      assert.equal(await page.evaluate(()=>sailQA.fishingConditions().weather),'cloud');
      await page.locator('#fish-kit').click();
      await page.locator('#fish-method-float').click();
      await page.locator('#fish-bait').selectOption('live-scad');
      await page.locator('#fish-float-depth').selectOption('6');
      await page.locator('#fish-kit-done').click();
    }
    for(let n=0;n<6;n++){
      if(ground==='star-tide' && n>0 && n%2===0) {
        // After two bycatch, follow the tide to fresh water using the helm.
        await page.keyboard.press('f');
        const before=await page.evaluate(()=>sailQA.S.dist);
        await page.keyboard.down('w');
        await page.evaluate(()=>sailQA.warm(2));
        await page.keyboard.up('w');
        await page.evaluate(()=>sailQA.warm(28));
        const moved=await page.evaluate(d=>sailQA.S.dist-d,before);
        assert.ok(moved>4,'The skipper must reach a different patch of water');
        await page.locator('#fish-open').click();
        casts[n-1].sailedToNextCast=moved;
      }
      if(await page.evaluate(()=>sailQA.Fishing.outOfBait)) break;
      const cast=await castFromRail(page);
      casts.push(cast);
      if(cast.fish){
        assert.ok(cast.count && cast.kg>0 && cast.ground===ground,JSON.stringify(cast));
        await acknowledgeCatchNotice(page);
        if(cast.id===target || !casts.slice(0,-1).some(c=>c.fish)) {
          await capture(page,ground+'-landed');
          await page.locator('#fish-journal').click();
          assert.equal(await page.locator('#fish-name').innerText(),cast.fish);
          assert.equal(await page.locator('#fish-detail').getAttribute('data-unlocked'),'true');
          cast.record=await page.locator('#fish-first-note').innerText();
          await page.locator('#fish-book-close').click();
        }
        if(cast.id===target) break;
      }
      if(n<5 && cast.phase!=='ready'){
        assert.ok(['landed','lost'].includes(cast.phase),JSON.stringify(cast));
        await page.locator('#fish-action').click();
        assert.equal(await page.evaluate(()=>sailQA.Fishing.phase),'ready','The original action must rearm the rod');
      }
    }
    assert.deepEqual(errors,[]);
    return {ground,target,seed:31415+index,...route,plan,method,bait,water,sign,sounding,casts};
  } finally {await context.close();}
}

async function main(){
  if(output) fs.mkdirSync(output,{recursive:true});
  const browser=await launchBrowser();
  try{
    const result=[];
    for(const [i,spec] of voyages.entries()) {
      if(process.argv.length>3 && !process.argv.slice(3).includes(spec[0])) continue;
      const row=await survey(browser,spec,i);
      result.push(row);
      console.log(row.name,row.sign,row.casts.map(c=>c.fish||c.note).join(' / '));
      if(output) fs.writeFileSync(path.join(output,row.ground+'.json'),JSON.stringify(row,null,2)+'\n');
    }
    assert.ok(result.length,'No matching charted sea');
    for(const row of result) assert.ok(row.casts.some(c=>c.id===row.target && c.record),
      row.name+' did not land and record '+row.plan.species);
    if(!output) console.log(JSON.stringify(result,null,2));
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
