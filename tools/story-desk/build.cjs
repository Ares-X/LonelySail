'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {buildSync} = require('esbuild');
const {catalog} = require('./catalog.cjs');

const root = path.resolve(__dirname,'../..');
const writing = path.join(root,'writing');
const args = process.argv.slice(2);
const flag = name => args.find(a=>a.startsWith('--'+name+'='))?.slice(name.length+3);

function create(slug) {
  if (!/^[a-z][a-z0-9_]{0,47}$/.test(slug) || ['cast','constructor'].includes(slug)) throw Error('使用小写英文、数字和下划线命名，cast 和 constructor 保留');
  const base = path.join(writing,slug);
  const files = {'.ink':'INCLUDE ../content/story/vocabulary.ink\n-> start\n\n=== start ===\n-> END\n',
    '.json':JSON.stringify({title:slug, entry:'start', scenes:{start:'开场'}, facts:{}, claims:{},
      tasks:[], clues:[], assets:[], routes:[]},null,2)+'\n', '.zh.json':'{}\n'};
  for (const ext in files) if (fs.existsSync(base+ext)) throw Error('已存在，停止创建 '+base+ext);
  for (const [ext,text] of Object.entries(files)) fs.writeFileSync(base+ext,text,{flag:'wx'});
  console.log('已创建',base+'.ink');
}

function build() {
  const data = catalog(writing, flag('book') || flag('new'));
  const query = flag('find')?.toLowerCase();
  if (query) {
    for (const book of data.books) {
      for (const row of [...book.lines,...book.effects,...book.tasks,...book.assets,...book.clues]) {
        if (JSON.stringify(row).toLowerCase().includes(query)) console.log(JSON.stringify({book:book.slug,...row}));
      }
      for (const [key,scene] of Object.entries(book.scenes)) {
        if ([key,scene.title,...scene.waits].join(' ').toLowerCase().includes(query))
          console.log(JSON.stringify({book:book.slug,key,title:scene.title,where:scene.where,edges:scene.edges}));
      }
    }
    for (const row of [...data.plan,...data.timeline,...Object.values(data.people),...data.relations])
      if (JSON.stringify(row).toLowerCase().includes(query)) console.log(JSON.stringify(row));
    return;
  }
  for(const book of data.books) {
    const missing=book.lines.filter(l=>!l.zh), uncovered=book.lines.filter(l=>!l.hits);
    console.log(book.slug,book.lines.length+' 条台词与选项',book.routes.length+' 条路径',
      '缺译 '+missing.length,'未覆盖 '+uncovered.length);
    const problems = [...book.routeErrors, ...[...new Set([...missing,...uncovered])].map(l=>l.where+' '+l.id)];
    if (args.includes('--strict') && problems.length) throw Error(problems.join('\n'));
    for (const problem of book.routeErrors) console.warn(problem);
  }
  const app = buildSync({entryPoints:[path.join(__dirname,'app.js')], bundle:true, minify:true, write:false,
    target:'es2022', legalComments:'inline'}).outputFiles[0].text;
  const html = fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
    .replace('<!-- app -->',()=>app).replace('<!-- data -->',()=>JSON.stringify(data).replaceAll('<','\\u003c'));
  const out = path.join(root,'output/story-desk');
  fs.mkdirSync(out,{recursive:true});
  const temporary = path.join(out,process.pid+'.html');
  fs.writeFileSync(temporary,html);
  fs.renameSync(temporary,path.join(out,'index.html'));
  console.log(path.join(out,'index.html'));
}
if (flag('new')) create(flag('new'));
if (args.includes('--watch')) {
  let timer;
  function refresh(){
    try {build();} catch(e){console.error(e.message);}
  }
  for (const source of [writing,path.join(root,'docs/story-design.md'),path.join(root,'content/story/vocabulary.ink')]) {
    fs.watch(source,()=>{clearTimeout(timer);timer=setTimeout(refresh,150);});
  }
  refresh();
} else build();
