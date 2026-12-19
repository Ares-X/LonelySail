'use strict';
const assert=require('node:assert/strict');
const {buffer}=require('node:stream/consumers');
const fs=require('node:fs/promises');
const path=require('node:path');
const {startSite}=require('./web-entry-smoke.cjs');
const {defaultBrowserArgs,launchBrowser}=require('./browser.cjs');
const {captureHarbour,checkContent,harborDeskIds,installCanvasAudit,languageFindings,openOrdinaryFree,visitHarbour}=require('./harbour-language.cjs');
const {visit:visitWorld}=require('./world-chart-language.cjs');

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

const handbook = [
  ['trial','#trial-scene-label','Sailing scene','场景航线'],
  ['helm','#helm-intro-heading','Steering and looking around','掌舵与看海'],
  ['living','#living-work-heading','Harbor work','靠港与生计'],
  ['settings','#game-language-label','Language','语言'],
  ['save','#save-backup-title','Save backups','存档备份']
];
const launchWitness=['#launch[data-startup-label=newGame]',/^New game\s*→$/u,/^开始新游戏\s*→$/u];
const floatDepthWitness=['#fish-float-depth-label','Depth below float','钓棚'];
const harborScreens=harborDeskIds.map(id=>'harbor-'+id);
const chartScreens=['world-chart','coastal-chart','boatyard'];
const handbookScreens=handbook.map(([key])=>'handbook-'+key);
const fishScreens=['tackle-aboard','fish-guide'];
const commonScreensOnly=['start','underway',...handbookScreens,...fishScreens];
const screens=['start','underway',...harborScreens,'world-chart','coastal-chart',...handbookScreens,
  'boatyard',...fishScreens,'camp','wreck'];
const widths=[{width:1280,height:800},{width:800,height:850},{width:390,height:844}];
const selectLocale=language=>language==='en'?'en-US':'zh-CN';
const plainHan=/\p{Script=Han}/u;

function layoutOverflow(scope) {
  const panel=document.querySelector(scope), edge=panel.getBoundingClientRect().left+panel.clientLeft+panel.clientWidth;
  return [...panel.querySelectorAll('*')].flatMap(node=>{
    if(!node.getClientRects().length || getComputedStyle(node).visibility!=='visible') return [];
    const box=node.getBoundingClientRect(), excess=Math.max(0,box.right-edge), internal=node.scrollWidth-node.clientWidth;
    if(excess<=1 && internal<=1) return [];
    const style=getComputedStyle(node);
    return [{path:node.tagName.toLowerCase()+(node.id?'#'+node.id:''),right:box.right,panelEdge:edge,
      excess,internal,inlineMargins:[style.marginInlineStart,style.marginInlineEnd]}];
  }).slice(0,16);
}

async function ordinaryReady(page,language,{scene,underway=false}={}) {
  await page.locator('html[data-boot=ready][data-scene-presented]').waitFor({state:'attached',timeout:90000});
  if (underway && !await page.locator('html[data-underway]').count()) {
    await page.locator('#launch').click();
    await page.locator('html[data-underway][data-scene-presented]').waitFor({state:'attached',timeout:30000});
  }
  const observed=await page.evaluate(()=>({
    language:document.documentElement.dataset.gameLanguage,qa:typeof window.sailQA,manual:document.documentElement.hasAttribute('data-manual-frames'),
    scene:new URL(location.href).searchParams.get('scene')
  }));
  assert.deepEqual(observed,{language,qa:'undefined',manual:false,scene:scene ?? null});
}

