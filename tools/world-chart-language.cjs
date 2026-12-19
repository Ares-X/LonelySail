'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {startSite}=require('./web-entry-smoke.cjs');
const {defaultBrowserArgs,launchBrowser}=require('./browser.cjs');
const {installCanvasAudit,captureHarbour,languageFindings,checkContent,expectOrdinaryFree,openOrdinaryFree}=require('./harbour-language.cjs');

const view={
  en:{world:'World chart',local:'Coastal chart',port:'Setsail Harbor',fleet:'Boatyard',
    names:['Egret','Danxia','Duxing','Yeya','Evernight'],
    seas:['Cloudmirror Sea','Turnsail Basin','Startide Sea','Longisle Channel','Capricorn Basin','Storm Strait','Northcrown Reach']},
  zh:{world:'世界航海图',local:'近海航行图',port:'起航港',fleet:'船坞选船',
    names:['白鹭','丹霞','渡星','夜鸦','永夜'],
    seas:['云镜海','回帆海盆','星潮海','长屿水道','南回海盆','风暴海峡','北冕外海']}
};
const boats=['sloop','junk','catamaran','corsair','black-pearl'];
const boatyardWitnesses=[
  ['#fleet-title',view.en.fleet,view.zh.fleet],
  ...boats.map((id,i)=>['.fleet-ship[data-ship="'+id+'"] .ship-name',view.en.names[i],view.zh.names[i]]),
  ['.fleet-ship[data-ship=sloop] [data-fleet-stat=length]',/^Length \d+(?:\.\d+)? m$/u,/^船长 \d+(?:\.\d+)? 米$/u]
];
const southernSeas=[
  ['south-coral','South Coral Sea','南珊瑚海'],['copper-current','Copper Coast Current','铜岸寒流'],
  ['roaring-westerlies','Roaring Westerlies','咆哮西风带'],['south-polar-drift','Southcrown Ice Sea','南冠浮冰海']
];

function directoryPointer(row) {
  const list=row.closest('#places'), aside=row.closest('#chart-aside');
  const label=row.querySelector('.place-name');
  const rect=node=>node?.getBoundingClientRect().toJSON() ?? null;
  const lr=rect(list), ar=rect(aside), target=rect(label), button=rect(row);
  const clip={left:Math.max(0,lr.left,ar.left),right:Math.min(innerWidth,lr.right-1,ar.right),
    top:Math.max(0,lr.top,ar.top),bottom:Math.min(innerHeight,lr.bottom,ar.bottom)};
  const point={x:Math.floor((target.left+target.right)/2),y:Math.floor((target.top+target.bottom)/2)};
  const inside=point.x>clip.left && point.x<clip.right && point.y>clip.top && point.y<clip.bottom;
  const hit=document.elementFromPoint(point.x,point.y);
  const hitRow=hit?.closest('[data-place]');
  const wheel={x:Math.floor((clip.left+clip.right)/2),y:Math.floor((clip.top+clip.bottom)/2)};
  return {point,inside,clear:inside && row.contains(hit),
    wheel:clip.right>clip.left && clip.bottom>clip.top && list.contains(document.elementFromPoint(wheel.x,wheel.y)) ? wheel : null,
    delta:point.y-wheel.y,scrollTop:list.scrollTop,maxScroll:list.scrollHeight-list.clientHeight,
    asideScrollTop:aside.scrollTop,button,target,clip,list:lr,aside:ar,overflow:row.scrollWidth-row.clientWidth,
    blocker:hit && !row.contains(hit) ? {id:hitRow?.dataset.place ?? null,tag:hit.tagName,rect:rect(hit),owner:rect(hitRow),
      overflow:hitRow ? hitRow.scrollWidth-hitRow.clientWidth : null} : null};
}

async function selectDirectoryPlace(page,row,id) {
  const trace=[];
  for (let step=0;step<24;step++) {
    const observation=await row.evaluate(directoryPointer);
    const {point,wheel,delta,scrollTop,maxScroll,clear,blocker}=observation;
    trace.push({scrollTop,asideScrollTop:observation.asideScrollTop,delta,blocker:blocker?.id});
    if (clear) {
      await page.mouse.click(point.x,point.y);
      try { await row.and(page.locator('[aria-pressed=true]')).waitFor({state:'visible',timeout:1500}); }
      catch (cause) {
        throw Error('Directory click did not select its verified target: '+JSON.stringify({id,observation,
          after:await row.evaluate(directoryPointer),trace}),{cause});
      }
      return;
    }
    if (!wheel || Math.abs(delta)<4 || (delta<0 ? scrollTop<=0 : scrollTop>=maxScroll)) {
      throw Error('Directory target is not clickable: '+JSON.stringify({id,observation,trace}));
    }
    // Reproduce a player's wheel over the list, not Playwright's nested
    // auto-scroll or a script changing scrollTop. The click must still hit.
    await page.mouse.move(wheel.x,wheel.y);
    await page.mouse.wheel(0,Math.sign(delta)*Math.min(60,Math.max(12,Math.abs(delta))));
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  }
  throw Error('Directory target is not clickable after normal scrolling: '+
    JSON.stringify({id,observation:await row.evaluate(directoryPointer),trace}));
}

