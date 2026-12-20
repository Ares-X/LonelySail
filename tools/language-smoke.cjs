'use strict';

const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {qaGamePath} = require('./qa-build.cjs');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

const words = {
  en:{tools:'Deck Tools', manual:'Handbook', settings:'Settings', language:'Language', tag:'en'},
  zh:{tools:'航具', manual:'航海手册', settings:'设置', language:'语言', tag:'zh-Hans'}
};

const diagnosticWords = {
  en:{title:"Performance diagnostics",note:"Shows frame rate and frame times in a side panel. You can export a report covering the last 30 seconds. The faint control in the top-right corner also turns diagnostics on or off."},
  zh:{title:"性能诊断",note:"在画面一侧显示帧率与耗时，可导出最近 30 秒的报告。点右上角的「Perf」也能开关。"}
};

async function readMasthead(page,language) {
  const expected=language==='zh'?['起航港','白鹭']:['Setsail Harbor','Egret'];
  await page.waitForFunction(expected=>{
    const read=id=>document.getElementById(id).textContent;
    return read('deck-location')===expected[0] && read('deck-vessel')===expected[1];
  },expected);
}

async function readCompass(page,language) {
  const scale=page.locator('#compass-scale');
  assert.equal(await scale.getAttribute('lang'),words[language].tag);
  const labels=await scale.locator('span').allTextContents();
  const points=language==='en' ?
    ['N','NE','E','SE','S','SW','W','NW'] : ['北','东北','东','东南','南','西南','西','西北'];
  assert.deepEqual(labels.slice(4,12),points);
  await page.waitForFunction(({tag,points})=>{
    const readout=document.getElementById('course-read');
    const match=/^([0-9]{3})° (.+)$/.exec(readout.textContent);
    return readout.lang===tag && match && match[2]===points[Math.round(Number(match[1])/45)%points.length];
  },{tag:words[language].tag,points},{timeout:5000});
}

async function readSailingSpeed(page,language) {
  const zh=language==='zh', tag=words[language].tag;
  const instruments=page.locator('#instruments');
  const unit=instruments.locator('#speed-unit'), astern=instruments.locator('#speed-astern');
  assert.equal(await instruments.getAttribute('aria-label'),zh?'航速与海况':'Speed and sea state');
  assert.equal(await unit.textContent(),zh?'节':'kn');
  assert.equal(await astern.textContent(),zh?'倒航':'Astern');
  assert.deepEqual([await instruments.getAttribute('lang'),await unit.getAttribute('lang'),await astern.getAttribute('lang')],[tag,tag,tag]);
  assert.match(await instruments.locator('#speed-value').textContent(),/^-?\d+\.\d$/);
}

async function readHelmReadout(page,language) {
  const zh=language==='zh', readout=page.locator('#helm-read');
  assert.equal(await readout.getAttribute('lang'),words[language].tag);
  const text=(await readout.textContent()).replaceAll('\u00a0',' ');
  assert.match(text,zh ? /^(?:中舵|[左右]舵 \d+°) · (?:满帆|落帆|升帆|降帆|帆) \d+%$/ :
    /^(?:Centered|\d+° (?:port|starboard)) · (?:Full sail|Sail down|Raising sail|Lowering sail|Sail) \d+%$/);
}

async function readTrimHint(page,language) {
  const trim=page.locator('#trim-read');
  assert.equal(await trim.getAttribute('lang'),words[language].tag);
  const text=await trim.textContent();
  assert.ok(text.length>0);
  if (language==='en') assert.doesNotMatch(text,/\p{Script=Han}/u);
}

async function readMusicFeedback(page,language) {
  const key='lone-sail.music-muted', zh=language==='zh', toast=page.locator('#toast');
  const before=await page.evaluate(key=>localStorage.getItem(key)==='1',key);
  for(const muted of [!before,before]){
    await page.keyboard.press('m');
    const text=muted?(zh?'音乐静音':'Music muted'):(zh?'音乐开启':'Music on');
    await page.waitForFunction(text=>document.getElementById('toast').textContent===text,text);
    assert.equal(await toast.textContent(),text);
    assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),muted?'1':'0');
  }
}

