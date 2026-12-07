'use strict';

// The first scene unlocks normal input. Manual-frame checks use the same assets
// and get control as soon as their renderer is ready to draw on demand.
async function waitForGameControls(page) {
  await page.waitForFunction(() => {
    const root=document.documentElement;
    return root.dataset.boot==='ready' || root.hasAttribute('data-manual-frames');
  },null,{polling:100,timeout:90000});
}

// Manual-frame voyages have no animation loop. Present their first frame
// before exercising gameplay controls that would otherwise have to draw it.
async function waitForVoyageFrame(page) {
  await waitForGameControls(page);
  await page.evaluate(()=>{
    const root=document.documentElement;
    if (root.hasAttribute('data-manual-frames') && !root.hasAttribute('data-scene-presented')) sailQA.render();
  });
  await page.locator('html[data-boot="ready"][data-scene-presented]').waitFor({state:'attached',timeout:90000});
}

module.exports = {waitForGameControls,waitForVoyageFrame};
