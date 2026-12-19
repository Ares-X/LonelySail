'use strict';

const assert=require('node:assert/strict');
const {launchBrowser}=require('./browser.cjs');
const {localSite}=require('./community-bottles-fixture.cjs');

const words={
  en:{deck:'Deck Tools', handbook:'Handbook', settings:'Settings', bottles:'Message bottles', consent:'Enable anonymous message bottles',
    encounters:'Encounters', invite:'Invite a friend', ip:/IP address/i,
    send:'Drop bottle', nearby:'Find nearby', mine:'My bottles', withdraw:'Withdraw', launched:/Bottle dropped/, withdrawn:/Bottle withdrawn/},
  zh:{deck:'航具', handbook:'航海手册', settings:'设置', bottles:'漂流瓶', consent:'开启匿名漂流瓶',
    encounters:'海上偶遇', invite:'邀请朋友', ip:/IP 地址/,
    send:'投放漂流瓶', nearby:'查找附近', mine:'我的漂流瓶', withdraw:'撤回', launched:/已投放漂流瓶/, withdrawn:/已撤回漂流瓶/}
};
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});
const panel=page=>page.locator('#sea-bottles');

// Both origins come from the disposable Worker fixture. No service worker
// or browser request can reach a real community or analytics endpoint.
async function localPage(browser,fixture,locale,viewport) {
  const allowed=new Set([fixture.url,fixture.api]);
  for(const origin of allowed) assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  const context=await browser.newContext({locale,viewport,serviceWorkers:'block'});
  await context.route('**/*',route=>{
    return allowed.has(new URL(route.request().url()).origin) ? route.continue() : route.abort('blockedbyclient');
  });
  return context.newPage();
}

async function ready(page,fixture) {
  await page.bringToFront();
  await page.goto(new URL('/?nostart',fixture.url).href,{waitUntil:'commit'});
  await page.locator('html[data-boot=ready][data-scene-presented]').waitFor({state:'attached'});
  assert.deepEqual(await page.evaluate(()=>[location.origin,document.documentElement.dataset.communityApi]),
    [fixture.url,fixture.api], 'The game must be served by the private loopback fixture');
}

async function openChart(page) {
  await page.bringToFront();
  if(!await page.locator('#chart').evaluate(element=>element.open)) await page.locator('#chart-open').click();
}

async function encounterDisclosure(page,language) {
  await openChart(page);
  const labels=words[language], details=page.locator('#chart-encounters');
  const header=details.getByText(labels.encounters,{exact:true});
  await header.click();
  assert.equal(await button(details,labels.invite).isVisible(),true);
  assert.match(await details.locator('#encounter-disclosure').textContent(),labels.ip);
  await header.click();
}

async function openBottles(page,language) {
  await openChart(page);
  // The outer Chart toolbar and community entry are not the translated bottle dialog.
  await page.locator('#sea-bottles-open').click();
  const dialog=page.getByRole('dialog',{name:words[language].bottles,exact:true});
  await dialog.waitFor();
  return dialog;
}

async function switchLanguage(page,from,to) {
  await page.bringToFront();
  await panel(page).locator('.panel-close').click();
  await page.locator('#chart[open]').waitFor({state:'attached'});
  await page.locator('#chart .panel-close').click();
  const labels=words[from];
  await button(page,labels.deck).click();
  await button(page,labels.handbook).click();
  const handbook=page.getByRole('dialog',{name:labels.handbook,exact:true});
  await button(handbook,labels.settings).click();
  await handbook.locator('#game-language').selectOption(to);
  await page.waitForFunction(value=>document.documentElement.dataset.gameLanguage===value,to);
  await page.keyboard.press('Escape');
}

async function controlWidths(page,dialog) {
  for (const [width,height] of [[1440,900],[1024,700],[800,550]]) {
    await page.setViewportSize({width,height});
    const layout=await dialog.evaluate(async root=>{
      await document.fonts.ready;
      const buttons=[...root.querySelectorAll('button')].filter(button=>button.offsetWidth>0);
      const name=button=>button.id||button.textContent;
      const clipped=buttons.filter(button=>button.scrollWidth>button.clientWidth+1).map(name);
      const rects=buttons.map(button=>button.getBoundingClientRect());
      const overlaps=rects.flatMap((a,i)=>rects.slice(i+1).flatMap((b,j)=>
        Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1
          ? [[name(buttons[i]),name(buttons[i+j+1])]] : []));
      const original=root.scrollTop, end=root.scrollHeight-root.clientHeight;
      root.scrollTop=end;
      const reachesEnd=Math.abs(root.scrollTop-end)<=1;
      root.scrollTop=original;
      return {clipped,overlaps,reachesEnd};
    });
    assert.deepEqual(layout,{clipped:[],overlaps:[],reachesEnd:true},`${width}×${height}: bottle controls must fit and scroll`);
  }
}

