'use strict';
const fs=require('node:fs'), path=require('node:path'), {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const frozen=path.dirname(require.resolve('lonelysail-webgl2/package.json'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex').slice(0,16);
function change(file, before, after) {
  const s=fs.readFileSync(file,'utf8');
  if(s.split(before).length!==2) throw Error('Frozen WebGL2 source does not match: '+path.basename(file));
  fs.writeFileSync(file,s.replace(before,()=>after));
}
// The immutable WebGL2 release is a build input, never an external runtime or a second source tree to maintain.
let built;
function buildWebGL2(){
  if (built) return built;
  const out=path.join(root,'output');
  fs.mkdirSync(out,{recursive:true});
  const dir=fs.mkdtempSync(path.join(out,'compat-build-'));
  const at=f=>path.join(dir,f);
  try {
    for (const folder of ['src','tools']) fs.cpSync(path.join(frozen,folder),at(folder),{recursive:true});
    fs.symlinkSync(path.join(root,'assets'),at('assets'),'dir');
    // Frozen modules use their own DB, channel, backup format, local/session keys and history fields. Never ask an
    // older schema to read an account created by the current game, including a different tab's ongoing voyage.
    for(const name of fs.readdirSync(at('src'),{recursive:true}).filter(n=>n.endsWith('.js'))) {
      const file=at('src/'+name), text=fs.readFileSync(file,'utf8');
      const scoped=text.replace(/(['"`])lone-sail(?=[.-])/g,'$1webgl2-sail')
        .replace(/(['"`])lonelysail\.(?=community|bottles)/g,'$1webgl2-sail.')
        .replace(/\bloneSail(?=[A-Z])/g,'webgl2Sail');
      if(text!==scoped) fs.writeFileSync(file,scoped);
    }
    change(at('src/startup/cover.js'),"let graphicsRecoveryMode=bootQuery.get('graphics')==='safe';",'let graphicsRecoveryMode=true;');
    change(at('src/render/context.js'),"!!gl.getExtension('EXT_color_buffer_float')",'false');
    change(at('src/render/targets.js'),'854*480','640*360');
    change(at('src/render/targets.js'),'sectors:128,farSpacing:.068','sectors:96,farSpacing:.068');
    change(at('src/render/targets.js'),'bloomLevels:5,bloomShift:2','bloomLevels:2,bloomShift:2');
    change(at('src/startup/cover.js'),'正在等待显卡恢复','正在准备 WebGL2 兼容画面');
    change(at('src/startup/graphics-recovery.js'),'显卡再次中断了画面，航行已暂停。','WebGL2 画面已中断，兼容航程已暂停。');
    // The frozen recovery settings offered a reload to raise quality. This edition is always low; switching back means
    // navigating to the main game, not reloading this page or touching the main account.
    change(at('src/ui/hud.js'),`const url=new URL(location.href);
        if (url.searchParams.get('graphics')==='safe') url.searchParams.delete('graphics');
        if (url.href===location.href) location.reload();
        else location.replace(url);`, "location.assign(location.protocol==='file:' ? 'lonelysail.html' : './?renderer=webgpu');");

    change(at('src/page.html'),'<title>孤帆 · LonelySail｜帆船航海游戏</title>',
      '<title>孤帆 · WebGL2 兼容版</title><meta name="robots" content="noindex">');
    change(at('src/page.html'),'<p id="departure-intro">从起航港驶向八片海域。<br>去邻港捎信，或在浅湾收帆垂钓。</p>',
      '<p id="departure-intro">WebGL2 兼容版 · 独立航簿<br>不读取或覆盖正式版进度。</p>');
    // Use the old production bundler, not its deployment hooks: no second SW, analytics, discovery pages or API.
    const build=at('tools/build-game.cjs');
    change(build,'const configuredApi = process.env.LONELYSAIL_COMMUNITY_API;','const configuredApi = null;');
    change(build,"html = addGameSeo(files, html, assetURL).replace('</head>', () => webAnalytics() + '</head>');",
      "html = html.replace('<!-- discover-link -->', '<a id=\"discover-link\" href=\"./?renderer=webgpu\">返回 WebGPU 正式版</a>');");
    change(build,'renderEdition(true, game.code, shell, previewSite, !options.diagnostics)','renderEdition(true, game.code, shell, previewSite, false)');
    const files=require(build).renderBuild(true,{previewWebsite:false});
    const html=files.get('index.html'), offline=files.get('download/lonelysail.html');
    if(/serviceWorker\.register|data-community-api=/.test(html)||files.has('sw.js')) throw Error('Legacy edition is not isolated');
    const entry='webgl2.'+hash(html)+'.html';
    files.delete('index.html'); files.delete('download/lonelysail.html');
    files.set(entry,html); files.set('download/lonelysail-webgl2.html',offline);
    // The old SW already controls / and /index.html regardless of query. This small bookmarkable entry is
    // outside that navigation handler; a player never needs to clear their storage or leave the origin.
    files.set('compat/index.html','<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="robots" content="noindex">'+
      '<title>孤帆 · WebGL2 兼容版</title><script>location.replace('+JSON.stringify('../'+entry)+')</script>'+
      '<a href="../'+entry+'">以 WebGL2 兼容版启航（独立航簿）</a></html>');
    return built={files,entry};
  } finally {fs.rmSync(dir,{recursive:true,force:true});}
}
module.exports={buildWebGL2};
