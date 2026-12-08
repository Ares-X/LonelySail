// The Linux runners draw real WebGL2 frames on the CPU.
'use strict';

const {chromium, devices} = require('playwright-core');
const path = require('node:path');

// Preserve the desktop layout, touch coordinates and GPU programs. Functional
// cases do not need a physical pixel per CSS pixel. Image checks choose their own density.
const functionalCases = new Set([
  'castoff','chart-share','community-bottles','fish-take','interface-input',
  'sail-audio','save-archive','weather-survey','web-entry','ninth-light',
  'voyage-storage','ledger-upgrade','save-album','post-office','port-finance','mail-relay'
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
      const density=functionalCases.has(scenario) ? {deviceScaleFactor:.5} : {};
      const newContext=browser.newContext.bind(browser);
      // Browser.newPage also creates its context through this public method.
      browser.newContext=async (options={})=>{
        const context=await newContext({...options,...density});
        // The first frames compile on the CPU and can hold the compositor, which
        // clicks and polls wait on, past Playwright's 30 s default.
        context.setDefaultTimeout(90000);
        return context;
      };
      return browser;
    }
  }
};