async function readDiagnostics(page,language) {
  const {title,note}=diagnosticWords[language], tag=words[language].tag;
  const row=page.locator('label[for="telemetry-toggle"]');
  const heading=row.locator('#telemetry-toggle-label'), help=row.locator('#telemetry-toggle-note');
  assert.equal(await row.isVisible(),true);
  assert.equal(await heading.textContent(),title);
  assert.equal(await help.textContent(),note);
  assert.equal(await heading.getAttribute('lang'),tag);
  assert.equal(await help.getAttribute('lang'),tag);
  assert.equal(await page.locator('#telemetry-toggle').isChecked(),false);
}

async function chooseSettings(page,language) {
  const {tools,manual,settings,tag}=words[language];
  await page.getByRole('button',{name:tools,exact:true}).click();
  await page.getByRole('button',{name:manual,exact:true}).click();
  const dialog=page.getByRole('dialog',{name:manual,exact:true});
  await dialog.waitFor({state:'visible'});
  assert.equal(await dialog.locator('#help-title').getAttribute('lang'),tag);
  await dialog.getByRole('button',{name:settings,exact:true}).click();
  await readDiagnostics(page,language);
  return dialog.locator('#game-language');
}

function readProgress(page) {
  return page.evaluate(()=>({
    coins:sailQA.Ledger.state.coins,
    helm:sailQA.Shipyard.fit('sloop').helm,
    receipts:sailQA.Ledger.state.finance.entries.length
  }));
}

const fleetWords={
  en:{close:'Close boatyard',handling:'Quick to turn',hull:'Gaff-rigged fishing sloop',tier:'Class I · Coastal',
    note:/^The helmsman sits aft beneath a patched grey hemp sail/,shortcut:'Boatyard (B)',length:/^Length \d+(?:\.\d+)? m$/,
    capacity:/^Capacity \d+ kg$/,buy:/^Buy at full price · 840 silver · Not enough silver$/},
  zh:{close:'关闭船坞',handling:'灵活转舵',hull:'单桅斜桁渔船',tier:'I · 近岸',
    note:/^掌舵人坐在艉板上/,shortcut:'船坞（B）',length:/^船长 \d+(?:\.\d+)? 米$/,
    capacity:/^载重 \d+ 公斤$/,buy:/^商行直购 · 840 银币 · 银币不足$/}
};

const identityWords={
  en:{name:'Ship name',cloth:'Sailcloth',save:'Save',original:'Original sailcloth',saved:'Ship details saved.'},
  zh:{name:'船名',cloth:'帆布',save:'保存',original:'原装帆布',saved:'船只档案已保存。'}
};

async function readBoatyardIdentity(page,language) {
  const words=identityWords[language], form=page.locator('#fleet-identity');
  const name=form.getByRole('textbox',{name:words.name,exact:true});
  const cloth=form.getByRole('combobox',{name:words.cloth,exact:true});
  const save=form.getByRole('button',{name:words.save,exact:true});
  const status=form.getByRole('status');
  const defaultName=language==='zh'?'白鹭':'Egret';
  assert.equal(await name.getAttribute('placeholder'),defaultName);
  assert.equal(await name.inputValue(),'');
  assert.equal(await cloth.inputValue(),'original');
  assert.equal(await cloth.locator('option[value=original]').textContent(),words.original);
  assert.equal(await cloth.isDisabled(),true,'the isolated boat owns only original sailcloth');
  assert.equal(await save.isDisabled(),true);
  const viewport=page.viewportSize();
  await page.setViewportSize({width:390,height:844});
  const metrics=await cloth.evaluate(select=>{
    const style=getComputedStyle(select),ctx=document.createElement('canvas').getContext('2d');
    ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
    const size=ctx.measureText(select.selectedOptions[0].text).width;
    const room=select.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-26;
    return {size,room,height:select.getBoundingClientRect().height};
  });
  assert.ok(metrics.height>=44 && metrics.room>=metrics.size,JSON.stringify(metrics));
  await page.setViewportSize(viewport);
  for (const value of ['Cove 四','']) {
    await name.fill(value);
    await save.click();
    await page.waitForFunction(expected=>document.getElementById('fleet-identity-status').textContent===expected,words.saved);
    assert.equal(await name.inputValue(),value);
    assert.equal(await page.locator('#fleet .fleet-ship[aria-pressed=true] .ship-name').textContent(),value||defaultName);
    assert.equal(await cloth.inputValue(),'original');
  }
}

