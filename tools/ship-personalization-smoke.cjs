'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const assert=require('node:assert/strict');
const {grantFixtureHull}=require('./fleet-fixture.cjs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const game=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test';
const names={sloop:'夜潮',corsair:'Marea Alta',junk:'<b>青湾</b>',catamaran:'آفتاب', 'black-pearl':'极夜船 🌙'};

async function ready(page) {
  await page.waitForFunction(()=>window.sailQA?.rendererReady && sailQA.Ledger.loaded,undefined,{timeout:90000});
  // Dock pixel transfers are covered separately. Keep this test on form input,
  // keyboard navigation and real archive persistence on the standalone page.
  await page.evaluate(()=>{sailQA.showDockModels=()=>{};});
}
async function openFleet(page) {
  await page.keyboard.press('b');
  await page.locator('#fleet[open]').waitFor();
}
async function aboard(page,id) {
  await grantFixtureHull(page,id);
  await openFleet(page);
  await page.locator('#fleet-list [data-ship="'+id+'"]').click();
  await page.locator('#fleet[open]').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>sailQA.Boat.ship.id),id);
  await openFleet(page);
}
async function editName(page,name) {
  await page.locator('#fleet-name').fill(name);
  await page.locator('#fleet-name').press('Enter');
}

async function desktop(page) {
  await page.goto(game); await ready(page);
  const originals=await page.evaluate(()=>Object.fromEntries(sailQA.FLEET.map(ship=>[ship.id,ship.name])));
  await openFleet(page);
  const before=await page.locator('#fleet .ship-name').allTextContents();
  assert.deepEqual(new Set(before),new Set(Object.values(originals)));
  assert.equal(await page.locator('#fleet-name').inputValue(),'');
  await editName(page,'水'.repeat(25));
  assert.match(await page.locator('#fleet-identity-status').textContent(),/最多 24/);
  assert.equal(await page.evaluate(()=>sailQA.Shipyard.displayName(sailQA.Boat.ship)),originals[await page.evaluate(()=>sailQA.Boat.ship.id)]);
  await page.keyboard.press('Escape');
  await page.locator('#fleet[open]').waitFor({state:'hidden'});
  await openFleet(page);
  assert.equal(await page.locator('#fleet-name').inputValue(),'');
  await page.locator('#fleet .panel-close').click();

  for (const [id,name] of Object.entries(names)) {
    await aboard(page,id);
    await editName(page,'  '+name+'  ');
    await page.waitForFunction(expected=>sailQA.Shipyard.displayName(sailQA.Boat.ship)===expected,name);
    const card=page.locator('#fleet [aria-pressed=true] .ship-name');
    assert.equal(await card.textContent(),name);
    assert.equal(await card.locator('*').count(),0,'custom names are rendered as text');
    assert.equal(await page.locator('#deck-vessel').textContent(),name);
    await page.locator('#fleet .panel-close').click();
  }

  await page.reload(); await ready(page);
  assert.equal(await page.evaluate(()=>sailQA.Boat.ship.id),'black-pearl');
  assert.equal(await page.evaluate(()=>sailQA.Shipyard.displayName(sailQA.Boat.ship)),names['black-pearl']);
  for (const [id,name] of Object.entries(names))
    assert.equal(await page.evaluate(key=>sailQA.Shipyard.displayName(sailQA.FLEET.find(ship=>ship.id===key)),id),name);

  await aboard(page,'sloop');
  assert.equal(await page.locator('#fleet-dye').isDisabled(),true);
  await page.locator('#fleet .panel-close').click();
  await page.locator('#port-open').click();
  await page.locator('button[data-office="shipyard"]').click();
  await page.locator('[data-shipyard="helm"]').click();
  await page.waitForFunction(()=>sailQA.Shipyard.fit('sloop').helm===1);
  await page.locator('[data-shipyard="indigo"]').click();
  await page.waitForFunction(()=>sailQA.Shipyard.fit('sloop').dye==='indigo');
  await page.locator('#port-office .panel-close').click();
  await openFleet(page);
  assert.deepEqual(await page.locator('#fleet-dye option').evaluateAll(options=>options.map(o=>o.value)),['original','indigo']);
  await page.locator('#fleet-dye').selectOption('original');
  await page.locator('#fleet-identity button').click();
  await page.waitForFunction(()=>sailQA.Shipyard.fit('sloop').dye==='original');
  assert.equal(await page.evaluate(()=>sailQA.Ledger.state.coins),56);
  assert.equal(await page.evaluate(()=>sailQA.Shipyard.fit('sloop').helm),1);
  assert.equal(await page.evaluate(()=>sailQA.Shipyard.displayName(sailQA.Boat.ship)),names.sloop);
  await page.locator('#fleet-dye').selectOption('indigo');
  await page.locator('#fleet-identity button').click();
  await page.waitForFunction(()=>sailQA.Shipyard.fit('sloop').dye==='indigo');

  // SaveArchive is the real path used by export and import. Verify older
  // records and invalid name fields leave all other ship data usable.
  const archive=await page.evaluate(()=>sailQA.SaveArchive.snapshot());
  await editName(page,'');
  await page.waitForFunction(()=>sailQA.Shipyard.displayName(sailQA.Boat.ship)===sailQA.Boat.ship.name);
  assert.equal(await page.evaluate(()=>sailQA.Shipyard.fit('sloop').dye),'indigo');
  const invalid=structuredClone(archive);
  invalid.account.shipyard.sloop.name={text:'bad'};
  invalid.account.shipyard.junk.name='太'.repeat(80);
  invalid.account.shipyard.corsair.name='\u202e'+names.corsair+'\u2069';
  delete invalid.account.shipyard.catamaran.name;
  const normalized=await page.evaluate(data=>sailQA.SaveArchive.parse(JSON.stringify(data)).account.shipyard,invalid);
  assert.equal(normalized.sloop.name,undefined);
  assert.equal(normalized.sloop.helm,1);
  assert.equal(normalized.sloop.dye,'indigo');
  assert.equal(normalized.junk.name,undefined);
  assert.equal(normalized.corsair.name,names.corsair);
  assert.equal(normalized.catamaran.name,undefined);
  return archive;
}

