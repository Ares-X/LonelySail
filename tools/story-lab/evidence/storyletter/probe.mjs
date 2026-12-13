import assert from 'node:assert/strict';
import {cp,mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import path from 'node:path';

import {_electron} from 'playwright-core';
const root=await realpath(process.env.STORYLETTER_TRIAL);
const profile=path.join(root,'desktop-profile');
const temporary=path.join(root,'runtime-tmp');
const project=path.join(root,'desktop.storylets');
await mkdir(profile,{recursive:true});
await mkdir(temporary,{recursive:true});
await cp(path.join(root,'author.storylets'),project,{recursive:true,force:true});
const executable=path.join(root,'Storyletter.app/Contents/MacOS/Storyletter');
const app=await _electron.launch({
  executablePath:executable,
  args:[`--user-data-dir=${profile}`,project,'--at','cabin'],
  cwd:root,
  env:{...process.env,TMPDIR:temporary},
  timeout:20_000
});

const snap=(page,name)=>page.screenshot({path:path.join(root,'result',name)});
const clickMenu=(parent,prefix)=>app.evaluate(({Menu,BrowserWindow},{parent,prefix})=>{
  const menu=Menu.getApplicationMenu()?.items.find(item=>item.label===parent);
  const command=menu?.submenu?.items.find(item=>item.enabled && item.label.startsWith(prefix));
  if(!command) throw Error(`Could not open ${parent} > ${prefix}`);
  command.click(command,BrowserWindow.getFocusedWindow(),{});
},{parent,prefix});
let window;
try {
  const manifest=await app.evaluate(({app})=>({
    version:app.getVersion(),
    electron:process.versions.electron,
    profile:app.getPath('userData')
  }));
  console.log('Storyletter desktop', manifest);
  assert.equal(await realpath(manifest.profile),profile,'Electron profile is isolated');
  window=await app.firstWindow();
  window.setDefaultTimeout(8000);
  const nodeView=window.getByRole('button',{name:'Node view',exact:true});
  const skip=window.getByRole('button',{name:'Skip',exact:true});
  await nodeView.or(skip).first().waitFor();
  if(await skip.isVisible()) await skip.click();
  await nodeView.click();
  await window.locator('canvas').first().waitFor();
  await snap(window,'desktop-01-canvas.png');

  const findPromise=app.waitForEvent('window',{timeout:8000});
  await clickMenu('Review','Find Property Usage');
  const find=await findPromise;
  find.setDefaultTimeout(8000);
  await find.getByPlaceholder(/^Property…/).fill('@story.reply');
  await find.getByText('@story.reply == "follow"',{exact:true}).waitFor();
  await snap(find,'desktop-02-usage.png');
  await find.getByRole('tab',{name:'Replace',exact:true}).click();
  await find.getByPlaceholder('Find text to replace…').fill('A light?');
  await find.getByPlaceholder('Replace with…').fill('Over here!');
  await find.getByRole('button',{name:'Replace all',exact:true}).click();
  await find.getByText('No matches.',{exact:true}).waitFor();
  const deck=await readFile(path.join(project,'prologue','decks','cabin.storyletdeck'),'utf8');
  assert.match(deck,/title: "Over here!"/);
  await snap(find,'desktop-03-edit.png');
  await find.keyboard.press('Escape').catch(error=>{
    if(!find.isClosed()) throw error;
  });

  const coveragePromise=app.waitForEvent('window',{timeout:8000});
  await clickMenu('Review','Coverage Test');
  const coverage=await coveragePromise;
  coverage.setDefaultTimeout(8000);
  await coverage.getByLabel('Runs',{exact:true}).fill('30');
  await coverage.getByLabel('Max turns',{exact:true}).fill('60');
  await coverage.getByLabel('Seed',{exact:true}).fill('11');
  await coverage.getByRole('button',{name:'Run coverage',exact:true}).first().click();
  await coverage.getByText(/100% of cards dealt/).waitFor();
  await snap(coverage,'desktop-04-coverage.png');
  await writeFile(path.join(root,'result','desktop-version.json'),JSON.stringify(manifest,null,2)+'\n');
  console.log('Native Storyletter desktop UI: node view, Find, persisted Replace, and Coverage passed.');
} catch(error) {
  for(const page of app.windows()) {
    console.error('Page body:',(await page.locator('body').innerText()).slice(0,1600));
  }
  throw error;
} finally {
  await app.close();
}
