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
  const launch = {channel, headless, args, ...rest};
  if (process.send && process.env.SMOKE_BROWSER_IPC) return require('./smoke-browser.cjs').connectBrowser(chromium, launch);
  return chromium.launch(launch);
}

module.exports = {chromium, defaultBrowserArgs, devices, launchBrowser};
