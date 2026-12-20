'use strict';

const {renderBuild} = require('./build-game.cjs');

// Keep the selected site's HTML, authentication and WebRTC service. Instrument
// only its local-equivalent game runtime in the disposable test browser.
function instrumentEncounterSite(site) {
  const script = files => [...files].find(([name]) => /^game\.[a-f\d]{16}\.js$/.test(name));
  const [releaseName, release] = script(renderBuild(true));
  const [, probes] = script(renderBuild(true,{diagnostics:true}));
  const remote = new URL(releaseName,site).href;
  let verified;
  return async page => {
    verified ??= page.request.get(remote).then(async response => {
      if (!response.ok() || await response.text() !== release) {
        throw Error('The deployment does not serve this checkout’s game bundle. Select the matching revision.');
      }
      console.log('Testing real encounter signaling and WebRTC with browser probes for ' + releaseName);
    });
    await verified;
    await page.route(remote,route => route.fulfill({contentType:'text/javascript; charset=utf-8',body:probes}));
  };
}
function waitForEncounterReady(page) {
  return page.waitForFunction(()=>{
    if (!window.sailQA?.rendererReady || !sailQA.EncounterWatch.network) return false;
    if (document.documentElement.dataset.boot!=='ready') sailQA.render();
    return document.documentElement.dataset.boot==='ready';
  },undefined,{timeout:45000});
}

async function placeEncounter(page,{x,z,heading,sail}) {
  await page.evaluate(({x,z,heading,sail})=>{
    sailQA.Waves.originX=x;
    sailQA.Waves.originZ=z;
    sailQA.Boat.x=sailQA.Boat.z=0;
    sailQA.Boat.model[12]=sailQA.Boat.model[14]=0;
    sailQA.Boat.heading=heading;
    sailQA.Boat.area=sail;
    sailQA.Cam.first=true;
    sailQA.Islands.update(0);
    sailQA.Waves.update(sailQA.S.simT);
  },{x,z,heading,sail});
}

module.exports = {instrumentEncounterSite,placeEncounter,waitForEncounterReady};
