// Verify the opt-in chart, the wrapped bitmap, and the normal download/import path.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {ensureUnderway}=require('./fleet-fixture.cjs');
const {waitForVoyageFrame}=require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {buffer,json}=require('node:stream/consumers');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test';

const chartWords={
  zh:{lang:'zh-Hans',settings:'设置',mode:'探索海图',hint:/灰色为未探索水域/,world:'点选海域查看详情',
    coastal:'拖动空白处平移',legend:['本船','来风','风暴区','我的航迹','同行船','领航线'],
    name:'本机别名',placeholder:'保留原名',coords:'坐标',save:'保存',card:'下载海图明信片'},
  en:{lang:'en',settings:'Settings',mode:'Exploration chart',hint:/Gray water hasn’t been explored/,world:'Select a sea area for details',
    coastal:'Drag a blank area to pan',legend:['Your boat','Wind','Storm area','My track','Escort boat','Planned route'],
    name:'Local name',placeholder:'Keep original name',coords:'Coordinates',save:'Save',card:'Download chart postcard'}
};

async function readChartLanguage(page,language) {
  const words=chartWords[language];
  for (const [id,label] of [['chart-survey-mode',words.mode], ['chart-drag-hint',words.world],
    ...['boat','wind','storm','own-track','escort','pilot'].map((key,index)=>['chart-key-'+key,words.legend[index]])]) {
    const node=page.locator('#'+id);
    assert.equal(await node.textContent(),label);
    assert.equal(await node.getAttribute('lang'),words.lang);
  }
  assert.equal(await page.locator('#chart-survey-empty').isVisible(),true);
  assert.match(await page.locator('#chart-survey-empty').textContent(),words.hint);
}

async function readSurveyForm(page,language) {
  const words=chartWords[language];
  const form=page.locator('#chart-survey-place');
  assert.equal(await form.isVisible(),true);
  assert.equal(await form.getByRole('textbox',{name:words.name,exact:true}).isVisible(),true);
  assert.equal(await form.getByRole('textbox',{name:words.coords,exact:true}).isVisible(),true);
  assert.equal(await form.getByRole('button',{name:words.save,exact:true}).isVisible(),true);
  assert.equal(await form.getByRole('button',{name:words.card,exact:true}).isVisible(),true);
  assert.equal(await page.locator('#chart-survey-alias').getAttribute('placeholder'),words.placeholder);
}

async function switchLanguage(page,from,to) {
  await page.keyboard.press('h');
  const help=page.locator('#help');
  await help.getByRole('button',{name:chartWords[from].settings,exact:true}).click();
  const choice=help.locator('#game-language');
  assert.equal(await choice.inputValue(),from);
  await choice.selectOption(to);
  await page.keyboard.press('Escape');
  await help.waitFor({state:'hidden'});
}