async function audit(page,language,view,witnesses,screenshotFolder) {
  const [place,scope]=view;
  await page.locator(scope).evaluate(node=>Promise.allSettled(node.getAnimations()
    .filter(animation=>animation.playState==='running' && animation.effect?.getTiming().iterations!==Infinity)
    .map(animation=>animation.finished)));
  const observed=await checkContent(page.locator(scope),witnesses,language,place);
  const record=await page.evaluate(captureHarbour,scope);
  assert.ok(record.dom.length>0 && observed.length>0,place+' did not give a real DOM sample');
  const row={place,language,witnesses:observed,dom:record.dom.length,attributes:record.attr.length,
    findings:languageFindings(record,language),clipped:record.clipped,overflow:record.overflow};
  if (row.findings.length || row.clipped.length || Object.values(row.overflow).some(width=>width>1)) {
    row.selects=record.selects;
    if (row.overflow.panel>1) row.overhang=await page.evaluate(layoutOverflow,scope);
    const width=page.viewportSize().width;
    if (screenshotFolder && width<=680) {
      const name='failure-'+language+'-'+width+'-'+place+'.jpg';
      try {
        await page.screenshot({path:path.join(screenshotFolder,name),type:'jpeg',quality:90});
        row.screenshot=name;
      } catch(error) {row.screenshotError=error.message;}
    }
  }
  assert.deepEqual(row.findings,[],JSON.stringify(row));
  assert.deepEqual(row.clipped,[],JSON.stringify(row));
  assert.ok(Object.values(row.overflow).every(width=>width<=1),JSON.stringify(row));
  if (screenshotFolder && language==='en' && page.viewportSize().width===1280)
    await page.screenshot({path:path.join(screenshotFolder,'final-'+place+'.jpg'),type:'jpeg',quality:90});
  return row;
}

