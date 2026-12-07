// GitHub's Linux runners have no hardware GPU. Gameplay still uses a real WebGL2 context.
'use strict';

const {chromium, devices} = require('playwright-core');
module.exports = {
  devices,
  chromium: {
    launch(options = {}) {
      return chromium.launch({
        ...options,
        headless: true,
        args: [...(options.args || []), '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      });
    }
  }
};
