'use strict';

// These tests exercise a specific hull while leaving the captain's normal shipyard controls in use.
async function grantFixtureHull(page,id) {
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

module.exports={grantFixtureHull,waitForFixtureHull,resetFixtureVoyage};
