'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {startSite} = require('./web-entry-smoke.cjs');
const {defaultBrowserArgs, launchBrowser} = require('./browser.cjs');

// Ordinary Free Sailing: no QA construct, seed, saved account, fake clock or
// game-state installation. Canvas calls are observed, not replaced or redrawn.
const desks=[
  ['freight','Freight','货运栈桥',[
    ['.keeper-letter h3','A letter from Beacon Cape','灯岬的来信'],
    ['.keeper-letter blockquote',/There’s a crate of pilot lamps/u,/驳船上有一箱引航灯/u],
    ['.keeper-letter cite','Ruth, Beacon Cape pier','灯岬栈桥　阿岚']
  ]],
  ['mail','Sea Post','海上邮栈',[['.offshore-post h3','Sea post · The overdue mailboat','外海邮报 · 迟迟未归的邮艇']]],
  ['market','Dockside Restaurant','码头饭馆',[['.market-menu h3','Dockside Restaurant','码头饭馆']]],
  ['fishhold','Fish Market','鱼市收购',[
    ['.market-hold h3','Fish hold','随船鱼舱'],
    ['.market-hold .port-list > p',/^There’s no fish in the hold/u,/^舱里还没有鱼/u]
  ]],
  ['tackle','Supplies and Tackle','补给与钓具',[
    ['.market-shop h3','Tackle shop','码头钓具铺'],
    ['label[for=market-bait-quantity]','Quantity','购买份数'],['#market-bait-quantity']
  ]],
  ['shipyard','Shipwright','船匠工坊',[['[data-shipyard=fleet]','Open boatyard','换船']]],
  ['finance','Harbor Bank','港口钱庄',[['.treasury-share summary strong','Shipping partnership','航运合伙']]],
  ['journal','Journal','博物手记',[
    ['.nature-head h3','Voyage album','航海图册'],
    ['.archaeology-book h3','The search for Turning Tide Kiln','寻访回潮窑']
  ]],
  ['weather-survey','Offshore Weather Survey','外海测候',[
    ['.survey-office-actions [data-office-key=weather-survey-accept]','Collect survey log','领取测候簿']
  ]]
];
const han=/\p{Script=Han}/u;
const temporaryName=/working name|（暂名）|\(暂名\)/iu;

function installCanvasAudit() {
  let scope, draws=[], detached, serialized=[];
  const proto=CanvasRenderingContext2D.prototype;
  for (const method of ['fillText','strokeText']) {
    const native=proto[method];
    proto[method]=function(...args) {
      const result=Reflect.apply(native,this,args);
      const target=this.canvas, text=String(args[0]);
      if (scope && target.closest(scope) && target.getClientRects().length) {
        const canvas=target.id || target.className;
        if (!draws.some(row=>row.canvas===canvas && row.method===method && row.text===text)) draws.push({canvas,method,text,x:args[1],y:args[2]});
      }
      if (detached && !target.isConnected) {
        const rows=detached.get(target) ?? [];
        if (!rows.length) detached.set(target,rows);
        rows.push({method,text,x:args[1],y:args[2]});
      }
      return result;
    };
  }
  if (window.HTMLCanvasElement) {
    const canvas=window.HTMLCanvasElement.prototype, toBlob=canvas.toBlob;
    canvas.toBlob=function(...args) {
      const result=Reflect.apply(toBlob,this,args);
      const text=detached?.get(this);
      if (text?.length) serialized.push({width:this.width,height:this.height,type:args[1]??'image/png',text:[...text]});
      return result;
    };
  }
  window.harborReadout={
    watch(selector){scope=selector;draws=[];},
    read(){return draws.slice();},
    watchExport(){detached=new WeakMap();serialized=[];},
    readExport(){detached=null;return serialized.slice();}
  };
}

