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
    wholeChart = true,
    ...rest
  } = options;
  const launch = {channel, headless, args, ...rest};
  const browser = await (process.send && process.env.SMOKE_BROWSER_IPC
    ? require('./smoke-browser.cjs').connectBrowser(chromium, launch) : chromium.launch(launch));
  const newContext = browser.newContext.bind(browser);
  // Existing game smokes assert Chinese. Playwright's newPage also uses newContext.
  // Smokes start with the whole chart; those that check what a player's storage holds pass wholeChart: false.
  browser.newContext = async (options = {}) => {
    const context = await newContext({locale:'zh-CN', ...options});
    if (wholeChart) await context.addInitScript(() => {
      try {localStorage.getItem('lone-sail.chart-survey') ?? localStorage.setItem('lone-sail.chart-survey','0');} catch {}
    });
    return context;
  };
  return browser;
}

// Standalone smokes all report failure after the browser has closed.
async function runBrowserSmoke(check, options) {
  try {
    const browser = await launchBrowser(options);
    try {await check(browser);} finally {await browser.close();}
  } catch (error) {
    console.error(error);
    process.exitCode = 1;
  }
}

module.exports = {chromium, defaultBrowserArgs, devices, launchBrowser, runBrowserSmoke};
