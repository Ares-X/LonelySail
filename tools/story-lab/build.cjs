'use strict';
const fs=require('node:fs'), path=require('node:path');
const {Compiler}=require('inkjs/full');
const root=path.resolve(__dirname,'../..');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const compiled=new Compiler(read('prologue.ink')).Compile();
fs.writeFileSync(path.join(__dirname,'compiled.json'),compiled.ToJson());
const {compileYarn}=require('./yarn-compile.js');
fs.writeFileSync(path.join(__dirname,'compiled-yarn.json'),JSON.stringify(compileYarn(read('prologue.yarn'))));
const {engines}=require('./engines.js');
const {trace}=require('./trace.js');
const zh=require('./zh.json');
const baseline=trace(engines.ink,zh);
for(const create of [engines.storylets,engines.yarn]) {
  require('node:assert/strict').deepEqual(trace(create,zh),baseline);
}
const {cues,edges,paths,options}=baseline;
fs.writeFileSync(path.join(__dirname,'compiled-cues.json'),JSON.stringify(cues));
if (!process.argv.includes('--compile')) {
  const {renderBuild}=require('../build-game.cjs');
  const output=path.join(root,'output/story-lab');
  fs.mkdirSync(output,{recursive:true});
  const html=renderBuild(false,{diagnostics:'story-lab'}).get('lonelysail.html');
  // A standalone practice must never boot a normal voyage, even without a query.
  const guard='<script>const labURL=new URL(location);labURL.searchParams.set("practice","prologue");labURL.searchParams.set("scene","rain-lighthouse");history.replaceState(history.state,"",labURL)</script>';
  fs.writeFileSync(path.join(output,'play.html'),html.replace('<meta charset="utf-8">',tag=>tag+guard+'<style>'+read('lab.css')+'</style>'));
  const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;');
  const matrix=require('./matrix.js').matrix();
  function presentation(id,c) {
    if (c.speaker==='voice') return 'TTS placeholder';
    if (c.speaker==='player') return 'UI';
    if (c.wait) return 'voyage';
    if (id==='title') return 'remote OST';
    return id==='end'?'helm':'placeholder';
  }
  const rows=Object.entries(cues).sort((a,b)=>a[1].act-b[1].act).map(([id,c])=>{
    const routes=options.filter((key,i)=>key===id || paths[i].includes(id));
    const cells=[c.act,id,c.speaker||'',c.en||'',c.zh||'',c.wait||c.ms||'',c.fact||c.claim||'',
      [...edges.get(id)||[]].join(' / '),(c.asset||id)+' · '+presentation(id,c),routes.length+'/'+paths.length];
    const preview=c.act>=4 && c.act<=7 && !options.includes(id);
    const reply=routes.length===1?'&amp;reply='+encodeURIComponent(routes[0]):'';
    const link=preview?'<a href="play.html?new=1&amp;act='+c.act+'&amp;cue='+encodeURIComponent(id)+reply+'">▶</a>':'';
    return '<tr><td>'+link+'</td>'+cells.map(s=>'<td>'+escape(s)+'</td>').join('')+'</tr>';
  });
  const report=fs.existsSync(path.join(__dirname,'results.txt'))?read('results.txt'):'No recorded results';
  fs.writeFileSync(path.join(output,'index.html'),read('index.html').replace('/* state matrix */null',()=>JSON.stringify(matrix)).replace('<!-- cues -->',()=>rows.join('')).replace('<!-- results -->',()=>escape(report)));
  console.log(output);
}
