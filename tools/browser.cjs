'use strict';

const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {chromium, devices} = playwright;

function defaultBrowserArgs() {
  return process.platform === 'darwin' ? ['--use-angle=metal'] : [];
}

function launchBrowser(options = {}) {
  const {
    args = defaultBrowserArgs(),
    channel = process.env.CHROME_CHANNEL || 'chrome',
    headless = true,
    ...rest
  } = options;
  return chromium.launch({channel, headless, args, ...rest});
}

module.exports = {chromium, defaultBrowserArgs, devices, launchBrowser};
