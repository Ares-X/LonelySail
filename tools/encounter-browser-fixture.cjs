'use strict';

const {renderBuild} = require('./build-game.cjs');

// Keep the real origin, HTML, content hashes, authentication and WebRTC service.
// Only a byte-matched release script in this disposable browser is instrumented.
function instrumentEncounterSite(site) {
  const script = files => [...files].find(([name]) => /^game\.[a-f\d]{16}\.js$/.test(name));
  const [releaseName] = script(renderBuild(true));
  const [, probes] = script(renderBuild(true,{diagnostics:true}));
  const origin = new URL(site).origin;
  return async page => {
    await page.route(url => url.origin===origin && /\/game\.[a-f\d]{16}\.js$/.test(url.pathname), route => {
      if (new URL(route.request().url()).pathname.split('/').pop() !== releaseName) {
        throw Error('The selected deployment differs from this checkout. Run with the matching game revision.');
      }
      return route.fulfill({contentType:'text/javascript; charset=utf-8',body:probes});
    });
  };
}
module.exports = {instrumentEncounterSite};