async function openFullCoastalSheet(page,chart,berth,watch) {
  const index=chart.locator('#chart-index'), aside=chart.locator('#chart-aside');
  const plot=chart.locator('#plot-wrap'), paper=chart.locator('#chart-plot');
  const before=await paper.boundingBox();
  assert.ok(before?.width>0 && before.height>0,'Open chart paper has no size');
  assert.equal(await index.getAttribute('aria-expanded'),'true');
  await index.click();
  await aside.waitFor({state:'hidden'});
  assert.equal(await index.getAttribute('aria-expanded'),'false');
  assert.equal(await berth.getAttribute('aria-pressed'),'true');
  assert.equal(await plot.getAttribute('data-view'),'local');
  assert.equal(await chart.locator('#chart-local').getAttribute('aria-pressed'),'true');
  await page.waitForFunction(({width,height})=>{
    const paper=document.getElementById('chart-plot').getBoundingClientRect();
    return paper.width>width+.5 || paper.height>height+.5;
  },{width:before.width,height:before.height},{timeout:3000});
  // The existing chart loop redraws the resized paper. Clicking the berth or
  // a chart mark again would reopen the index and shrink it before the draw.
  await watch('#chart:has(#chart-aside[hidden] button[data-place=home][aria-pressed=true]) #plot-wrap[data-view=local]');
}