async function captureHarbour(scope) {
  await document.fonts.ready;
  const root=document.querySelector(scope);
  const office=document.getElementById('office-content');
  const getElementPath=node=>[
    node.tagName.toLowerCase()+(node.id?'#'+node.id:''),
    node.dataset.officeKey && '[data-office-key='+node.dataset.officeKey+']',
    node.dataset.office && '[data-office='+node.dataset.office+']',
    node.name && '[name='+node.name+']'
  ].filter(Boolean).join('');
  const visible=node=>node.getClientRects().length>0 && getComputedStyle(node).visibility==='visible';
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const dom=[], attr=[], clipped=[], selects=[];
  const ctx=document.createElement('canvas').getContext('2d');
  for (let n; (n=walker.nextNode());) {
    const parent=n.parentElement, text=n.textContent.trim();
    // A closed disclosure can still give its inner inline nodes a client rect.
    const closure=parent.closest('details:not([open])');
    if (text && visible(parent) &&
        (!closure || closure.querySelector(':scope > summary')?.contains(parent)))
      dom.push({path:getElementPath(parent),text});
  }
  for (const node of [root,...root.querySelectorAll('*')]) {
    if (!visible(node)) continue;
    const closure=node.closest('details:not([open])');
    if (closure && !closure.querySelector(':scope > summary')?.contains(node)) continue;
    for (const name of ['aria-label','aria-valuetext','title','alt','placeholder']) {
      const text=node.getAttribute(name);
      if (text) attr.push({path:getElementPath(node),name,text});
    }
    if (node.matches('select')) {
      for (const option of node.options) attr.push({path:getElementPath(node),name:'option',text:option.textContent});
      const style=getComputedStyle(node), selected=node.selectedOptions[0]?.text;
      if (selected) {
        // The native dropdown may be wider; this measures the text actually
        // shown in the closed control and reserves room for its native arrow.
        ctx.font=style.fontWeight+' '+style.fontSize+' '+style.fontFamily;
        const size=ctx.measureText(selected).width;
        const room=node.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-(style.appearance==='none'?0:26);
        const measurement={path:getElementPath(node),selected,size,room};
        selects.push(measurement);
        if (size>room) clipped.push(measurement.path);
      }
    }
    if (node.matches('button,input,select,[role=button]') && node.clientWidth && node.scrollWidth>node.clientWidth+1)
      clipped.push(getElementPath(node));
  }
  const overflow={panel:root.scrollWidth-root.clientWidth,document:document.documentElement.scrollWidth-innerWidth,
    office:scope==='#port-office' ? office.scrollWidth-office.clientWidth : null};
  return {dom,attr,canvas:window.harborReadout?.read() || [],clipped,selects,overflow};
}

function languageFindings(record,locale) {
  return [...record.dom.map(row=>({...row,kind:'text'})),...record.attr.map(row=>({...row,kind:'attribute'})),
    ...record.canvas.map(row=>({...row,kind:'canvas'}))].filter(row=>temporaryName.test(row.text) || locale==='en' && han.test(row.text));
}

async function checkContent(content,witnesses,language,place) {
  await content.waitFor({state:'visible'});
  assert.ok((await content.innerText()).trim(),place+' has empty content');
  const observed=[];
  for (const [selector,en,zh] of witnesses) {
    const node=content.locator(selector);
    await node.waitFor({state:'visible'});
    const expected=language==='en'?en:zh;
    if (expected===undefined) {
      observed.push({selector});
      continue;
    }
    const text=(await node.innerText()).trim();
    if (expected instanceof RegExp) assert.match(text,expected,place+' '+selector+' showed '+JSON.stringify(text));
    else assert.equal(text,expected,place+' '+selector);
    observed.push({selector,text});
  }
  return observed;
}

const canvasNotExercised=[
  {surface:'Sea Post listening chart',status:'not exercised',reason:'No bearings were collected in this dockside visit.'},
  {surface:'Journal annotated image / postcard',status:'not exercised',reason:'No photograph was taken and no postcard was opened.'}
];

async function expectOrdinaryFree(page,language) {
  await page.waitForURL(url=>url.searchParams.get('voyage')==='free');
  await page.locator('html[data-boot="ready"][data-scene-presented]').waitFor({state:'attached',timeout:90000});
  assert.deepEqual(await page.evaluate(()=>({
    language:document.documentElement.dataset.gameLanguage,qa:typeof window.sailQA,
    href:location.search,manual:document.documentElement.hasAttribute('data-manual-frames')
  })),{language,qa:'undefined',href:'?voyage=free',manual:false});
}

async function openOrdinaryFree(page,site,language) {
  await page.goto(site.url,{waitUntil:'domcontentloaded'});
  await page.locator('#free-mode').click();
  await expectOrdinaryFree(page,language);
}

