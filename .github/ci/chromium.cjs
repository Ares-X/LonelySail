// The Linux runners draw real WebGL2 frames on the CPU.
'use strict';

const {chromium, devices} = require('playwright-core');
const path = require('node:path');

// Preserve the desktop layout, touch coordinates and GPU programs. Functional
// cases do not need a physical pixel per CSS pixel. Image checks choose their own density.
const functionalCases = new Set([
  'castoff','chart-share','community-bottles','fish-take','interface-input',
  'sail-audio','save-archive','weather-survey','web-entry'
]);

module.exports = {
  devices,
  chromium: {
    async launch(options = {}) {
      const browser=await chromium.launch({
        ...options,
        headless: true,
        args: [...(options.args || []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      });
      const scenario=process.env.SMOKE || path.basename(process.argv[1] || '', '-smoke.cjs');
      if (functionalCases.has(scenario)) {
        const newContext=browser.newContext.bind(browser);
        // Browser.newPage also creates its context through this public method.
        browser.newContext=(options={})=>newContext({...options,deviceScaleFactor:.5});
      }
      return browser;
    }
  }
};
