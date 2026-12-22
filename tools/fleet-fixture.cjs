'use strict';
const {waitForVoyageFrame}=require('./game-ready.cjs');
const assert=require('node:assert/strict');

async function ensureUnderway(page,touch=false) {
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>sailQA.Ledger.loaded && sailQA.VoyageSurvival.loaded,null,{polling:100,timeout:90000});
  // After restoration #launch can offer sound even when the boat is already sailing.
  if (!await page.evaluate(()=>sailQA.underway)) {
    const launch=page.locator('#launch');
    if (touch) await launch.tap(); else await launch.click();
  }
  await page.waitForFunction(()=>sailQA.underway);
}

// These tests exercise a specific hull while leaving the captain's normal shipyard controls in use.
async function grantFixtureHull(page,id) {
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>sailQA.VoyageSurvival.loaded,null,{polling:100,timeout:90000});
  await page.evaluate(async ship=>{
    await sailQA.Ledger.ready;
    if (sailQA.isVoyagePreview() || sailQA.Ledger.state.fleet.owned[ship]) return;
    await sailQA.Ledger.change(draft=>{draft.fleet.owned[ship]=true;});
  },id);
}

async function waitForFixtureHull(page,id) {
  await page.waitForFunction(ship=>sailQA.Boat.ship.id===ship && !document.querySelector('#fleet').open,id);
}

// Give each hull the same real departure sky. Keep the carousel from changing it
// while a software renderer draws the menu or the player changes ships.
async function openBreezeDeparture(page,gameURL) {
  const start=new URL(gameURL);
  start.searchParams.set('seed','1');
  await page.goto(start.href,{waitUntil:'domcontentloaded',timeout:90000});
  await page.evaluate(()=>window.LoneSailCover.stopDeparturePassages());
  await waitForVoyageFrame(page);
  assert.equal(await page.evaluate(()=>sailQA.harbourPassage?.weather),'微风');
}

// Independent steering samples start at the same berth and clock even if a previous sample was saved.
async function resetFixtureVoyage(page,gameURL) {
  if (gameURL && new URL(page.url()).searchParams.has('practice')) {
    // Leave the isolated practice account before resetting the ordinary captain.
    await page.goto(gameURL,{waitUntil:'domcontentloaded',timeout:90000});
    await waitForVoyageFrame(page);
    await page.waitForFunction(()=>sailQA.VoyageSurvival.loaded,null,{polling:100,timeout:90000});
  }
  await page.evaluate(async()=>{
    if (!window.sailQA?.Ledger || sailQA.isVoyagePreview()) return;
    await sailQA.Ledger.ready;
    sailQA.VoyageSurvival.placeAtPort('home');
    await sailQA.Ledger.change(draft=>{
      draft.navigation=sailQA.AccountSchema.fresh().navigation;
      draft.fleet.active='sloop';
    });
  });
}

// The mail, finance and survey desks deal with skippers who have come home a few times.
async function seasonedCaptain(page) {
  await page.evaluate(()=>sailQA.Ledger.change(draft=>{
    const nav=draft.navigation, trip=nav.tradeTrip ?? {count:0,origin:nav.berth,away:false};
    nav.tradeTrip={...trip,count:Math.max(trip.count,3)};
  }));
}
async function chooseDesk(page,tab) {
  const desk=page.locator('[data-office="'+tab+'"]');
  if (await desk.isHidden()) await seasonedCaptain(page);
  await desk.click();
}

module.exports={ensureUnderway,chooseDesk,seasonedCaptain,grantFixtureHull,waitForFixtureHull,resetFixtureVoyage,openBreezeDeparture};