// Every desk is open to a skipper with a few returns behind them. The public build has no test hooks.
async function comeHomeOften(page) {
  await page.evaluate(async()=>{
    for (const {name} of await indexedDB.databases()) await new Promise((resolve,reject)=>{
      const open=indexedDB.open(name);
      open.onerror=()=>reject(open.error);
      open.onsuccess=()=>{
        const db=open.result;
        if (!db.objectStoreNames.contains('accounts')) {db.close(); resolve(); return;}
        const tx=db.transaction('accounts','readwrite'), store=tx.objectStore('accounts'), read=store.get('captain');
        read.onsuccess=()=>{
          const account=read.result;
          if (!account) return;
          account.navigation.tradeTrip={count:3,origin:account.navigation.berth,away:false};
          store.put(account,'captain');
        };
        tx.oncomplete=()=>{db.close(); resolve();};
        tx.onabort=()=>reject(tx.error);
      };
    });
  });
}

async function visitHarbour(browser, site, language, viewport, screenshotFolder) {
  const english=language==='en', report=[], errors=[];
  const context=await browser.newContext({locale:english?'en-US':'zh-CN',viewport});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  const panel=page.locator('#port-office');
  const content=panel.locator('#office-content');
  async function listen(place, {selector='#port-office',witnesses=[],desk,receipt}={}) {
    await page.locator(selector).waitFor({state:'visible'});
    const observed=await checkContent(selector==='#port-office'?content:page.locator(selector),witnesses,language,place);
    const record=await page.evaluate(captureHarbour,selector);
    report.push({place,desk,witnesses:observed,receipt,dom:record.dom.length,attributes:record.attr.length,
      findings:languageFindings(record,language),clipped:record.clipped,selects:record.selects,overflow:record.overflow});
    if (screenshotFolder && english && viewport.width===1280) {
      await page.screenshot({path:path.join(screenshotFolder,'harbor-'+place+'.jpg'),type:'jpeg',quality:90});
    }
  }
  async function status(pattern) {
    await page.waitForFunction(source=>{
      const node=document.getElementById('office-status');
      return node && !node.hasAttribute('data-error') && node.getClientRects().length &&
        new RegExp(source,'u').test(node.textContent);
    },pattern.source);
    const receipt=await panel.locator('#office-status').innerText();
    assert.match(receipt,pattern);
    return receipt;
  }
  async function select(desk) {
    const button=panel.locator('[data-office="'+desk+'"]');
    await button.click();
    return button;
  }
  try {
    await openOrdinaryFree(page,site,language);
    await comeHomeOften(page);
    await page.reload({waitUntil:'domcontentloaded'});
    await expectOrdinaryFree(page,language);
    await page.locator('#port-open').click();
    assert.equal(await panel.locator('[data-office]').count(),desks.length);
    for (const [desk,en,zh,witnesses] of desks) {
      const button=await select(desk);
      assert.equal(await button.getAttribute('aria-pressed'),'true',desk);
      assert.equal(await panel.locator('[aria-pressed=true][data-office]').count(),1,desk);
      assert.equal(await button.getAttribute('aria-label'),english?en:zh,desk);
      // Read the visible page and its real disclosures separately. A failure in
      // an expansion must not be erased by returning to the unexpanded page.
      await listen(desk,{witnesses,desk});
      if (desk==='freight') {
        const disclosure=content.locator('.freight-counter > summary');
        await disclosure.click();
        await listen('freight-expanded',{witnesses:[
          ['.freight-counter[open] .trade-offer > strong','Glass for resale · Delivery to Beacon Cape','自购玻璃 · 灯岬港收货'],
          ['.freight-counter[open] .cargo-offer:has([data-office-key=accept-mail]) .cargo-copy > small',
            /Deliver within 60 minutes of voyage time/u,/60 分钟航行时间内送达/u]
        ]});
      } else if (desk==='market') {
        const galley=page.locator('#galley');
        await content.locator('#galley-open').click();
        await galley.locator('#galley-start').waitFor({state:'visible'});
        const prep=await galley.locator('#galley-prep').evaluate(node=>{
          const fish=node.querySelector('#galley-catch').getBoundingClientRect();
          const start=node.querySelector('#galley-start').getBoundingClientRect();
          return {layout:getComputedStyle(node).display,fishHeight:fish.height,buttonHeight:start.height,
            width:node.clientWidth,fishWidth:fish.width,buttonWidth:start.width,stacked:fish.bottom<=start.top};
        });
        assert.ok(prep.fishHeight>=44 && prep.buttonHeight>=44,JSON.stringify(prep));
        assert.equal(prep.layout,viewport.width<=420?'grid':'flex');
        if (viewport.width<=420) {
          assert.ok(prep.stacked && prep.fishWidth>=prep.width-1 && prep.buttonWidth>=prep.width-1,JSON.stringify(prep));
        }
        await listen('galley',{selector:'#galley',witnesses:[['#galley-start','Put on grill','放上烤网']]});
        await galley.locator('#galley-start').click();
        const stove=galley.locator('#hearth'), heat=galley.locator('#galley-zone');
        assert.equal(await stove.getAttribute('data-zone'),'hot');
        assert.equal(await heat.textContent(),english?'Move to embers':'移到余烬');
        await heat.click();
        assert.equal(await stove.getAttribute('data-zone'),'embers');
        assert.equal(await heat.textContent(),english?'Move over hot coals':'移回炭心');
        await listen('galley-cooking',{selector:'#galley',witnesses:[
          ['#galley-sign',/^Underside: .+\. Top: .+\./u,/^贴网一面.+，朝上一面.+。/u]
        ]});
        await galley.locator('#galley-close').click();
      } else if (desk==='finance') {
        await content.locator('.treasury-share summary').click();
        await listen('bank-partnership',{witnesses:[['.treasury-share[open] .treasury-share-intro']]});
      }
    }
    // Normal first-voyage transactions. No fixture is needed to get a real
    // receipt, ledger entry and price in a fresh account.
    if (viewport.width===1280) {
      await select('finance');
      await panel.locator('[data-office-key=borrow-40]').click();
      await listen('bank-loan',{receipt:await status(english?/Received 40 silver.*44 silver/:/已收到 40 银币.*44 银币/)});
      await panel.locator('[data-office-key=repay-44]').click();
      await listen('bank-repayment',{receipt:await status(english?/^Loan paid off\.$/:/^船贷已结清。$/)});
      await select('tackle');
      await panel.locator('#market-bait-quantity').selectOption('2');
      await panel.locator('#market-buy-selectedBait').click();
      await listen('tackle-receipt',{receipt:await status(english?/Bought 12\./:/已补充 12 份/)});
      await select('freight');
      // Only take the lamps after the ordinary Free entry has handed over.
      // The separate letter-entry action would instead cast off; don't click it.
      await content.getByRole('button',{name:english?'Take the pilot lamps':'接下引航灯',exact:true}).click();
      const loaded=english?/^Pilot lamps aboard\./u:/^引航灯已装船。/u;
      const receipt=await status(loaded);
      const handover=content.locator('[data-office-key=deliver]');
      await listen('freight-cargo-aboard',{receipt,witnesses:[
        ['.cargo-offer .cargo-copy > strong','Pilot lamps','引航灯'],
        ['[data-office-key=deliver]','Deliver cargo','交货收款'],
        ['[data-office-key=pilot]','Follow waypoint','循标出港']
      ]});
      assert.equal(await handover.isDisabled(),true);
    }
    assert.deepEqual(errors,[],'ordinary harbor visit had page errors');
    return {language,viewport,report,canvas:canvasNotExercised};
  } finally {await context.close();}
}

