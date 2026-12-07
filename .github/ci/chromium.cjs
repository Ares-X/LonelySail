// GitHub's Linux runners have no hardware GPU. Gameplay still uses a real WebGL2 context.
'use strict';

const {chromium} = require('playwright-core');
module.exports = {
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
