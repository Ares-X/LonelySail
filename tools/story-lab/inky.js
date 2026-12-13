// Point INKY_RENDERER to the unmodified app/renderer in inkle/inky 0.15.2.
// Exercise the upstream views in Chrome with inkjs in place of Electron IPC + inklecate.
import {buildSync} from 'esbuild';
import {chromium} from 'playwright-core';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const renderer=resolve(process.env.INKY_RENDERER);
const html=readFileSync(resolve(renderer,'index.html'),'utf8')
  .replace("require('./controller.js');","").replace('<head>','<head><base href="'+pathToFileURL(renderer+'/')+'"><script>window.platform="darwin"</script>');
const views=buildSync({
  stdin:{contents:`
    window.editor=require('./editorView.js').EditorView;
    window.player=require('./playerView.js').PlayerView;
    window.aceEditor=ace.edit('editor');
    aceEditor.session.setMode(new (require('./ace-ink-mode/ace-ink.js').InkMode)());
    player.setAnimationEnabled(false);
  `,resolveDir:renderer},
  bundle:true,external:['electron'],write:false,
  banner:{js:'var require=()=>({ipcRenderer:{sendSync:(_,text)=>text}});window.setImmediate=setTimeout;'}
}).outputFiles[0].text;
const ink=buildSync({entryPoints:['inkjs/full'],bundle:true,globalName:'Ink',write:false}).outputFiles[0].text;
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
try {
  const page=await browser.newPage({viewport:{width:1320,height:800}});
  page.setDefaultTimeout(5000);
  page.on('pageerror',e=>console.error(e.message));
  await page.route('**/index.html',route=>route.fulfill({contentType:'text/html',body:html}));
  await page.goto(pathToFileURL(resolve(renderer,'index.html')).href);
  await page.addScriptTag({content:views});
  await page.addScriptTag({content:ink});
  const source=readFileSync(new URL('./prologue.ink',import.meta.url),'utf8');
  await page.evaluate(source=>{
    editor.setValue(source);
    editor.gotoLine(15,0);
    window.preview=()=>{
      const compiler=new Ink.Compiler(editor.getValue());
      try {
        const story=compiler.Compile();
        function show() {
          while (story.canContinue) {
            player.addTextSection(story.Continue().trim());
            player.addTags(story.currentTags);
          }
          story.currentChoices.forEach((choice,index)=>player.addChoice({choice},()=>{
            story.ChooseChoiceIndex(index);
            show();
          }));
        }
        const session=Date.now();
        player.prepareForNewPlaythrough(session);
        player.showSessionView(session);
        show();
        player.contentReady();
      } catch (e) {
        if (!compiler.errors.length) throw e;
        for(const message of compiler.errors) {
          editor.addError({type:'ERROR',message,lineNumber:Number(message.match(/line (\d+)/)[1])});
        }
      }
    };
    preview();
  },source);
  const choices=page.locator('#player .active .choice a');
  assert.deepEqual(await choices.allTextContents(),["I… can't remember.",'I followed a light in.']);
  await choices.last().scrollIntoViewIfNeeded();
  await page.screenshot({path:'output/story-lab/inky.png'});
  await choices.last().click();
  const result=await page.locator('#player .active').innerText();
  assert.ok(result.includes('A light?') && !result.includes('Nothing at all?') && result.includes('LonelySail: The Ninth Light'));
  await page.evaluate(()=>{aceEditor.find('Over here!',{caseSensitive:true});});
  await page.keyboard.insertText('Here, take the line.');
  assert.equal(await page.evaluate(()=>editor.getValue()),source.replace('Over here!','Here, take the line.'));
  await page.evaluate(()=>preview());
  assert.equal(await page.locator('#player .active .storyText').filter({hasText:'Here, take the line.'}).count(),2);
  await choices.first().click();
  assert.match(await page.locator('#player .active').innerText(),/Nothing at all\?/);
  const errors=await page.evaluate(()=>{
    editor.setValue(editor.getValue().replace('-> END','-> MISSING'));
    preview();
    return aceEditor.session.getAnnotations();
  });
  assert.equal(errors[0].row,source.trimEnd().split('\n').length-1);
  console.log('PASS Inky views: both choices, edit, preview, broken divert',errors[0]);
} finally {await browser.close();}