async function readBoatyard(page,language) {
  await page.keyboard.press('b');
  const panel=page.locator('#fleet');
  const words=fleetWords[language];
  await panel.waitFor({state:'visible'});
  const current=panel.locator('.fleet-ship[aria-pressed=true]');
  const defaultName=language==='zh'?'白鹭':'Egret';
  assert.equal(await current.locator('.ship-name').textContent(),defaultName);
  assert.equal(await current.locator('.ship-handling').textContent(),words.handling);
  assert.match(await current.locator('.ship-note').textContent(),words.note);
  assert.equal(await current.locator('.ship-note').getAttribute('lang'),language==='zh'?'zh-Hans':'en');
  assert.equal(await page.locator('#fleet-open').getAttribute('title'),words.shortcut+' · '+defaultName+' · '+words.hull);

  assert.equal(await current.locator('.ship-handling').getAttribute('lang'),language==='zh'?'zh-Hans':'en');
  assert.match(await current.locator('[data-fleet-stat=length]').textContent(),words.length);
  assert.match(await current.locator('[data-fleet-stat=capacity]').textContent(),words.capacity);
  const corsair=panel.locator('.fleet-ship[data-ship=corsair]');
  assert.equal(await corsair.isDisabled(),true);
  assert.match(await corsair.locator('.ship-board').textContent(),words.buy);
  await readBoatyardIdentity(page,language);
  await panel.getByRole('button',{name:words.close,exact:true}).click();
  await panel.waitFor({state:'hidden'});
}

async function buyAndReadSave(page,language) {
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.locator('#port-open').click();
  await page.locator('button[data-office=shipyard]').click();
  const boatyard=page.locator('button[data-shipyard=fleet]');
  assert.equal(await boatyard.isVisible(),true);
  assert.equal(await boatyard.textContent(),language==='zh'?'选购或换乘船只':'Open boatyard');
  assert.equal(await boatyard.getAttribute('lang'),words[language].tag);
  const heading=page.locator('#office-content > h3').first(), fleetText=fleetWords[language];
  assert.equal(await heading.textContent(),(language==='zh'?'白鹭':'Egret')+' · '+fleetText.tier+' · '+fleetText.hull);
  assert.equal(await page.locator('.yard-dyes h3').textContent(),language==='zh'?'帆色':'Sail colours');
  assert.equal(await page.locator('#yard-item-indigo').textContent(),language==='zh'?'海靛蓝帆':'Sea indigo');
  assert.equal(await page.locator('[data-shipyard=indigo]').textContent(),language==='zh'?'染帆 · 28 银币':'Dye sails · 28 silver');
  assert.equal(await page.locator('[data-shipyard=original]').isDisabled(),true);

  await page.locator('button[data-shipyard=helm]').click();
  await page.waitForFunction(()=>sailQA.Ledger.state.coins===102 && sailQA.Shipyard.fit('sloop').helm===1);
  await page.keyboard.press('Escape');
  await page.locator('#port-office').waitFor({state:'hidden'});
  return readProgress(page);
}

const lighthouseMarks = {
  zh:{id:'squall-passage-lighthouse',label:{zh:'风暴海峡灯塔废墟',en:'Storm Strait Lighthouse Ruins'},
    note:{zh:/^废墟不发光。旧灯质：长闪、短闪、短闪（11 秒一组）。/,en:/^No light at the ruins\. Former light pattern: long flash, short flash, short flash \(every 11 seconds\)\./}},
  en:{id:'polar-drift-lighthouse',label:{zh:'北冕冰缘灯塔',en:'Northcrown Ice-Edge Lighthouse'},
    note:{zh:/^目前未点亮。灯质：短闪、短闪（9 秒一组）。/,en:/^Unlit\. Light pattern: short flash, short flash \(every 9 seconds\)\./}}
};

