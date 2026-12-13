'use strict';
const {build}=require('esbuild');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const ATTACH='<!-- BUNDLE:INLINE -->';
async function bundle(files,threeModule) {
  const js=await build({
    stdin:{contents:files.app,sourcefile:'harbor-app.mjs',resolveDir:process.cwd()},
    bundle:true,write:false,platform:'browser',format:'iife',globalName:'LonelySail3D',
    minify:true,legalComments:'inline',target:'es2020',
    plugins:[{name:'harbor-local-sources',setup(p){
      p.onResolve({filter:/^\.\/harbor-world\.mjs$/},()=>({path:'harbor-world.mjs',namespace:'local-harbor'}));
      p.onLoad({filter:/.*/,namespace:'local-harbor'},()=>({contents:files.world,loader:'js',resolveDir:process.cwd()}));
      p.onResolve({filter:/^three$/},()=>({path:threeModule}));
    }}]
  });
  const code=js.outputFiles[0].text;
  if(files.html.split(ATTACH).length!==2)throw Error('one offline marker is required');
  const license=files.license.replace(/-->/g,'-- >');
  const html=files.html.replace(ATTACH,()=>'<script type="text/javascript">'+code.replace(/<\/script/ig,'<\\/script')+'</script>\n<!-- Bundled Three.js 0.187.0 license:\n'+license+'\n-->');
  if(/<script\b[^>]*\bsrc=|<link\b[^>]*\bhref=|fetch\(['"]https?:\/\//.test(html))throw Error('offline artifact contains a remote asset');
  return {html,code,sha256:createHash('sha256').update(html).digest('hex')};
}
module.exports={bundle};
if(require.main===module){(async()=>{
  const base=path.resolve(process.argv[2]||'.');
  const at=(str)=>fs.readFileSync(path.join(base,str),'utf8');
  const three=path.resolve(process.env.THREE_DIR||path.join(base,'node_modules/three'));
  if(JSON.parse(fs.readFileSync(path.join(three,'package.json'),'utf8')).version!=='0.187.0')throw Error('pin Three 0.187.0');
  const result=await bundle({app:at('harbor-app.mjs'),world:at('harbor-world.mjs'),html:at('template.html'),license:fs.readFileSync(path.join(three,'LICENSE'),'utf8')},path.join(three,'build/three.module.js'));
  process.stderr.write(result.sha256+'  '+Buffer.byteLength(result.html)+' bytes\n');
  process.stdout.write(result.html);
})().catch(e=>{console.error(e);process.exitCode=1;});}