async function visit(browser,site,language,viewport,folder,{zhBoatyard}) {
  const labels=view[language], report=[], errors=[];
  const context=await browser.newContext({locale:language==='en'?'en-US':'zh-CN',viewport});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(installCanvasAudit);
  const chart=page.locator('#chart'), fleet=page.locator('#fleet'), office=page.locator('#port-office');
  const plot=chart.locator('#plot-wrap');
  const expectDeckName=name=>page.waitForFunction(expected=>document.getElementById('deck-vessel')?.textContent===expected,name);
  async function openBoatyard(locale) {
    await page.locator('#port-open').click();
    await checkContent(office,[['#office-title',view.en.port,view.zh.port],['#shore-open','Go ashore','上岸']],locale,'working shipyard port');
    const tab=office.locator('[data-office=shipyard]');
    await tab.click();
    assert.equal(await tab.getAttribute('aria-pressed'),'true');
    await office.locator('#office-content [data-shipyard=fleet]').click();
    await fleet.waitFor({state:'visible'});
    const progress=fleet.getByRole('region',{name:locale==='en'?'Voyage progress':'三线海历',exact:true});
    await progress.waitFor({state:'visible'});
    assert.equal(await progress.getAttribute('id'),'fleet-seamanship');
    assert.equal(await progress.getAttribute('lang'),locale==='en'?'en':'zh-Hans');
  }
  const watch=selector=>page.evaluate(selector=>window.harborReadout.watch(selector),selector);
  async function collect(place,selector,witnesses,canvasExpected=[],region=false) {
    const observed=await checkContent(page.locator(selector),witnesses,language,place);
    if (canvasExpected.length || region) {
      try {
        await page.waitForFunction(expected=>window.harborReadout.read().some(row=>row.canvas==='chart-plot' &&
          row.method==='fillText' && (!expected.length || expected.includes(row.text))),
        canvasExpected,region?{timeout:1800}:undefined);
      } catch (error) {
        if (!region || error.name!=='TimeoutError') throw error;
        // A region does not draw its own title on the canvas. Do not use
        // the DOM title or an empty sample as proof of native canvas text.
      }
    }
    const scopes=region?['#places','#chart-detail']:[selector];
    const records=[];
    for (const scope of scopes) records.push(await page.evaluate(captureHarbour,scope));
    const chartText=records[0].canvas.filter(row=>row.canvas==='chart-plot');
    const fill=chartText.filter(row=>row.method==='fillText').map(row=>row.text);
    const named=fill.filter(text=>canvasExpected.includes(text));
    assert.ok(!canvasExpected.length || named.length,place+' did not draw a known location');
    const findings=records.flatMap((record,i)=>languageFindings(i?{...record,canvas:[]}:record,language));
    const clipped=records.flatMap(record=>record.clipped);
    const overflow=region?Object.fromEntries(records.flatMap((record,i)=>
      Object.entries(record.overflow).map(([key,value])=>[scopes[i]+':'+key,value]))):records[0].overflow;
    const canvas=canvasExpected.length ? chartText.length : region
      ? {status:fill.length?'native canvas text observed':'not exercised (no native fillText captured)',fill} : 'not sampled at this stage';
    report.push({place,named,findings,clipped,overflow,canvas,
      ...(place==='boatyard'?{witnesses:observed}:{}),
      ...(region?{scopes:records.map((record,i)=>({selector:scopes[i],text:record.dom.length,attributes:record.attr.length}))}:{})});
    if (!region && place!=='coastal-index' && folder && language==='en' && viewport.width===1280) {
      await page.locator(selector).evaluate(node=>Promise.allSettled(node.getAnimations()
        .filter(animation=>animation.playState==='running' && animation.effect?.getTiming().iterations!==Infinity)
        .map(animation=>animation.finished)));
      await page.screenshot({path:path.join(folder,'world-language-'+place+'.jpg'),type:'jpeg',quality:90});
    }
    return observed;
  }
  async function visitCharts() {
    await page.locator('#chart-open').click();
    // Close the real index while viewing the world sheet, to give names room
    // on a narrow screen; the same button opens it for choosing a harbor.
    const index=chart.locator('#chart-index'), aside=chart.locator('#chart-aside');
    if (await aside.isVisible()) await index.click();
    assert.equal(await index.getAttribute('aria-expanded'),'false');
    await chart.locator('#chart-world').click();
    assert.equal(await plot.getAttribute('data-view'),'world');
    assert.equal(await chart.locator('#chart-world').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('html').getAttribute('data-game-language'),language);
    // Reset after the mode switch and wait for a real draw in this mode.
    await watch('#chart #plot-wrap[data-view=world]');
    await chart.locator('#chart-world').click();
    await collect('world-chart','#chart',[['#chart-title',view.en.world,view.zh.world]],labels.seas);
    if (!await aside.isVisible()) await index.click();
    assert.equal(await index.getAttribute('aria-expanded'),'true');
    await chart.locator('#chart-waters').click();
    const south=[];
    for (const [id,en,zh] of southernSeas) {
      const row=chart.locator('#places button[data-place='+id+']');
      // A draw from the last area cannot satisfy this area's canvas audit.
      await watch('#chart:has(#places button[data-place='+id+'][aria-pressed=true]) #plot-wrap[data-view=region]');
      await selectDirectoryPlace(page,row,id);
      assert.equal(await row.getAttribute('aria-pressed'),'true');
      assert.equal(await plot.getAttribute('data-view'),'region');
      const names=await collect('southern-region-'+id,'#chart',[
        ['#places button[data-place='+id+'] .place-name',en,zh],['#chart-destination',en,zh],['#chart-title',en,zh]
      ],[],true);
      south.push({id,label:names[0].text});
    }
    report.push({place:'southern-chart-index',labels:south});
    await chart.locator('#chart-coasts').click();
    // Select the actual port, never a landmark with the same display name.
    const berth=chart.locator('#places button[data-place=home]');
    await berth.click();
    assert.equal(await berth.getAttribute('aria-pressed'),'true');
    assert.equal(await plot.getAttribute('data-view'),'local');
    assert.equal(await chart.locator('#chart-local').getAttribute('aria-pressed'),'true');
    // The destination lives in the index. Audit it while it is genuinely
    // visible, then give the coastal paper the room available to the player.
    await watch('#chart-aside');
    await collect('coastal-index','#chart-aside',[['#chart-destination',view.en.port,view.zh.port]]);
    await openFullCoastalSheet(page,chart,berth,watch);
    await collect('coastal-chart','#chart',[['#chart-title',view.en.local,view.zh.local]],[labels.port]);
    await chart.locator('#chart-close').click();
  }
  try {
    await openOrdinaryFree(page,site,language);
    if (!zhBoatyard) await visitCharts();
    await watch('#fleet');
    await expectDeckName(labels.names[0]);
    await openBoatyard(language);
    const cards=fleet.locator('.fleet-ship');
    await cards.first().waitFor({state:'visible'});
    assert.equal(await cards.count(),boats.length);
    await collect('boatyard','#fleet',boatyardWitnesses);
    if(language==='en' && viewport.width===1280) {
      // Test player text separately from the anonymous zero-Han scan.
      const ownName='礁外来信', name=fleet.locator('#fleet-name'), activeName=fleet.locator('.fleet-ship[aria-pressed=true] .ship-name');
      await name.fill(ownName);
      await fleet.locator('#fleet-identity-save').click();
      await page.waitForFunction(expected=>document.querySelector('#fleet .fleet-ship[aria-pressed=true] .ship-name')?.textContent===expected,ownName);
      await fleet.locator('#fleet-close').click();
      await page.keyboard.press('h');
      await page.locator('#help button[data-manual=settings]').click();
      await page.locator('#game-language').selectOption('zh');
      await page.locator('#help-close').click();
      await expectDeckName(ownName);
      await openBoatyard('zh');
      assert.equal(await activeName.textContent(),ownName);
      assert.equal(await name.inputValue(),ownName);
      await page.reload({waitUntil:'domcontentloaded'});
      await expectOrdinaryFree(page,'zh');
      await expectDeckName(ownName);
      await openBoatyard('zh');
      await page.waitForFunction(expected=>document.querySelector('#fleet .fleet-ship[aria-pressed=true] .ship-name')?.textContent===expected,ownName);
      assert.equal(await activeName.textContent(),ownName);
      assert.equal(await name.inputValue(),ownName);
      report.push({place:'boatyard-name-reopen',bothLanguages:true,reopened:true,masthead:true});
    }
    assert.deepEqual(errors,[],'ordinary world-chart visit had page errors');
    return {language,viewport:viewport.width,report};
  } catch (error) {
    const failure={name:error.name,message:error.message,lastStage:report.at(-1)?.place ?? null,pageErrors:errors};
    if (!page.isClosed()) {
      const root=page.locator('#chart');
      try {
        failure.chart=await root.evaluate(node=>{
          const rect=selector=>node.querySelector(selector).getBoundingClientRect().toJSON();
          return {open:node.open,mode:node.querySelector('#plot-wrap').dataset.view,
            index:node.querySelector('#chart-index').getAttribute('aria-expanded'),
            selected:node.querySelector('#places [aria-pressed=true]')?.dataset.place ?? null,
            paper:rect('#chart-plot'),aside:rect('#chart-aside'),draws:window.harborReadout.read()};
        },undefined,{timeout:2000});
      } catch (cause) {failure.chartError=cause.message;}
      if(folder){
        const screenshot=path.join(folder,'world-failure-'+language+'-'+viewport.width+'.jpg');
        try {
          await page.screenshot({path:screenshot,type:'jpeg',quality:85,timeout:3500});
          failure.screenshot=screenshot;
        } catch (cause) {failure.screenshotError=cause.message;}
      }
    }
    return {language,viewport:viewport.width,report,failure};
  } finally {await context.close();}
}

