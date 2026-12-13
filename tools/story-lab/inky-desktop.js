// Run against a local official Inky distribution, with its own profile and source copy.
import { _electron } from 'playwright-core';
import { readFileSync, writeFileSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const source=readFileSync(new URL('./prologue.ink',import.meta.url),'utf8');
const dir=mkdtempSync(join(tmpdir(),'inky-lab-'));
const file=join(dir,'prologue.ink'),profile=join(dir,'profile');
writeFileSync(file,source);
const app=await _electron.launch({
  executablePath:process.env.INKY_EXE,
  args:['--user-data-dir='+profile],cwd:dir,env:{...process.env,TMPDIR:dir},timeout:20000
});
try {
  const info=await app.evaluate(({app})=>({profile:app.getPath('userData'),version:app.getVersion(),electron:process.versions.electron}));
  assert.equal(realpathSync(info.profile),realpathSync(profile));
  console.log('Inky',info.version,'Electron',info.electron);
  await app.firstWindow();
  const opened=app.waitForEvent('window',{timeout:12000});
  await app.evaluate(({app},path)=>app.listeners('open-file')[0]({preventDefault(){}},path),file);
  const page=await opened;
  await page.bringToFront();
  page.setDefaultTimeout(15000);
  const choices=page.locator('#player .active .choice a');
  await choices.last().waitFor();
  assert.deepEqual(await choices.allTextContents(),["I… can't remember.",'I followed a light in.']);
  await page.evaluate(()=>ace.edit('editor').gotoLine(16,0));
  await choices.last().scrollIntoViewIfNeeded();
  await page.screenshot({path:'output/story-lab/inky-desktop.png'});
  await choices.last().click();
  const output=page.locator('#player .active');
  await output.getByText('A light?',{exact:true}).waitFor();
  await output.getByText('LonelySail: The Ninth Light',{exact:true}).waitFor();
  assert.ok(!(await output.innerText()).includes('Nothing at all?'));
  const replace=async(before,after)=>{
    await page.evaluate(text=>{
      const editor=ace.edit('editor');
      editor.focus();
      editor.find(text,{caseSensitive:true});
      if(editor.getSelectedText()!==text) throw Error('Cannot find '+text);
    },before);
    await page.keyboard.insertText(after);
    const win=await app.browserWindow(page);
    await win.evaluate(w=>w.webContents.send('project-save'));
    console.log('save sent',before);
  };
  await replace('Over here!','Here, take the line.');
  await page.waitForFunction(()=>ace.edit('editor').getValue().startsWith('black') && !ace.edit('editor').getValue().includes('Over here!'));
  await page.waitForFunction(()=>[...document.querySelectorAll('#player .active .storyText')].filter(p=>p.innerText.trim()==='Here, take the line.').length===2);
  assert.equal(readFileSync(file,'utf8').trim(),source.replace('Over here!','Here, take the line.').trim());
  await replace('-> END','-> MISSING');
  await page.waitForFunction(()=>ace.edit('editor').session.getAnnotations().some(e=>e.row===44 && e.type==='error'));
  console.log('PASS desktop open, choices, follow, edit, save, live preview, broken divert',await page.evaluate(()=>ace.edit('editor').session.getAnnotations()));
  await page.screenshot({path:'output/story-lab/inky-error.png'});
} catch(error) {
  console.error(error.message);
  for (const page of app.windows()) console.error(await page.title(),(await page.locator('body').innerText()).slice(-320));
  throw error;
} finally {
  await app.evaluate(({BrowserWindow})=>{for(const win of BrowserWindow.getAllWindows()) win.destroy();});
  await app.close();
  rmSync(dir,{recursive:true,force:true});
}
