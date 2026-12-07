'use strict';

async function ensureUnderway(page,touch=false) {
  await page.waitForFunction(()=>window.GAME && Ledger.loaded && VoyageSurvival.loaded);
  // After restoration #launch can offer sound even when the boat is already sailing.
  if (!await page.evaluate(()=>underway)) {
    const launch=page.locator('#launch');
    if (touch) await launch.tap(); else await launch.click();
  }
  await page.waitForFunction(()=>underway);
}

// These tests exercise a specific hull while leaving the captain's normal shipyard controls in use.
async function grantFixtureHull(page,id) {
  // Manual-frame voyages expose GAME after assets load. Present the first
  // frame before sending the keyboard shortcut or clicking the shipyard.
  await page.waitForFunction(()=>{
    if (!window.GAME) return false;
    if (bootRoot.hasAttribute('data-manual-frames') && !scenePresented) GAME.render();
    return bootRoot.dataset.boot==='ready' && VoyageSurvival.loaded;
  });
  await page.evaluate(async ship=>{
    await Ledger.ready;
    if (isVoyagePreview() || Ledger.state.fleet.owned[ship]) return;
    await Ledger.change(draft=>{draft.fleet.owned[ship]=true;});
  },id);
}

async function waitForFixtureHull(page,id) {
  await page.waitForFunction(ship=>Boat.ship.id===ship && !document.querySelector('#fleet').open,id);
}

// Independent steering samples start at the same berth and clock even if a previous sample was saved.
async function resetFixtureVoyage(page) {
  await page.evaluate(async()=>{
    if (typeof Ledger==='undefined' || isVoyagePreview()) return;
    await Ledger.ready;
    VoyageSurvival.placeAtPort('home');
    await Ledger.change(draft=>{
      draft.navigation=VoyageSurvival.fresh();
      draft.fleet.active='sloop';
    });
  });
}

module.exports={ensureUnderway,grantFixtureHull,waitForFixtureHull,resetFixtureVoyage};
