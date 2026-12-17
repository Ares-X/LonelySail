'use strict';

const playwright = require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const {chromium, devices} = playwright;

function defaultBrowserArgs() {
  return process.platform === 'darwin' ? ['--use-angle=metal'] : [];
}

async function launchBrowser(options = {}) {
  const {
    args = defaultBrowserArgs(),
    channel = process.env.CHROME_CHANNEL || 'chrome',
    headless = true,
    ...rest
  } = options;
  const launch = {channel, headless, args, ...rest};
  const browser = await (process.send && process.env.SMOKE_BROWSER_IPC
    ? require('./smoke-browser.cjs').connectBrowser(chromium, launch) : chromium.launch(launch));
  const newContext = browser.newContext.bind(browser);
  // Existing game smokes assert Chinese. Playwright's newPage also uses newContext.
  browser.newContext = (options = {}) => newContext({locale:'zh-CN', ...options});
  return browser;
}

module.exports = {chromium, defaultBrowserArgs, devices, launchBrowser};
