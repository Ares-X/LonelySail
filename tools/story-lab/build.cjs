'use strict';
const fs=require('node:fs'), path=require('node:path');
const {Compiler}=require('inkjs/full');
const root=path.resolve(__dirname,'../..');
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8');
const compiled=new Compiler(read('prologue.ink')).Compile();
fs.writeFileSync(path.join(__dirname,'compiled.json'),compiled.ToJson());
const {compileYarn}=require('./yarn-compile.js');
fs.writeFileSync(path.join(__dirname,'compiled-yarn.json'),JSON.stringify(compileYarn(read('prologue.yarn'))));
if (!process.argv.includes('--compile')) {
  const {renderBuild}=require('../build-game.cjs');
  const output=path.join(root,'output/story-lab');
  fs.mkdirSync(output,{recursive:true});
  const html=renderBuild(false,{diagnostics:'story-lab'}).get('lonelysail.html');
  // A standalone practice must never boot a normal voyage, even without a query.
  const guard='<script>const labURL=new URL(location);labURL.searchParams.set("practice","prologue");labURL.searchParams.set("scene","rain-lighthouse");history.replaceState(history.state,"",labURL)</script>';
  fs.writeFileSync(path.join(output,'play.html'),html.replace('<meta charset="utf-8">',tag=>tag+guard+'<style>'+read('lab.css')+'</style>'));
  const escape=text=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;');
  const cues=require('./cues.json');
  const {engines}=require('./engines.js');
  const edges=new Map();
  for (const [name,create] of Object.entries(engines)) for (const branch of [0,1]) {
    const vm=create();
    let previous;
    for (let n=0;n<Object.keys(cues).length;n++) {
      const {id,choices}=vm.next(previous?.choices?branch:undefined);
      const c=cues[id];
      if (!c || (c.speaker || c.en || c.zh) && !(c.en && c.zh)) throw Error(name+' invalid cue '+id);
      if (previous) {
        const via=previous.choices?.[branch];
        edges.get(previous.id).add(via?via+' → '+id:id);
      }
      if (!edges.has(id)) edges.set(id,new Set());
      if (id==='end') break;
      previous={id,choices};
    }
  }
  const rows=Object.entries(cues).map(([id,c])=>
    '<tr>'+[c.act,id,c.speaker||'',c.en||'',c.zh||'',c.wait||c.ms||'',c.fact||c.claim||'',[...edges.get(id)||[]].join(' / ')].map(s=>'<td>'+escape(s)+'</td>').join('')+'</tr>');
  const report=fs.existsSync(path.join(__dirname,'results.txt'))?read('results.txt'):'No recorded results';
  fs.writeFileSync(path.join(output,'index.html'),read('index.html').replace('<!-- cues -->',()=>rows.join('')).replace('<!-- results -->',()=>escape(report)));
  console.log(output);
}
