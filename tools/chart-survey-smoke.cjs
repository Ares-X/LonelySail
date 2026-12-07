// Verify the opt-in chart, the wrapped bitmap, and the normal download/import path.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const url=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lonelysail.html'))).href+'?test';

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:920,height:660},offline:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const open=async()=>page.locator('#chart-open').click();
    const close=async()=>page.locator('#chart .panel-close').click();
    const mode=page.locator('#chart-survey-mode'), basin=page.locator('#places').getByRole('button',{name:/风暴海峡/});
    await page.goto(url);
    // In manual-frame mode, the launch click paints the first frame once assets are ready.
    await page.waitForFunction(()=>window.GAME);
    await page.evaluate(()=>Ledger.ready);
    await page.locator('#launch').click();
    assert.equal(await page.evaluate(()=>underway),true);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'false');
    assert.equal(await basin.isVisible(),true);
    const oldAccount=await page.evaluate(()=>{ const account=Ledger.fresh();delete account.exploration;return Ledger.readAccount(account).exploration; });
    assert.deepEqual(oldAccount,{cells:'',places:{}});
    await mode.click();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await basin.isVisible(),false);
    assert.equal(await page.evaluate(()=>Chart.hits.some(hit=>hit.I.id==='squall-passage')),false);
    await page.locator('#chart-coasts').click();
    const home=page.getByRole('button',{name:/起航港/});
    assert.equal(await home.isVisible(),true);
    await home.click();
    await page.locator('#chart-marginalia summary').click();
    await page.locator('#chart-survey-alias').fill('回帆湾');
    await page.locator('#chart-survey-alias-form button').click();
    await page.waitForFunction(()=>Ledger.state.exploration.places.home==='回帆湾');
    assert.equal(await page.locator('#chart-destination').textContent(),'回帆湾');
    assert.match(await page.locator('#chart-survey-coordinate').inputValue(),/°[NS].*°[EW]/);
    const cardDownload=page.waitForEvent('download');
    await page.locator('#chart-survey-card').click();
    const card=await cardDownload;
    const png=await fs.readFile(await card.path());
    assert.equal(card.suggestedFilename(),'lonelysail-home-postcard.png');
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16),960);
    if (process.env.CHART_SURVEY_CAPTURE) await page.locator('#chart').screenshot({path:process.env.CHART_SURVEY_CAPTURE});
    await close();
    const result=await page.evaluate(async()=>{
      await ChartSurvey.flush();
      const local=ChartSurvey.count;
      // A simulated sailing presentation on each side of the same date-line berth.
      Waves.originX=DEPARTURE.x+Globe.width/2-1-Boat.x;
      Waves.originZ=DEPARTURE.z-Boat.z;
      presentVoyage(.5);
      const west=ChartSurvey.column(Weather.absX()), row=ChartSurvey.row(Weather.absZ());
      Waves.originX+=2;
      presentVoyage(.5);
      const east=ChartSurvey.column(Weather.absX());
      await ChartSurvey.flush();
      const saved=Ledger.state.exploration.cells;
      return {local, west, east, edges:[ChartSurvey.has(row*surveyColumns),ChartSurvey.has(row*surveyColumns+surveyColumns-1)],
        count:ChartSurvey.count,saved,gl:gl.getError()};
    });
    assert.equal(result.local,9);
    assert.equal(Math.abs(result.west-result.east),255);
    assert.deepEqual(result.edges,[true,true]);
    assert.ok(result.count>9 && result.count<30);
    assert.equal(result.gl,0);
    const download=page.waitForEvent('download');
    await page.evaluate(()=>SaveArchive.exportFile());
    const snapshot=JSON.parse(await fs.readFile(await (await download).path(),'utf8'));
    assert.equal(snapshot.account.exploration.cells,result.saved);
    assert.equal(snapshot.account.exploration.places.home,'回帆湾');
    await page.reload();
    await page.evaluate(()=>Ledger.ready);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>Ledger.state.exploration.cells),result.saved);
    await mode.click();
    await page.locator('#chart-waters').click();
    assert.equal(await basin.isVisible(),true);
    await close();
    // Restore the exploratory archive via the existing file-picker and confirmation.
    await page.keyboard.press('h');
    await page.locator('#save-import-file').setInputFiles({name:'survey.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
    await page.locator('#decision-accept').click();
    await page.waitForFunction(()=>Ledger.loaded && Ledger.state.archiveId);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>Ledger.state.exploration.cells),result.saved);
    assert.deepEqual(errors,[]);
    console.log('Chart survey passed: default, opt-in, aliases, PNG postcard, wrapped cells, reload and backup restore.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