async function status(dialog,pattern) {
  await dialog.locator('#sea-bottles-status').filter({hasText:pattern}).waitFor();
}

async function bottleResponse(page,api,path,method,click) {
  const [response]=await Promise.all([page.waitForResponse(response=>
    response.url().startsWith(api+'/') && new URL(response.url()).pathname===path && response.request().method()===method),click()]);
  return response;
}

async function identityHeaders(response) {
  const headers=await response.request().allHeaders();
  const key=headers['x-ls-key'],challenge=headers['x-ls-challenge'],signature=headers['x-ls-signature'];
  assert.ok(key && challenge && signature,'Expected a signed request from a real browser profile');
  return {key,challenge};
}

function bottleStamp(bottle) {
  assert.deepEqual(Object.keys(bottle).sort(),['createdAt','expiresAt','id','text','x','z'],'Public bottles expose only chart data and publication times');
  assert.equal(bottle.expiresAt-bottle.createdAt,30*86_400_000);
  return {id:bottle.id,text:bottle.text,createdAt:bottle.createdAt,expiresAt:bottle.expiresAt};
}

async function findNearby(page,api,dialog,language) {
  await page.bringToFront();
  const response=await bottleResponse(page,api,'/v1/bottles','GET',()=>button(dialog,words[language].nearby).click());
  assert.equal(response.status(),200);
  const headers=await response.request().allHeaders();
  for (const name of ['x-ls-key','x-ls-challenge','x-ls-signature']) assert.equal(headers[name],undefined,'Nearby discovery must stay unsigned');
  return (await response.json()).bottles;
}

async function returnedNote(dialog,text) {
  const row=dialog.locator('#sea-bottles-list li').filter({hasText:text});
  await row.waitFor();
  assert.equal(await row.locator('p').textContent(),text,'Changing the interface language does not translate or change user notes');
  return row;
}