const chartRow = (page,text) => page.locator('#places .place').filter({has:page.getByText(text,{exact:true})});

async function waitForReadableChartRow(page,label) {
  await page.waitForFunction(label=>{
    const list=document.querySelector('#places');
    const selected=list.querySelector('.place[aria-pressed=true]');
    if (!selected || selected.querySelector('.place-name').textContent!==label) return false;
    const bounds=list.getBoundingClientRect();
    return ['.place-name','.place-range'].every(selector=>{
      const text=selected.querySelector(selector).getBoundingClientRect();
      return text.top>=bounds.top-1 && text.bottom<=bounds.bottom+1 && text.height>0;
    });
  },label,{timeout:5000});
}

const directoryWords = {
  en:{title:'Chart index', group:'Chart categories', waters:'Open waters', coasts:'Landmarks'},
  zh:{title:'航标目录', group:'海图目录', waters:'开放海域', coasts:'沿岸地标'}
};

async function readDirectory(page,language,openWaters) {
  const {title,group,waters,coasts}=directoryWords[language];
  const directory=page.getByRole('group',{name:group,exact:true});
  const waterButton=directory.getByRole('button',{name:waters,exact:true});
  const coastButton=directory.getByRole('button',{name:coasts,exact:true});
  assert.equal(await page.getByRole('heading',{name:title,exact:true}).getAttribute('lang'),words[language].tag);
  assert.equal(await directory.getAttribute('lang'),words[language].tag);
  assert.deepEqual([await waterButton.getAttribute('aria-pressed'),await coastButton.getAttribute('aria-pressed')],
    [String(openWaters),String(!openWaters)]);
  return {waterButton,coastButton};
}

const plotLabels = {
  en:"North is up. Select a sea area for details. Use the buttons, scroll wheel or a two-finger pinch to zoom. Drag an empty part of the chart to pan. The teal compass needle points into the wind.",
  zh:"海图上北朝上。点选海域查看详情，用按钮、滚轮或双指缩放，拖动空白处平移。罗盘青针指向来风。"
};

async function readPlotLabel(page,language) {
  const plot=page.locator('#chart-plot');
  assert.equal(await plot.isVisible(),true);
  assert.equal(await plot.getAttribute('aria-label'),plotLabels[language]);
  assert.equal(await plot.getAttribute('lang'),words[language].tag);
}

const pilotWords = {
  en:{button:/^(Follow waypoint|Stop following waypoint|Weigh anchor to follow|Unmoor to follow|Wait for wind)$/,
    rate:'Waypoint time multiplier', options:['Normal speed','Up to 8×','Up to 24×']},
  zh:{button:/^(循标远航|结束循标远航|起锚后可循标|解缆后可循标|守航候风)$/,
    rate:'远航倍速', options:['原速航行','最高 8 倍','最高 24 倍']}
};

async function readPassageControls(page,language) {
  const button=page.locator('#passage-start'), rate=page.locator('#passage-rate');
  const expected=pilotWords[language], tag=words[language].tag;
  assert.match(await button.textContent(),expected.button);
  assert.equal(await rate.getAttribute('aria-label'),expected.rate);
  assert.deepEqual([await button.getAttribute('lang'),await rate.getAttribute('lang')],[tag,tag]);
  assert.deepEqual(await rate.locator('option').allTextContents(),expected.options);
  assert.deepEqual(await rate.locator('option').evaluateAll(options=>options.map(option=>option.value)),['1','8','24']);
  return {button,rate};
}

