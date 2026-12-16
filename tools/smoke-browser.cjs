'use strict';
// The process holding the GPU lock owns Chromium. Killing a timed-out test
// now drops a client connection instead of orphaning the browser (#948).
const fs = require('node:fs');
const {setTimeout: delay} = require('node:timers/promises');

let serial = 0;
async function connectBrowser(chromium, options) {
  const id = ++serial;
  const endpoint = await new Promise((resolve, reject) => {
    const reply = message => {
      if (message.id !== id) return;
      process.off('message', reply);
      if (message.error) reject(Error(message.error));
      else resolve(message.endpoint);
    };
    process.on('message', reply);
    process.send({id, options});
  });
  return chromium.connect(endpoint);
}

function superviseBrowsers(child) {
  const launches = [];
  child.on('message', ({id, options}) => {
    const reply = data => {
      if (child.connected) child.send({id, ...data}, error => {
        if (error && child.connected) console.error(error);
      });
    };
    const {chromium} = require(process.env.PLAYWRIGHT_PATH);
    const launch = chromium.launchServer({...options, host:'127.0.0.1',
      handleSIGINT:false, handleSIGTERM:false, handleSIGHUP:false});
    launches.push(launch);
    launch.then(server => reply({endpoint:server.wsEndpoint()}), error => reply({error:error.message}));
  });
  // A timeout may arrive while launchServer is still starting.
  return async () => {
    const results = await Promise.allSettled(launches);
    return results.filter(r => r.status==='fulfilled').map(r => retire(r.value));
  };
}

function retire(server) {
  const child = server.process();
  const profile = child.spawnargs.find(arg => arg.startsWith('--user-data-dir='))?.slice('--user-data-dir='.length);
  // Only the handle Playwright gave us may terminate this process. Its 'close'
  // event can precede deletion of the ephemeral profile.
  const exited = () => child.exitCode !== null || child.signalCode !== null;
  const cleaned = () => exited() && (!profile || !fs.existsSync(profile));
  const close = async () => {
    try {
      await server.close();
    } catch (error) {
      console.error('关闭测试浏览器失败，尝试终止本次实例。',error.message);
      if (!exited()) await server.kill();
    }
  };
  const done = close().catch(error => console.error('终止测试浏览器失败。',error.message)).then(async () => {
    while (!cleaned()) await delay(100);
  });
  return {pid:child.pid, profile, done, cleaned};
}

module.exports = {connectBrowser, superviseBrowsers};