(async()=>{
  const fixture=await localSite(); // Intentionally ignores every staging or production URL.
  let browser;
  try {
    browser=await launchBrowser();
    const author=await localPage(browser,fixture,'en-US',{width:1024,height:700});
    const visitor=await localPage(browser,fixture,'zh-CN',{width:800,height:550});
    const note='甲板上有一把旧桨。';
    const consent=(dialog,language)=>dialog.getByRole('checkbox',{name:words[language].consent,exact:true});
    const noteWrites=()=>fixture.calls.filter(call=>/^\/v1\/bottles(?:$|\/)/.test(call.path)&&['POST','DELETE'].includes(call.method)&&
      call.status>=200 && call.status<300).length;

    await ready(author,fixture);
    await encounterDisclosure(author,'en');
    let dialog=await openBottles(author,'en');
    assert.equal(await consent(dialog,'en').isChecked(),false);
    assert.equal(await dialog.locator('#sea-bottles-controls').isVisible(),false);
    assert.equal(fixture.calls.length,0,'Opening the dialog does not contact the service');
    await consent(dialog,'en').check();
    assert.equal(fixture.calls.length,0,'Consent alone does not create identity or contact the service');
    assert.equal(await dialog.locator('#sea-bottles-message').getAttribute('maxlength'),'160');
    const disclosure=await dialog.innerText();
    assert.match(disclosure,/in-game coordinates/i);
    assert.match(disclosure,/public/i);
    assert.match(disclosure,/30 days/i);
    await controlWidths(author,dialog);
    await dialog.locator('#sea-bottles-message').fill(note);
    const published=await bottleResponse(author,fixture.api,'/v1/bottles','POST',()=>button(dialog,words.en.send).click());
    assert.equal(published.status(),201);
    await status(dialog,words.en.launched);
    const publishedIdentity=await identityHeaders(published);
    const stamp=bottleStamp((await published.json()).bottle);
    assert.equal(noteWrites(),1);

    const requestsBeforeLocale=fixture.calls.length;
    await switchLanguage(author,'en','zh');
    await encounterDisclosure(author,'zh');
    dialog=await openBottles(author,'zh');
    assert.equal(await consent(dialog,'zh').isChecked(),true);
    await controlWidths(author,dialog);
    assert.equal(fixture.calls.length,requestsBeforeLocale,'Changing language does not request a challenge, publish, discover or sign in');
    const mine=await bottleResponse(author,fixture.api,'/v1/bottles/mine','GET',()=>button(dialog,words.zh.mine).click());
    const mineIdentity=await identityHeaders(mine);
    assert.ok(mineIdentity.key===publishedIdentity.key && mineIdentity.challenge!==publishedIdentity.challenge,
      'A new request is signed with the same browser key and a fresh challenge');
    await status(dialog,/我的漂流瓶/);
    await returnedNote(dialog,note);
    assert.deepEqual(bottleStamp((await mine.json()).bottles.find(bottle=>bottle.id===stamp.id)),stamp);

    const rejected=new Set();
    for (const invalid of ['船舱\t记事','https://invalid.example']) {
      await dialog.locator('#sea-bottles-message').fill(invalid);
      const response=await bottleResponse(author,fixture.api,'/v1/bottles','POST',()=>button(dialog,words.zh.send).click());
      assert.equal(response.status(),400);
      const result=await response.json();
      assert.equal(result.code,'INVALID_TEXT');
      rejected.add(result.message);
      await status(dialog,/1–160 个字符，不含控制字符、网址或电子邮件地址/);
    }
    assert.equal(rejected.size,2,'Two validation causes share a code; the UI does not guess which rule failed');
    assert.equal(noteWrites(),1,'The rejected notes did not publish');
    assert.ok(fixture.calls.every(call=>!call.path.startsWith('/v1/encounters/')),
      'Reading encounter disclosures never starts signaling');

    await ready(visitor,fixture);
    let visitorDialog=await openBottles(visitor,'zh');
    assert.equal(await consent(visitorDialog,'zh').isChecked(),false,'Consent belongs to one browser profile');
    await consent(visitorDialog,'zh').check();
    const list=await findNearby(visitor,fixture.api,visitorDialog,'zh');
    assert.deepEqual(bottleStamp(list.find(bottle=>bottle.id===stamp.id)),stamp);
    await status(visitorDialog,/附近海域/);
    await returnedNote(visitorDialog,note);
    await controlWidths(visitor,visitorDialog);
    const visitorMine=await bottleResponse(visitor,fixture.api,'/v1/bottles/mine','GET',()=>button(visitorDialog,words.zh.mine).click());
    assert.ok((await identityHeaders(visitorMine)).key!==publishedIdentity.key,'The visitor uses its own browser identity');
    await status(visitorDialog,/你还没有投放漂流瓶/);
    assert.equal(await visitorDialog.locator('#sea-bottles-list li').count(),0,'A second local profile does not own this bottle');

    await findNearby(visitor,fixture.api,visitorDialog,'zh');
    const seen=await returnedNote(visitorDialog,note);
    const beforeHide=fixture.calls.length;
    await button(seen,'屏蔽').click();
    await status(visitorDialog,/已在此浏览器屏蔽/);
    assert.equal(await seen.count(),0);
    await switchLanguage(visitor,'zh','en');
    visitorDialog=await openBottles(visitor,'en');
    assert.equal(fixture.calls.length,beforeHide,'Hiding and switching language are local actions');
    const hidden=await findNearby(visitor,fixture.api,visitorDialog,'en');
    assert.deepEqual(bottleStamp(hidden.find(bottle=>bottle.id===stamp.id)),stamp,'The other browser has not withdrawn the bottle');
    await status(visitorDialog,/No bottles in these waters yet/);
    assert.equal(await visitorDialog.locator('#sea-bottles-list li').count(),0);

    const beforeReturn=fixture.calls.length;
    await switchLanguage(author,'zh','en');
    dialog=await openBottles(author,'en');
    assert.equal(await consent(dialog,'en').isChecked(),true);
    assert.equal(fixture.calls.length,beforeReturn,'Returning to English makes no community request');
    await findNearby(author,fixture.api,dialog,'en');
    await returnedNote(dialog,note);
    await controlWidths(author,dialog);
    await button(dialog,words.en.mine).click();
    const own=await returnedNote(dialog,note);
    const authorRemoval=await bottleResponse(author,fixture.api,'/v1/bottles/'+stamp.id,'DELETE',()=>button(own,words.en.withdraw).click());
    assert.equal(authorRemoval.status(),200);
    assert.ok((await identityHeaders(authorRemoval)).key===publishedIdentity.key,'Withdrawal uses the original author identity after switching back');
    await status(dialog,words.en.withdrawn);
    assert.equal(await own.count(),0);
    const withdrawn=await findNearby(visitor,fixture.api,visitorDialog,'en');
    assert.ok(!withdrawn.some(bottle=>bottle.id===stamp.id),'Owner withdrawal removes it from the public response, not just the UI');
    assert.equal(noteWrites(),2,'Only the real launch and withdrawal changed local Worker data');
    console.log('Local Worker: locale changes send nothing; nearby stays unsigned; the same owner can withdraw; private hiding and generic Chinese validation stay intact.');
  } finally {
    try {await browser?.close();}
    finally {await fixture.close();}
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