async function readChartReadings(page,language) {
  const zh=language==='zh', tag=words[language].tag;
  assert.equal(await page.locator('#chart-readings').getAttribute('lang'),tag);
  assert.equal(await page.locator('#chart-wind-label').textContent(),zh?'真风来向':'True wind from');
  assert.equal(await page.locator('#chart-heading-label').textContent(),zh?'船首航向':'Heading');
  const readings=await page.evaluate(()=>{
    const {heading,windFrom,windSpeed}=sailQA.Chart.lastPilot;
    const get=id=>document.getElementById(id);
    return {heading,windFrom,windSpeed,shownWind:get('wind-reading').textContent,shownHeading:get('heading-reading').textContent,
      risk:get('chart-risk').textContent,level:Number(get('chart-risk').dataset.level)};
  });
  const points=zh?['北','东北','东','东南','南','西南','西','西北']:['N','NE','E','SE','S','SW','W','NW'];
  const bearing=deg=>points[Math.round(deg/45)%8]+' '+String(Math.round(deg)%360).padStart(3,'0')+'°';
  assert.equal(readings.shownHeading,bearing(readings.heading));
  const from=readings.windFrom===null?(zh?'风微':'Light air'):bearing(readings.windFrom);
  assert.equal(readings.shownWind,from+' · '+(readings.windSpeed*1.944).toFixed(1)+(zh?' 节':' kn'));
  assert.ok(readings.level>=1 && readings.level<=4);
  const grade=['','I','II','III','IV'][readings.level];
  assert.ok(readings.risk.includes(zh?'建议 '+grade+' 级船':'Recommended boat: Class '+grade));
  if (!zh) assert.doesNotMatch(readings.risk,/\p{Script=Han}/u);
}

const chartEntryWords = {
  en:{button:'Chart', open:'Open chart (G)', castOff:'Cast off here ↗', newTab:'Start a voyage in a new tab'},
  zh:{button:'海图', open:'海图（G）', castOff:'从这里启航 ↗', newTab:'在新标签页开始航行'}
};

async function readChartEntry(page, language) {
  const expected=chartEntryWords[language];
  const opener=page.getByRole('button',{name:expected.open,exact:true});
  assert.equal(await opener.getAttribute('id'),'chart-open');
  assert.equal(await opener.locator('.tool-label').textContent(),expected.button);
  assert.equal(await opener.getAttribute('title'),expected.open);
  assert.equal(await opener.getAttribute('lang'),words[language].tag);
  return opener;
}

async function exerciseChartDeparture(page, language) {
  const chart=page.locator('#chart'), expected=chartEntryWords[language];
  await page.keyboard.press('g');
  await chart.waitFor({state:'visible'});
  await chart.locator('#chart-waters').click();
  await chartRow(page,language==='zh'?'星潮海':'Startide Sea').click();
  await chart.locator('#chart-sea-notes').click();
  const launch=chart.getByRole('link',{name:expected.castOff,exact:true});
  assert.equal(await launch.isVisible(),true);
  assert.equal(await launch.getAttribute('lang'),words[language].tag);
  assert.equal(await launch.getAttribute('title'),expected.newTab);
  assert.equal(await launch.getAttribute('href'),'?scene=star-tide');
  assert.equal(await launch.getAttribute('target'),'_blank');
  assert.equal(await launch.getAttribute('rel'),'noopener');
  await chart.locator('#chart-close').click();
}

const routeChartWords = {
  en:{close:'Close chart', section:'Pilot notes', choose:'Choose a destination', take:'Take the helm',
    clear:'Clear waypoint', notes:'Sea notes', tack:'Upwind tack', approach:'Mark the southern approach',
    south:'Southern approach', remark:/^Mark the harbor again$/, approachNote:/Check the wind here, then use Sea notes to mark the harbor again\.$/},
  zh:{close:'关闭海图', section:'领航手记', choose:'选择目的地', take:'亲自掌舵',
    clear:'撤下航标', notes:'海域笔记', tack:'选择迎风航段', approach:'标出南侧转舷处',
    south:'南侧转舷处', remark:/^改标.+$/, approachNote:/到这里再看风向，从海域笔记改标收件港。$/}
};

