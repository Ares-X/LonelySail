// The Linux runners draw real WebGL2 frames on the CPU.
'use strict';

const {spawn} = require('node:child_process');
const {createInterface} = require('node:readline');
const {chromium, devices} = require('playwright-core');

module.exports = {
  devices,
  chromium: {
    async launch(options = {}) {
      // Run ANGLE on Mesa's llvmpipe. SwiftShader can spend the entire
      // entry timeout in its CPU compiler after the first storm frame.
      const display=spawn('Xvfb',['-displayfd','1','-nolisten','tcp'],{stdio:['ignore','pipe','inherit']});
      let browser;
      try {
        // Xvfb reports an unused display number once the server is ready.
        const lines=createInterface({input:display.stdout});
        const {value}=await lines[Symbol.asyncIterator]().next();
        if (!value) throw Error('Xvfb stopped before opening a display');
        browser=await chromium.launch({
          ...options,
          headless: false,
          env:{...process.env, DISPLAY:':'+value, LIBGL_ALWAYS_SOFTWARE:'1'},
          args: [...(options.args || []), '--use-gl=angle', '--use-angle=gl', '--ignore-gpu-blocklist']
        });
      } catch(error) {
        display.kill();
        throw error;
      }
      browser.once('disconnected',()=>display.kill());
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
