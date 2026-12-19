'use strict';
const assert=require('node:assert/strict');
const {buffer}=require('node:stream/consumers');
const {startSite}=require('./web-entry-smoke.cjs');
const {defaultBrowserArgs,launchBrowser}=require('./browser.cjs');
const {captureHarbour,installCanvasAudit,languageFindings}=require('./harbour-language.cjs');

async function openOrdinaryStory(page,site) {
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await page.locator('#launch').click();
  await page.locator('html[data-boot=ready][data-underway][data-scene-presented]').waitFor({state:'attached',timeout:90000});
  assert.deepEqual(await page.evaluate(()=>({
    locale:document.documentElement.dataset.gameLanguage, qa:typeof window.sailQA, search:location.search
  })),{locale:'en',qa:'undefined',search:''});
}

async function readChartCard(page,alias,coordinate) {
  await page.evaluate(()=>window.harborReadout.watchExport());
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#chart-survey-card').click()]);
  const image=await buffer(await download.createReadStream());
  assert.equal(download.suggestedFilename(),'lonelysail-home-postcard.png');
  assert.equal(image.toString('ascii',1,4),'PNG');
  assert.equal(image.readUInt32BE(16),960);
  const exports=await page.evaluate(()=>window.harborReadout.readExport());
  assert.equal(exports.length,1,'Expected the two native text draws on the same detached canvas that was saved');
  const [{width,height,type,text}]=exports;
  assert.equal(width,960); assert.equal(height,image.readUInt32BE(20)); assert.equal(type,'image/png');
  const draws=text.filter(row=>row.method==='fillText');
  assert.deepEqual(draws.map(row=>[row.text,row.y]),[
    [alias || 'Setsail Harbor',48],['LonelySail · Chart postcard　'+coordinate,74]
  ]);
  const screenText=alias ? draws.slice(1) : draws;
  assert.deepEqual(languageFindings({dom:[],attr:[],canvas:screenText},'en'),[]);
  return {width,height,bytes:image.length,draws,playerAlias:alias || null};
}

async function chartPostcard(browser,site) {
  const context=await browser.newContext({locale:'en-US',viewport:{width:1280,height:800}});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.addInitScript(installCanvasAudit);
    await openOrdinaryStory(page,site);
    await page.locator('#chart-open').click();
    await page.locator('#chart-survey-mode').click();
    await page.locator('#chart-coasts').click();
    await page.locator('#places [data-place=home]').click();
    assert.equal(await page.locator('#chart-destination').innerText(),'Setsail Harbor');
    await page.locator('#chart-marginalia summary').click();
    const form=page.locator('#chart-survey-place'), name=page.locator('#chart-survey-alias');
    await form.waitFor({state:'visible'});
    assert.equal(await name.inputValue(),'');
    const coordinate=await page.locator('#chart-survey-coordinate').inputValue();
    assert.match(coordinate,/^\d+(?:\.\d+)?°[NS] \d+(?:\.\d+)?°[EW]$/u);
    const visible=await page.evaluate(captureHarbour,'#chart-survey-place');
    assert.deepEqual(languageFindings(visible,'en'),[]);
    const clean=await readChartCard(page,'',coordinate);
    const alias='岬角的灯';
    await name.fill(alias);
    await form.locator('#chart-survey-alias-form button').click();
    const status=page.locator('#chart-survey-status');
    await page.waitForFunction(()=>document.getElementById('chart-survey-status').textContent==='Chart alias saved.');
    assert.ok(await status.isVisible());
    assert.equal(await page.locator('#chart-destination').innerText(),alias);
    const custom=await readChartCard(page,alias,coordinate);
    assert.deepEqual(errors,[]);
    return {surface:'exploration chart postcard',coordinate,clean,custom};
  } finally {await context.close();}
}

async function main() {
  const site=await startSite();
  let browser;
  try {
    browser=await launchBrowser({args:[...defaultBrowserArgs(),'--mute-audio']});
    console.log(JSON.stringify(await chartPostcard(browser,site)));
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
}

module.exports={chartPostcard,readChartCard,openOrdinaryStory};
if(require.main===module) main().catch(error=>{console.error(error);process.exitCode=1;});