async function readChartActions(page,language,selected) {
  const expected=routeChartWords[language], tag=words[language].tag;
  const chart=page.locator('#chart');
  const helm=chart.locator('#chart-steer'), clear=chart.locator('#clear-target');
  assert.equal(await chart.locator('#chart-close').getAttribute('aria-label'),expected.close);
  assert.equal(await chart.locator('#chart-detail').getAttribute('aria-label'),expected.section);
  assert.equal(await chart.locator('#tack-options').getAttribute('aria-label'),expected.tack);
  assert.equal(await chart.locator('#chart-sea-notes').textContent(),expected.notes);
  assert.deepEqual([await helm.textContent(),await clear.textContent()],[expected.take,expected.clear]);
  assert.deepEqual([await helm.getAttribute('lang'),await clear.getAttribute('lang')],[tag,tag]);
  assert.equal(await helm.isVisible(),selected);
  if (!selected) assert.equal(await chart.locator('#chart-destination').textContent(),expected.choose);
  return {helm,clear};
}

async function exerciseChartActions(page,language) {
  const chart=page.locator('#chart'), expected=routeChartWords[language];
  await page.keyboard.press('Escape');
  await (await readChartEntry(page,language)).click();
  const {coastButton}=await readDirectory(page,language,true);
  await coastButton.click();
  const harbor=chartRow(page,language==='zh'?'起航港':'Setsail Harbor');
  await harbor.click();
  const original=await page.locator('#chart-destination').textContent();
  const detour=chart.locator('#southern-approach'), destination=chart.locator('#chart-destination');
  await chart.locator('#chart-sea-notes').click();
  assert.equal(await detour.textContent(),expected.approach);
  await detour.click();
  assert.equal(await destination.textContent(),expected.south);
  assert.match(await chart.locator('#chart-note').textContent(),expected.approachNote);
  await chart.locator('#chart-sea-notes').click();
  assert.match(await detour.textContent(),expected.remark);
  await detour.click();
  assert.equal(await destination.textContent(),original);
  await chart.locator('#chart-sea-notes').click();
  const {helm,clear}=await readChartActions(page,language,true);
  await clear.click();
  await readChartActions(page,language,false);
  await harbor.click();
  await helm.click();
  await chart.waitFor({state:'hidden'});
}

async function readLighthouse(page,mark,language) {
  await waitForReadableChartRow(page,mark.label[language]);
  assert.equal(await page.locator('#chart-destination').textContent(),mark.label[language]);
  assert.match(await page.locator('#chart-note').textContent(),mark.note[language]);
  assert.equal(await chartRow(page,mark.label[language]).getAttribute('aria-pressed'),'true');
  const target=await page.evaluate(()=>{
    const {id,x,z}=sailQA.Chart.target;
    return {id,x,z,discovery:sailQA.Ledger.state.exploration.places[id]};
  });
  assert.equal(target.id,mark.id);
  const share=await page.locator('#chart-share-link').inputValue();
  assert.equal(share,'https://lonelysail.app/?mark='+mark.id);
  return {target,share};
}

async function chooseLighthouse(page,language) {
  const mark=lighthouseMarks[language];
  await page.locator('#chart-open').click();
  const {waterButton,coastButton}=await readDirectory(page,language,true);
  await readPlotLabel(page,language);
  await readChartReadings(page,language);
  await readChartActions(page,language,false);
  const row=chartRow(page,mark.label[language]);
  await coastButton.click();
  await readDirectory(page,language,false);
  assert.equal(await row.isVisible(),true);
  await waterButton.click();
  await readDirectory(page,language,true);
  assert.equal(await row.isHidden(),true);
  await coastButton.click();
  await row.click();
  await page.locator('#chart-marginalia summary').click();
  await waitForReadableChartRow(page,mark.label[language]);
  await page.locator('#chart-share').click();
  const {button,rate}=await readPassageControls(page,language);
  assert.equal(await button.isVisible(),true);
  assert.equal(await rate.inputValue(),'8');
  await rate.selectOption('24');
  const state=await readLighthouse(page,mark,language);
  await page.locator('#chart .panel-close').click();
  return state;
}