(async()=>{
  const browser=await launchBrowser();
  try {
    const page=await browser.newPage({viewport:{width:920,height:660},offline:true});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const open=async()=>page.locator('#chart-open').click();
    const close=async()=>page.locator('#chart .panel-close').click();
    const mode=page.locator('#chart-survey-mode');
    const basin=page.locator('#places').getByRole('button',{name:/风暴海峡/});
    await page.goto(url);
    await ensureUnderway(page);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'false');
    assert.equal(await basin.isVisible(),true);
    assert.deepEqual(await page.evaluate(()=>sailQA.Ledger.state.exploration),{cells:'',places:{}});
    await mode.click();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    await readChartLanguage(page,'zh');
    assert.equal(await basin.isVisible(),false);
    assert.equal(await page.evaluate(()=>sailQA.Chart.hits.some(hit=>hit.I.id==='squall-passage')),false);
    const washed=await page.evaluate(()=>{
      const {ChartSurvey,Globe,Weather,surveyColumns}=sailQA;
      const rows=Globe.zSpan/(Globe.width/surveyColumns);
      const canvas=document.createElement('canvas');
      canvas.width=surveyColumns;canvas.height=rows;
      const c=canvas.getContext('2d');
      c.fillStyle='rgba(220,70,90,.55)';c.fillRect(0,0,surveyColumns,rows);
      const col=ChartSurvey.column(Weather.absX()),row=ChartSurvey.row(Weather.absZ()),unknown=(col+4)%surveyColumns;
      const read=x=>[...c.getImageData(x,row,1,1).data], before=read(col);
      const grid=ChartSurvey.paperGrid(0,0,surveyColumns,rows,1,1);
      ChartSurvey.veil(c,grid,{left:0,top:0,right:surveyColumns,bottom:rows});
      return {before,known:read(col),unknown:read(unknown),
        knownVisited:grid.has(row*surveyColumns+col),unknownVisited:grid.has(row*surveyColumns+unknown)};
    });
    assert.equal(washed.knownVisited,true);
    assert.equal(washed.unknownVisited,false);
    assert.deepEqual(washed.known,washed.before);
    assert.ok(Math.max(...washed.unknown.slice(0,3))-Math.min(...washed.unknown.slice(0,3))<=2);
    assert.equal(washed.unknown[3],washed.before[3]);
    await page.locator('#chart-coasts').click();
    const home=page.getByRole('button',{name:/起航港/});
    assert.equal(await home.isVisible(),true);
    await home.click();
    assert.equal(await page.locator('#chart-destination').textContent(),'起航港');
    await page.locator('#chart-marginalia summary').click();
    await readSurveyForm(page,'zh');
    const coordinates=await page.locator('#chart-survey-coordinate').inputValue();
    await close();
    await switchLanguage(page,'zh','en');
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    await page.locator('#chart-world').click();
    await readChartLanguage(page,'en');
    await page.locator('#chart-local').click();
    assert.equal(await page.locator('#chart-drag-hint').textContent(),chartWords.en.coastal);
    const notes=page.locator('#chart-marginalia');
    if (await notes.getAttribute('open')===null) await notes.locator('summary').click();
    await readSurveyForm(page,'en');
    assert.equal(await page.locator('#chart-destination').textContent(),'Setsail Harbor');
    assert.equal(await page.locator('#chart-survey-coordinate').inputValue(),coordinates);
    await page.locator('#chart-survey-alias').fill('回帆湾');
    await page.locator('#chart-survey-alias-form button').click();
    await page.waitForFunction(()=>sailQA.Ledger.state.exploration.places.home==='回帆湾');
    assert.equal(await page.locator('#chart-destination').textContent(),'回帆湾');
    await page.waitForFunction(()=>document.getElementById('chart-survey-status').textContent==='Chart alias saved.');
    assert.match(await page.locator('#chart-survey-coordinate').inputValue(),/°[NS].*°[EW]/);
    const cardDownload=page.waitForEvent('download');
    await page.locator('#chart-survey-card').click();
    const card=await cardDownload;
    const png=await buffer(await card.createReadStream());
    assert.equal(card.suggestedFilename(),'lonelysail-home-postcard.png');
    assert.equal(png.toString('ascii',1,4),'PNG');
    assert.equal(png.readUInt32BE(16),960);
    if (process.env.CHART_SURVEY_CAPTURE) await page.locator('#chart').screenshot({path:process.env.CHART_SURVEY_CAPTURE});
    await close();
    await switchLanguage(page,'en','zh');
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#chart-destination').textContent(),'回帆湾');
    assert.equal(await page.locator('#chart-survey-status').textContent(),'海图别名已保存。');
    await close();
    const result=await page.evaluate(async()=>{
      await sailQA.ChartSurvey.flush();
      const local=sailQA.ChartSurvey.count;
      // A simulated sailing presentation on each side of the same date-line berth.
      sailQA.Waves.originX=sailQA.DEPARTURE.x+sailQA.Globe.width/2-1-sailQA.Boat.x;
      sailQA.Waves.originZ=sailQA.DEPARTURE.z-sailQA.Boat.z;
      sailQA.presentVoyage(.5);
      const west=sailQA.ChartSurvey.column(sailQA.Weather.absX()), row=sailQA.ChartSurvey.row(sailQA.Weather.absZ());
      sailQA.Waves.originX+=2;
      sailQA.presentVoyage(.5);
      const east=sailQA.ChartSurvey.column(sailQA.Weather.absX());
      await sailQA.ChartSurvey.flush();
      const saved=sailQA.Ledger.state.exploration.cells;
      return {local, west, east, columns:sailQA.surveyColumns, edges:[sailQA.ChartSurvey.has(row*sailQA.surveyColumns),sailQA.ChartSurvey.has(row*sailQA.surveyColumns+sailQA.surveyColumns-1)],
        count:sailQA.ChartSurvey.count,saved};
    });
    assert.equal(result.local,9);
    assert.deepEqual([result.west,result.east].sort((a,b)=>a-b),[0,result.columns-1]);
    assert.deepEqual(result.edges,[true,true]);
    assert.ok(result.count>9 && result.count<30);
    const download=page.waitForEvent('download');
    await page.evaluate(()=>sailQA.SaveArchive.exportFile());
    const snapshot=await json(await (await download).createReadStream());
    assert.equal(snapshot.account.exploration.cells,result.saved);
    assert.equal(snapshot.account.exploration.places.home,'回帆湾');
    await page.reload();
    await waitForVoyageFrame(page);
    await page.evaluate(()=>sailQA.Ledger.ready);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.exploration.cells),result.saved);
    await mode.click();
    await page.locator('#chart-waters').click();
    assert.equal(await basin.isVisible(),true);
    await close();
    // Restore the exploratory archive via the existing file-picker and confirmation.
    await page.keyboard.press('h');
    await page.locator('#save-import-file').setInputFiles({name:'survey.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(snapshot))});
    // Import reloads the page. Read the new ledger only after the new
    // document has installed the game controls and presented its first frame.
    const reloaded=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
    await page.locator('#decision-accept').click();
    await reloaded;
    await waitForVoyageFrame(page);
    await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.Ledger.state.archiveId);
    await open();
    assert.equal(await mode.getAttribute('aria-pressed'),'true');
    assert.equal(await page.evaluate(()=>sailQA.Ledger.state.exploration.cells),result.saved);
    assert.deepEqual(errors,[]);
    console.log('Chart survey passed: default, opt-in ink, bilingual legend/form, aliases, PNG postcard, wrapped cells, reload and backup restore.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
