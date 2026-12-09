// The Linux runners draw real WebGL2 frames on the CPU.
'use strict';

const {chromium, devices} = require('playwright-core');

module.exports = {
  devices,
  chromium: {
    async launch(options = {}) {
      const browser=await chromium.launch({
        ...options,
        headless: true,
        args: [...(options.args || []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      });
      const newContext=browser.newContext.bind(browser);
      // Browser.newPage also creates its context through this public method.
      browser.newContext=async (options={})=>{
        // Startup checks need the layout and the GPU programs, not a physical pixel per CSS pixel.
        const context=await newContext({...options,deviceScaleFactor:.5});
        // The first frames compile on the CPU and can hold the compositor, which
        // clicks and polls wait on, past Playwright's 30 s default.
        context.setDefaultTimeout(90000);
        return context;
      };
      return browser;
    }
  }
};