if (process.argv[2]==='--final') require('./final-language.cjs').main(process.argv.slice(3)).catch(error=>{console.error(error);process.exitCode=1;});
else if (process.argv[2]==='--harbor') require('./harbour-language.cjs').main(process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
else if (process.argv[2]==='--world') {
  if (process.argv.slice(3).length>1 || process.argv[3]?.startsWith('--')) {
    console.error('Usage: node tools/language-smoke.cjs --world [screenshots-folder]');process.exitCode=2;
  } else require('./world-chart-language.cjs').main(process.argv[3]).catch(error=>{console.error(error);process.exitCode=1;});
}
else (async () => {
  // Foundation only: the full screen/message coverage grows with the module translations.
  const url = pathToFileURL(qaGamePath()).href+'?test';
  const browser = await launchBrowser();
  try {
    for(const [locale,expected] of [[undefined,'zh'],['en-US','en']]){
      const page=await browser.newPage({offline:true,viewport:{width:1280,height:800},...(locale ? {locale} : {})});
      try {
        await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:undefined}));
        await page.goto(url);
        await waitForVoyageFrame(page);
        const initial=await page.evaluate(()=>[navigator.language,document.documentElement.lang,
          document.documentElement.dataset.gameLanguage,localStorage.getItem('lone-sail.language')]);
        assert.deepEqual(initial,[locale || 'zh-CN',words[expected].tag,expected,null]);
        await readMasthead(page,expected);
        await readCompass(page,expected);
        await readSailingSpeed(page,expected);
        await readHelmReadout(page,expected);
        await readTrimHint(page,expected);
        await readMusicFeedback(page,expected);
        await readChartEntry(page,expected);
        await readBoatyard(page,expected);
        const saved=await buyAndReadSave(page,expected);
        const marked=await chooseLighthouse(page,expected);
        const select=await chooseSettings(page,expected);
        assert.equal(await select.inputValue(),expected);
        assert.deepEqual(await select.locator('option').allTextContents(),['English',expected==='zh'?'简体中文':'Simplified Chinese']);
        assert.equal(await select.locator('option[value=zh]').getAttribute('lang'),'zh-Hans');
        const next=expected==='zh'?'en':'zh';
        const clock=await page.evaluate(()=>performance.timeOrigin);
        await select.selectOption(next);
        assert.equal(await page.locator('html').getAttribute('lang'),words[next].tag);
        assert.equal(await page.locator('#game-language-label').textContent(),words[next].language);
        await readDiagnostics(page,next);
        await readMasthead(page,next);
        await readCompass(page,next);
        await readSailingSpeed(page,next);
        await readHelmReadout(page,next);
        await readTrimHint(page,next);
        await readChartEntry(page,next);
        const {rate}=await readPassageControls(page,next);
        assert.equal(await rate.inputValue(),'24');
        assert.deepEqual(await page.evaluate(()=>[performance.timeOrigin,localStorage.getItem('lone-sail.language')]),[clock,next]);
        assert.deepEqual(await readProgress(page),saved);
        assert.equal(await page.evaluate(()=>sailQA.SaveArchive.settings()['lone-sail.language']),next);
        await page.keyboard.press('Escape');
        await readMusicFeedback(page,next);
        await readBoatyard(page,next);
        await page.locator('#chart-open').click();
        await readDirectory(page,next,false);
        await readPlotLabel(page,next);
        await readChartReadings(page,next);
        await readChartActions(page,next,true);
        assert.deepEqual(await readLighthouse(page,lighthouseMarks[expected],next),marked);
        await page.reload();
        await waitForVoyageFrame(page);
        await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
        assert.deepEqual(await readProgress(page),saved);
        await readMasthead(page,next);
        assert.equal(await (await chooseSettings(page,next)).inputValue(),next);
        await page.keyboard.press('Escape');
        await page.keyboard.press('h');
        await page.getByRole('dialog',{name:words[next].manual,exact:true}).waitFor({state:'visible'});
        await exerciseChartActions(page,next);
        await exerciseChartDeparture(page,next);
      } finally {await page.close();}
    }
    console.log('Browser defaults, visible settings path, live switching, offline language/save persistence, helm compass, sailing speed, rudder, sail and trim readouts, chart readings, chart categories, waypoint actions and the same lighthouse chart target: 2/2.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