async function main(folder) {
  if (folder) await fs.mkdir(folder,{recursive:true});
  const site=await startSite();
  let browser;
  try {
    browser=await launchBrowser({args:[...defaultBrowserArgs(),'--mute-audio']});
    const result=[];
    for (const language of ['en','zh']) for (const viewport of [
      {width:1280,height:800},{width:800,height:850},{width:390,height:844}
    ]) {
      const row=await visitHarbour(browser,site,language,viewport,folder);
      result.push(row);
      console.log(JSON.stringify(row));
    }
    const failures=result.flatMap(run=>run.report.filter(row=>row.findings.length || row.clipped.length ||
      Object.values(row.overflow).some(width=>width>1)).map(row=>({language:run.language,width:run.viewport.width,...row})));
    assert.deepEqual(failures,[],'Visible Han, temporary names, or horizontal overflow in the harbor visit.');
    const visited=result.reduce((sum,run)=>sum+run.report.filter(row=>row.desk).length,0);
    assert.equal(visited,54);
    console.log('Ordinary Harbor Office DOM: 54/54 desk-and-language/width visits. Nested views and live trade receipts recorded separately.');
    console.log('Canvas text: not exercised (listening chart and annotated photo/postcard); not counted in the DOM result.');
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve=>site.server.close(resolve));
  }
}

module.exports={installCanvasAudit,captureHarbour,languageFindings,checkContent,expectOrdinaryFree,openOrdinaryFree,visitHarbour,main,
  harborDeskIds:desks.map(([id])=>id)};