async function main(folder,{remaining=false,zhBoatyard=false}={}) {
  assert.ok(!remaining || !zhBoatyard,'Choose either --remaining or --zh-boatyard');
  if(folder) await fs.mkdir(folder,{recursive:true});
  const site=await startSite();
  let browser;
  try {
    browser=await launchBrowser({args:[...defaultBrowserArgs(),'--mute-audio']});
    const rows=[];
    const locales=zhBoatyard?['zh']:['en','zh'];
    for(const language of locales) for(const viewport of [{width:1280,height:800},{width:800,height:850},{width:390,height:844}]) {
      if (remaining && language==='en' && viewport.width!==390) continue;
      const row=await visit(browser,site,language,viewport,folder,{zhBoatyard});
      rows.push(row);
      console.log(JSON.stringify(row));
    }
    const failures=rows.flatMap(row=>row.report.filter(stage=>stage.findings?.length || stage.clipped?.length ||
      Object.values(stage.overflow || {}).some(value=>value>1)).map(stage=>({...stage,locale:row.language,width:row.viewport})));
    const incomplete=rows.filter(row=>row.failure).map(({language,viewport,failure})=>
      ({language,viewport,lastStage:failure.lastStage,name:failure.name,message:failure.message}));
    assert.deepEqual({incomplete,failures},{incomplete:[],failures:[]},
      'Ordinary chart or boatyard did not complete, or has Han, provisional names or clipping');
    if(zhBoatyard) {
      console.log('Ordinary Chinese port-boatyard: '+rows.length+'/'+rows.length+
        ' widths; title, five names, length and accessible region. This run did not visit any charts.');
      return;
    }
    const visits=rows.length*3, labels=rows.length*southernSeas.length;
    const observed=rows.flatMap(row=>row.report).filter(stage=>stage.place.startsWith('southern-region-') && stage.canvas.fill.length).length;
    console.log('Ordinary charts and boatyard: '+visits+'/'+visits+' chart and port-boatyard visits, real text on both chart canvases, '+labels+
      ' southern index and detail checks; native text observed in '+observed+'/'+labels+' reached southern views.'+
      (remaining?' This run covered EN390 and all three Chinese widths.':' Custom name survives language change and reload in the masthead and boatyard.'));
  } finally {
    if(browser) await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
}

module.exports={main,directoryPointer,openFullCoastalSheet,boatyardWitnesses,visit};
