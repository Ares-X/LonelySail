/* A moved ship's log cannot be cashed out from its old tab. The last handover reopens the postal line. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {mkdir}=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(qaGamePath()).href+'?test';
async function post(page) {
  await page.locator('#port-open').click();
  await page.getByRole('button',{name:'海上邮栈',exact:true}).click();
}
async function shoot(page,file) {
  const dir=process.env.MAIL_PORT_PHOTOS;
  if (!dir) return;
  await mkdir(dir,{recursive:true});
  await page.screenshot({path:path.join(dir,file+'.jpg'),quality:89});
}
(async()=>{
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const context=await browser.newContext({viewport:{width:1100,height:760}});
    const first=await context.newPage(),second=await context.newPage();
    const errors=[]; for (const p of [first,second]) p.on('pageerror',e=>errors.push(e.message));
    await first.goto(game); await first.evaluate(()=>sailQA.Ledger.ready.then(()=>sailQA.render()));
    await post(first); await shoot(first,'邮栈寻艇信');
    // A saved second voyage, with the crew aboard at the pier. Sea trials cover acquiring that state.
    await first.evaluate(async()=>{
      const port=sailQA.HARBOURS[0], owner=sailQA.Freight.owner, hull=sailQA.MailboatWater.spawn('squall',48);
      Object.assign(hull,{x:port.x,z:port.z,anchorX:port.x,anchorZ:port.z});
      const trip={id:'wind-watch-return',owner,route:'squall',stage:'tow',line:'short',hull,seq:1,
        bearings:[],guess:null,snubber:true,rest:false,boat:sailQA.voyagePosition()};
      await sailQA.Ledger.change(d=>{
        d.offshoreMail.log.mirror={id:'mirror-first',route:'mirror',outcome:'tow',port:'cape',pay:44,bearings:2};
        d.offshoreMail.active=structuredClone(trip);
      });
      sailQA.OffshoreMail.trip=trip; sailQA.PortOffice.refresh();
    });
    assert.ok(await first.locator('[data-mail-office=land]').isEnabled());
    await second.goto(game); await second.evaluate(()=>sailQA.Ledger.ready.then(()=>true)); await post(second);
    await second.locator('[data-mail-office=resume]').click();
    await second.waitForFunction(()=>sailQA.OffshoreMail.live?.stage==='tow');
    const stale=await first.evaluate(async()=>{
      try {await sailQA.OffshoreMail.act('land');return false;} catch {return true;}
    });
    assert.ok(stale,'former helm cannot deliver a log taken over by the second tab');
    const before=await second.evaluate(()=>sailQA.Ledger.state.coins);
    await second.locator('[data-mail-action=land]').click();
    await second.locator('#port-office[open] [data-relay=start-sound]').waitFor();
    assert.match(await second.locator('.mail-receipt').innerText(),/修好的艇/);
    assert.equal(await second.evaluate(()=>sailQA.Ledger.state.coins),before+380);
    await shoot(second,'修复邮路后的第一班');
    await second.reload(); await second.evaluate(()=>sailQA.Ledger.ready.then(()=>true)); await post(second);
    assert.equal(await second.locator('[data-relay=start-mirror]').count(),1);
    await second.getByText('翻看两封回执',{exact:true}).click();
    assert.match(await second.locator('.offshore-post details').innerText(),/一袋迟到的信/);
    assert.match(await second.locator('.offshore-post details').innerText(),/风口换班/);
    await second.setViewportSize({width:390,height:844}); await shoot(second,'手机邮班柜台');
    assert.deepEqual(await second.evaluate(()=>[sailQA.Ledger.state.coins,Object.keys(sailQA.Ledger.state.offshoreMail.log).length,sailQA.Ledger.state.offshoreMail.active]),[before+380,2,null]);
    assert.deepEqual(errors,[]); console.log('通过双标签接续、末次交接、两封回执、一次入账与邮班开放。');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