async function isolated(browser,site,language,viewport,run) {
  const context=await browser.newContext({locale:selectLocale(language),viewport,acceptDownloads:true});
  try {
    const page=await context.newPage(), errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(installCanvasAudit);
    await run(page,site);
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
}

async function commonScreens(page,site,language,measure,phase) {
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await ordinaryReady(page,language);
  await phase('fresh startup menu',async()=>{
    try {await measure(['start','#departure'],[['#departure-title','LonelySail','孤帆'],launchWitness]);}
    catch(error) {
      const launch=await page.locator('#launch').innerText({timeout:2000}).catch(()=>null);
      throw new Error(error.message+'; on-screen launch text: '+JSON.stringify(launch));
    }
  });
  await page.locator('#free-mode').click();
  await page.waitForURL(url=>url.searchParams.get('voyage')==='free');
  await ordinaryReady(page,language,{underway:true});
  await phase('underway HUD',()=>measure(['underway','#hud'],[
    ['#deck-vessel','Egret','白鹭'],['#course-read',/\d{3}°|\d°/u,/\d{3}°|\d°/u],['#weather-read',/\S/u,/\S/u]
  ]));

  await page.keyboard.press('h');
  const help=page.locator('#help');
  for(const [key,selector,en,zh] of handbook) await phase('handbook '+key,async()=>{
    const panel=await openHandbook(help,key,language);
    await measure(['handbook-'+key,panel],[[selector,en,zh]]);
  });
  await help.locator('#help-close').click();

  await page.locator('#fish-open').click();
  const fish=page.locator('#fish-book');
  if(!await fish.isVisible()) await page.locator('#fish-kit').click();
  await fish.locator('#fish-method-float').click();
  assert.equal(await fish.locator('#fish-method-float').getAttribute('aria-pressed'),'true');
  await phase('float tackle',()=>measure(['tackle-aboard','#fish-book'],[
    ['#fish-method-float','Float fishing','浮漂垂钓'],floatDepthWitness
  ]));
  await fish.locator('#fish-method-bottom').click();
  assert.equal(await fish.locator('#fish-method-bottom').getAttribute('aria-pressed'),'true');
  await phase('bottom tackle',()=>measure(['tackle-bottom','#fish-book'],[['label[for=fish-sinker]','Sinker','铅坠']]));
  await fish.locator('#fish-book-close').click();
  await page.locator('#fish-journal').click();
  await fish.locator('#fish-search').fill(language==='en'?'Sardine':'沙丁鱼');
  await fish.locator('#fish-records [data-species=sardine] button').click();
  await measure(['fish-guide','#fish-book'],[['#fish-name','Sardine','沙丁鱼'],['#fish-facts',/\S/u,/\S/u]]);
  await fish.locator('#fish-book-close').click();
}

async function openHandbook(help,key,language) {
  const button=help.locator('#help-tabs button[data-manual='+key+']');
  await button.click();
  assert.equal(await button.getAttribute('aria-pressed'),'true');
  const panel='#help-body .manual-page[data-manual='+key+']:not([hidden])';
  if(key==='trial') await help.locator(panel+' details > summary').click();
  if(key==='settings') {
    const picker=help.locator('#game-language');
    assert.deepEqual(await picker.locator('option').allTextContents(),language==='en'?['English','Simplified Chinese']:['English','简体中文']);
  }
  return panel;
}

async function mobileHandbook(browser,site,screenshotFolder) {
  const results=[], errors=[];
  for(const language of ['en','zh']) {
    try {await isolated(browser,site,language,widths[2],async page=>{
      await openOrdinaryFree(page,site,language);
      await ordinaryReady(page,language,{underway:true});
      await page.keyboard.press('h');
      const help=page.locator('#help');
      for(const [key,selector,en,zh] of handbook.filter(([key])=>key==='settings'||language==='en'&&key==='trial')) {
        try {
          const panel=await openHandbook(help,key,language);
          const row=await audit(page,language,['handbook-'+key,panel],[[selector,en,zh]],screenshotFolder);
          if(key==='trial') {
            const select=help.locator('#scene-course'), link=help.locator('#scene-sail');
            await select.click({trial:true}); await link.click({trial:true});
            assert.ok((await select.boundingBox()).height>=44 && (await link.boundingBox()).height>=44);
            await select.selectOption('pine-camp');
            const chosen=await page.evaluate(captureHarbour,panel);
            const scene=chosen.selects.find(record=>record.path==='select#scene-course');
            assert.equal(scene.selected,'Windswept Pine Island · Woodland anchorage');
            assert.ok(scene.size<=scene.room,JSON.stringify(scene));
            assert.deepEqual(chosen.clipped,[]);
            assert.equal(new URL(await link.getAttribute('href')).searchParams.get('scene'),'pine-camp');
            row.scene=scene;
          }
          const inner=await help.locator('#help-body').evaluate(node=>({scrollWidth:node.scrollWidth,clientWidth:node.clientWidth}));
          assert.ok(inner.scrollWidth<=inner.clientWidth+1,JSON.stringify(inner));
          results.push({...row,inner});
        } catch(error) {errors.push({language,key,message:error.message});}
      }
    });} catch(error) {errors.push({language,stage:'ordinary entry',message:error.message});}
  }
  console.log(JSON.stringify({scope:'ordinary handbook at 390px',results,errors}));
  assert.deepEqual(errors,[]);
}

async function campScreen(page,site,language,measure) {
  await page.goto(new URL('?scene=pine-camp',site.url).href,{waitUntil:'domcontentloaded'});
  await ordinaryReady(page,language,{scene:'pine-camp',underway:true});
  await page.locator('#deck-tools-toggle').click();
  await page.locator('#anchor-drop').click();
  await page.locator('#anchor-watch').waitFor({state:'visible',timeout:20000});
  await page.locator('#shore-land').click({timeout:20000});
  await page.locator('html[data-ashore] #shore-controls').waitFor({state:'visible'});
  const wood=page.locator('#camp-add-wood');
  // Landing faces the actual hearth; stop at the first visible fire controls.
  // Walk using the same held physical key as the player, not a scene teleport.
  await page.keyboard.down('w');
  try {await wood.waitFor({state:'visible',timeout:7000});}
  finally {await page.keyboard.up('w');}
  await measure(['camp','#shore-controls'],[
    ['header strong','Windswept Pine Island · Woodland camp','风剪松岛 · 林边营地'],
    ['#camp-add-wood','Add wood','添柴'],['#camp-ignite','Light fire','点火'],['#camp-fire-status',/\S/u,/\S/u]
  ]);
}

async function wreckFromBackup(page,site,language,measure,filename) {
  const raw=JSON.parse(await fs.readFile(filename,'utf8'));
  const {casualty,epoch}=raw.account?.navigation ?? {};
  // The filename is an explicitly supplied project test archive, never a
  // player profile. Only the original import form owns state changes.
  assert.equal(raw.format,'lone-sail-save');
  assert.equal(raw.version,3);
  assert.ok(casualty?.id && Number.isSafeInteger(epoch) && plainHan.test(casualty.reason),'Expected an original archived Chinese wreck receipt.');
  assert.ok(!raw.storage?.['lone-sail.language'],'The anonymous test archive must not override browser language.');
  await importProjectArchive(page,filename,site,language);
  await measure(['wreck','#wreck-report'],[
    ['#wreck-title',/\S/u,/\S/u],['#wreck-reason',/capsiz|flood|wave|couldn.t get back/iu,/\p{Script=Han}/u],
    ['#wreck-loss',/\S/u,/\S/u],['#wreck-return',/Return to port/u,/返回港口/u]
  ]);
}

async function album(page) {
  if(!await page.locator('#port-office').isVisible()) await page.locator('#port-open').click();
  await page.locator('#port-office [data-office=journal]').click();
  await page.locator('#nature-open').waitFor({state:'visible'});
}

const albumPhotoSelector='.nature-album figure img';

function albumPhotoReadout(img) {
  const scheme=value=>value?.match(/^[a-z][a-z0-9+.-]*(?=:)/iu)?.[0] ?? (value?'relative':null);
  return {assignedScheme:scheme(img.getAttribute('src')),currentScheme:scheme(img.currentSrc),
    complete:img.complete,width:img.naturalWidth,height:img.naturalHeight,connected:img.isConnected,title:img.alt};
}

async function readAlbumPhoto(page) {
  const albumImage=page.locator(albumPhotoSelector).first();
  await albumImage.waitFor({state:'visible',timeout:5000});
  let sourceReady;
  try {
    sourceReady=await page.waitForFunction(selector=>{
      const img=document.querySelector(selector);
      return img?.getClientRects().length && (img.currentSrc || img.getAttribute('src')) ? img : null;
    },albumPhotoSelector,{timeout:5000});
  } catch(error) {
    const state=await albumImage.evaluate(albumPhotoReadout,undefined,{timeout:1500}).catch(()=>null);
    throw new Error('Album did not assign a live source: '+JSON.stringify(state),{cause:error});
  }
  try {
    const failure=await sourceReady.evaluate(async img=>{
      try {await img.decode(); return null;}
      catch(error) {return error.name;}
    });
    const photo=await sourceReady.evaluate(albumPhotoReadout);
    assert.ok(!failure && photo.connected && photo.complete && photo.currentScheme && photo.width>0 && photo.height>0,
      'Album image did not decode: '+JSON.stringify({...photo,failure}));
    assert.match(photo.title,/^Whale (?:spout|tail slipping under|breaching|breaking the surface)$/u);
    return photo;
  } finally {await sourceReady.dispose();}
}

async function photoPostcard(browser,site) {
  await isolated(browser,site,'en',widths[0],async page=>{
    await page.goto(new URL('?scene=15',site.url).href,{waitUntil:'domcontentloaded'});
    await ordinaryReady(page,'en',{scene:'15',underway:true});
    await album(page);
    assert.equal(await page.getByText('This album is empty.',{exact:true}).count(),1);
    await page.locator('#nature-open').click();
    await page.locator('#nature-shutter').click();
    // Verify the browser decodes a genuine recorded photo; do not supply one.
    await page.waitForFunction(()=>document.getElementById('nature-shutter')?.disabled===false);
    await page.locator('#nature-stow').click();
    await album(page);
    const photo=await readAlbumPhoto(page);
    await page.getByRole('button',{name:'Make a postcard · '+photo.title,exact:true}).click();
    const card=page.locator('#postcard-preview');
    await card.waitFor({state:'visible'});
    // The editor independently reads and decodes the original before wiring
    // its redraw and enabling the download button.
    await page.locator('#postcard-download:enabled').waitFor({state:'visible'});
    await page.evaluate(()=>window.harborReadout.watch('#postcard-preview'));
    // Editing this application control redraws the same real image; leave
    // the text empty again before the positive sample and actual download.
    const message=page.locator('#postcard-message');
    await message.fill('From the deck');
    await message.fill('');
    await page.waitForFunction(()=>window.harborReadout.read().some(row=>row.method==='fillText' && row.y===478));
    const record=await page.evaluate(captureHarbour,'#office-content');
    const draws=record.canvas.filter(row=>row.canvas==='postcard-preview' && row.method==='fillText' && [51,478].includes(row.y));
    assert.deepEqual(draws.map(row=>row.y),[51,478]);
    assert.equal(draws[0].text,'LonelySail · '+photo.title);
    assert.match(draws[1].text,/\s·\s+Egret\s+·\s/u);
    assert.deepEqual(languageFindings(record,'en'),[]);
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#postcard-download').click()]);
    const png=await buffer(await download.createReadStream());
    assert.equal(png.toString('ascii',1,4),'PNG');
    const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
    assert.equal(width,800); assert.equal(height,610);
    console.log(JSON.stringify({surface:'journal photo postcard',photo,draws,width,height,bytes:png.length}));
  });
}

async function importProjectArchive(page,file,site,language) {
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await ordinaryReady(page,language);
  await page.keyboard.press('h');
  await page.locator('#help-tabs [data-manual=save]').click();
  await page.locator('#save-import-file').setInputFiles(file);
  const reload=page.waitForEvent('framenavigated',frame=>frame===page.mainFrame());
  await page.locator('#decision-accept').click();
  await reload;
  await ordinaryReady(page,language);
}

async function openRestoredMailPaper(page) {
  const office=page.locator('#port-office');
  await office.locator('[data-mail-office=resume]').click();
  // The voyage's new epoch restores its position and closes the office. Do
  // not try to click a close control that the transaction is removing.
  await office.waitFor({state:'hidden'});
  await page.locator('html[data-underway]').waitFor({state:'attached'});
  const paper=page.locator('#mail-watch:not([hidden]) [data-mail-action=paper]:enabled');
  await paper.waitFor({state:'visible'});
  const course=await page.locator('#course-read').innerText();
  assert.match(course,/^\d{3}°\s*\S+/u);
  await page.evaluate(()=>window.harborReadout.watch('#mail-plot'));
  await paper.click();
  await page.locator('#mail-paper[open] #mail-plot').waitFor({state:'visible'});
  return course;
}

async function mailPlot(browser,site,archive) {
  assert.ok(archive,'A project test archive with real recorded bearings is required. Not exercised without it.');
  const raw=JSON.parse(await fs.readFile(archive,'utf8'));
  const voyage=raw.account?.offshoreMail?.active;
  assert.equal(raw.format,'lone-sail-save');
  assert.equal(raw.version,3);
  assert.equal(voyage?.stage,'search');
  assert.ok(voyage.bearings.length>0,'No genuine bearings to plot');
  const bearings=voyage.bearings.slice(-2).map(row=>String(Math.round(row.bearing)%360).padStart(3,'0')+'°');
  for (const language of ['en','zh']) await isolated(browser,site,language,widths[0],async page=>{
    await importProjectArchive(page,archive,site,language);
    await page.locator('#port-open').click();
    await page.locator('[data-office=mail]').click();
    const course=await openRestoredMailPaper(page);
    await page.waitForFunction(()=>window.harborReadout.read().some(row=>row.canvas==='mail-plot' && row.method==='fillText'));
    const record=await page.evaluate(captureHarbour,'#mail-paper');
    const words=record.canvas.filter(row=>row.canvas==='mail-plot' && row.method==='fillText').map(row=>row.text);
    assert.ok(words.includes(language==='en'?'N':'北'));
    assert.ok(words.includes(language==='en'?'A':'甲'));
    assert.deepEqual(languageFindings(record,language),[]);
    assert.match(await page.locator('#mail-paper-hint').innerText(),/\S/u);
    const notes=await page.locator('#mail-notes').innerText();
    for(const bearing of bearings) assert.ok(notes.includes(bearing),'Missing original '+bearing+': '+notes);
    console.log(JSON.stringify({surface:'Sea Post listening chart',language,course,words:[...new Set(words)],
      bearings:voyage.bearings.length,notes}));
  });
}


async function historicDailyLog(browser,site,archive) {
  assert.ok(archive,'A project test archive with a completed log day is required. Not exercised without it.');
  const raw=JSON.parse(await fs.readFile(archive,'utf8'));
  assert.equal(raw.format,'lone-sail-save');
  assert.equal(raw.version,3);
  const number=raw.account?.logbook?.days?.findLastIndex(day=>day.sailed)+1;
  assert.ok(number>0,'The test archive needs an actual previous sailing day.');
  for(const language of ['en','zh']) await isolated(browser,site,language,widths[0],async page=>{
    await importProjectArchive(page,archive,site,language);
    await album(page);
    const panel=page.locator('#port-office');
    await panel.getByRole('button',{name:language==='en'?'Voyage log':'航海日志',exact:true}).click();
    await panel.getByRole('button',{name:language==='en'?'Old logbook · Second half':'旧日志 · 后半本',exact:true}).click();
    const day=panel.locator('.voyage-log-history details').filter({
      has:page.locator('summary').filter({hasText:new RegExp('^'+(language==='en'?'Day '+number:'第'+number+'日')+' ·','u')})
    });
    await day.waitFor({state:'visible'});
    if (await day.getAttribute('open')===null) await day.locator('summary').click();
    const reading=await page.evaluate(captureHarbour,'#office-content');
    assert.ok(reading.dom.length>0);
    assert.deepEqual(languageFindings(reading,language),[]);
    console.log(JSON.stringify({surface:'Daily voyage log',language,date:await day.locator('summary').innerText(),copy:await day.locator('p').first().innerText()}));
  });
}

// A fresh directory and an all-green matrix are mandatory before composing a
// sheet. Keep all 23 originals; the three not in the sheet remain linked in its index.
async function contactSheet(directory) {
  const separate=new Set(['harbor-fishhold','handbook-settings','handbook-save']);
  const selected=screens.filter(place=>!separate.has(place));
  assert.equal(selected.length,20);
  const fileFor=place=>place.startsWith('harbor-')?place+'.jpg':
    ['world-chart','coastal-chart','boatyard'].includes(place)?'world-language-'+place+'.jpg':'final-'+place+'.jpg';
  const files=await Promise.all(screens.map(async place=>{
    const file=fileFor(place), bytes=await fs.readFile(path.join(directory,file));
    assert.ok(bytes.length>2048 && bytes[0]===255 && bytes[1]===216,place+' did not produce a real JPEG');
    return [place,{file,bytes}];
  }));
  const lookup=new Map(files);
  const xStride=326, yStride=231;
  const small=selected.map((place,i)=>{
    const x=10+(i%4)*xStride, y=37+Math.floor(i/4)*yStride;
    return '<image x="'+x+'" y="'+y+'" width="320" height="200" href="data:image/jpeg;base64,'+
      lookup.get(place).bytes.toString('base64')+'"/><text x="'+(x+4)+'" y="'+(y+218)+'">'+(i+1)+'. '+place+'</text>';
  });
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1320" height="1200" viewBox="0 0 1320 1200">'+
    '<rect width="1320" height="1200" fill="#152a30"/><g fill="#eff0e8" font-family="sans-serif" font-size="14">'+
    '<text x="13" y="22">LonelySail · 20 views from the 23 measured English screens (1280 px)</text>'+small.join('')+'</g></svg>';
  await fs.writeFile(path.join(directory,'english-contact-sheet.svg'),svg,{flag:'wx'});
  const index=files.map(([place,{file}])=>'- ['+place+']('+file+')'+(separate.has(place)?' (separate evidence)':''));
  await fs.writeFile(path.join(directory,'english-screen-index.md'), '# English screens\n\n'+index.join('\n')+'\n',{flag:'wx'});
}
function parseArgs(args) {
  const result={};
  for (const arg of args) {
    const i=arg.indexOf('=');
    if (i===-1) {
      if(arg==='--remaining') result.remaining=true;
      else {
        assert.ok(['--postcard','--matrix','--photo','--mail','--daily','--handbook-mobile'].includes(arg),arg);
        result.mode=arg.slice(2);
      }
    } else {
      const key=arg.slice(2,i);
      assert.ok(['screenshots','wreck-backup','mail-backup','daily-backup'].includes(key) && arg.startsWith('--') && arg.slice(i+1),arg);
      result[key]=arg.slice(i+1);
    }
  }
  assert.ok(!result.remaining || !result.mode || result.mode==='matrix','--remaining is only a matrix selection.');
  return result;
}

function reviewMatrix(rows,expected=screens) {
  const visited=new Set(rows.map(row=>row.place));
  return expected.filter(place=>!visited.has(place));
}

// Only inputs to the actual browser phases are selected, never their checks.
// The original full matrix still needs every screen of the same complete run.
function matrixScope(language,width,remaining,wreck) {
  const harbor=!remaining || language==='zh' && width!==1280;
  const chartsAndCamp=!remaining || language==='zh';
  const expected=remaining ? [
    ...commonScreensOnly,...(harbor?harborScreens:[]),...(chartsAndCamp?[...chartScreens,'camp']:[]),...(wreck?['wreck']:[])
  ] : screens;
  return {harbor,chartsAndCamp,expected,
    unselected:remaining?screens.filter(place=>place!=='wreck'&&!expected.includes(place)):[],
    unexercised:wreck?[]:['wreck (no qualifying project archive supplied)']};
}

async function matrix(browser,site,{screenshots,wreck,remaining}) {
  const results=[];
  for(const language of ['en','zh']) for(const viewport of widths) {
    const rows=[],errors=[], scope=matrixScope(language,viewport.width,remaining,wreck);
    const measure=async(page,view,witnesses)=>rows.push(await audit(page,language,view,witnesses,screenshots));
    const phase=async(name,run)=>{
      try { await run(); }
      catch(error) { errors.push({phase:name,reason:error.message}); }
    };
    await phase('start, underway, handbook and fishing',()=>isolated(browser,site,language,viewport,
      page=>commonScreens(page,site,language,(...args)=>measure(page,...args),phase)));
    if(scope.harbor) await phase('nine ordinary harbor desks',async()=>{
      const run=await visitHarbour(browser,site,language,viewport,screenshots);
      for (const row of run.report) {
        assert.deepEqual(row.findings,[],JSON.stringify(row));
        assert.deepEqual(row.clipped,[],JSON.stringify(row));
        assert.ok(Object.values(row.overflow).every(value=>value<=1),JSON.stringify(row));
        if (row.desk) rows.push({...row,place:'harbor-'+row.desk});
      }
    });
    if(scope.chartsAndCamp) await phase('world sheet, local sheet and ordinary boatyard',async()=>{
      const run=await visitWorld(browser,site,language,viewport,screenshots,{zhBoatyard:false});
      if(run.failure) errors.push({phase:'chart and boatyard',...run.failure});
      for (const row of run.report) {
        if (!['world-chart','coastal-chart','boatyard'].includes(row.place)) continue;
        assert.deepEqual(row.findings,[],JSON.stringify(row));
        assert.deepEqual(row.clipped,[],JSON.stringify(row));
        assert.ok(Object.values(row.overflow).every(value=>value<=1),JSON.stringify(row));
        if(row.place!=='boatyard') assert.ok(row.named.length>0,JSON.stringify(row));
        rows.push(row);
      }
    });
    if(scope.chartsAndCamp) await phase('camp via an ordinary landing',()=>isolated(browser,site,language,viewport,
      page=>campScreen(page,site,language,(...args)=>measure(page,...args))));
    if(wreck) await phase('legacy Story wreck via its archive dialog',()=>isolated(browser,site,language,viewport,
      page=>wreckFromBackup(page,site,language,(...args)=>measure(page,...args),wreck)));
    const missing=reviewMatrix(rows,scope.expected);
    results.push({language,viewport,rows,missing,errors,...(remaining?{unselected:scope.unselected,unexercised:scope.unexercised}:{})});
    console.log(JSON.stringify(results.at(-1)));
  }
  assert.deepEqual(results.flatMap(({language,viewport,missing,errors})=>missing.length||errors.length?
    [{language,viewport,missing,errors}]:[]),[],'A screen that was not reached and measured is not a pass.');
  return results;
}

async function main(args=[]) {
  const options=parseArgs(args);
  if(options.screenshots) {
    await fs.mkdir(options.screenshots,{recursive:true});
    assert.deepEqual(await fs.readdir(options.screenshots),[],'Use an empty private folder; old screenshots are not evidence for this build.');
  }
  const site=await startSite();
  let browser;
  try {
    browser=await launchBrowser({args:[...defaultBrowserArgs(),'--mute-audio']});
    if (options.mode==='postcard') console.log(JSON.stringify(await chartPostcard(browser,site)));
    else if(options.mode==='photo') await photoPostcard(browser,site);
    else if(options.mode==='mail') await mailPlot(browser,site,options['mail-backup']);
    else if(options.mode==='daily') await historicDailyLog(browser,site,options['daily-backup']);
    else if(options.mode==='handbook-mobile') await mobileHandbook(browser,site,options.screenshots);
    else {
      await matrix(browser,site,{screenshots:options.screenshots,wreck:options['wreck-backup'],remaining:options.remaining});
      if(options.screenshots && !options.remaining) await contactSheet(options.screenshots);
    }
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
}

module.exports={chartPostcard,readChartCard,readAlbumPhoto,openOrdinaryStory,openRestoredMailPaper,main,reviewMatrix,screens,
  launchWitness,floatDepthWitness,matrixScope};
if(require.main===module) main(process.argv.slice(2)).catch(error=>{console.error(error);process.exitCode=1;});