async function restoring(browser,archive) {
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  try {
    await page.goto(game); await ready(page);
    await page.evaluate(data=>sailQA.SaveArchive.apply(data,false),archive);
    await page.reload(); await ready(page);
    const data=await page.evaluate(()=>({names:Object.fromEntries(sailQA.FLEET.map(ship=>[ship.id,sailQA.Shipyard.displayName(ship)])),fit:sailQA.Shipyard.fit('sloop'),coins:sailQA.Ledger.state.coins}));
    assert.deepEqual(data.names,names);
    assert.equal(data.fit.helm,1);
    assert.equal(data.fit.dye,'indigo');
    assert.equal(data.coins,56);
    await page.locator('#deck-tools-toggle').tap();
    await page.locator('#fleet-open').tap();
    assert.equal(await page.locator('#fleet-name').inputValue(),names.sloop);
    await page.locator('#fleet-name').fill('潮痕');
    await page.locator('#fleet-identity button').tap();
    await page.waitForFunction(()=>sailQA.Shipyard.displayName(sailQA.Boat.ship)==='潮痕');
    const withinScreen=await page.locator('#fleet-identity').evaluate(form=>{
      const rect=form.getBoundingClientRect();
      return [...form.querySelectorAll('input,select,button')].every(el=>{
        const bounds=el.getBoundingClientRect();
        return bounds.left>=rect.left && bounds.right<=rect.right && bounds.height>=44;
      });
    });
    assert.ok(withinScreen,'touch fields fit a narrow portrait viewport');
  } finally {await page.close();}
}

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.env.SHIP_IDENTITY_SOFTWARE?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:
      process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:900,height:640}}), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const archive=await desktop(page);
    assert.deepEqual(errors,[]);
    await page.close();
    await restoring(browser,archive);
    console.log('Five ship names, text-only rendering, saved sails and fittings, refresh, archive import, and touch form passed.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
