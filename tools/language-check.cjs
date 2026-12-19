'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const {Linter} = require('eslint');

const root = path.join(__dirname,'..'), manifest = 'tools/chinese-source.json';
const han = /\p{Script=Han}/u;
const dictionary = /^(src\/i18n\/[a-z][a-z-]*)\.(en|zh|ja)\.js$/;
const lint = new Linter();
const blank = text => text.replace(/[^\n]/g,' ');
const unicode = (num,base,source) => parseInt(num,base)<=0x10ffff ? String.fromCodePoint(parseInt(num,base)) : source;
const unescapeHtml = value => value.replace(/&#(x[\da-f]+|\d+);/gi,
  (entity,num) => num[0].toLowerCase()==='x' ? unicode(num.slice(1),16,entity) : unicode(num,10,entity));
const unescapeCss = value => value.replace(/\\([\da-f]{1,6})[\t\n\f\r ]?/gi,(entity,num)=>unicode(num,16,entity));

function strings(file,source) {
  const entries=[];
  function add(value,line) {
    if (typeof value==='string' && han.test(value)) entries.push({value,line});
  }
  if (file.endsWith('.js')) {
    if (!han.test(source) && !source.includes('\\u')) return entries;
    const literals={create:()=>({
      Literal:node=>add(node.value,node.loc.start.line),
      TemplateElement:node=>add(node.value.cooked??node.value.raw,node.loc.start.line)
    })};
    const reports=lint.verify(source,[{files:['**/*.js'],
      linterOptions:{noInlineConfig:true,reportUnusedDisableDirectives:'off',reportUnusedInlineConfigs:'off'},
      languageOptions:{sourceType:'module',ecmaVersion:'latest'},
      plugins:{locale:{rules:{literals}}},rules:{'locale/literals':'error'}
    }],{filename:file}).filter(report=>report.fatal);
    if (reports.length) throw Error(reports.map(report=>file+':'+report.line+' '+report.message).join('\n'));
    return entries;
  }
  const line = offset => source.slice(0,offset).split('\n').length;
  if (file.endsWith('.html')) {
    const markup=source.replace(/<!--[\s\S]*?-->/g,blank);
    for (const match of markup.matchAll(/<(?:[^>"']|"[^"]*"|'[^']*')*>|[^<]+/g)) {
      if (!match[0].startsWith('<')) {
        // Trim outside whitespace, preserving the first real character's line even with indented markup.
        const text=match[0].trim(), offset=match[0].indexOf(text);
        add(unescapeHtml(text),line(match.index+offset));
      } else for(const attr of match[0].matchAll(/=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
        add(unescapeHtml(attr[1]??attr[2]??attr[3]),line(match.index+attr.index));
      }
    }
  } else if (file.endsWith('.css')) {
    const style=source.replace(/\/\*[\s\S]*?\*\//g,blank);
    for (const match of style.matchAll(/"((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'/g))
      add(unescapeCss(match[1]??match[2]),line(match.index));
  }
  return entries;
}

function scan(folder='src') {
  const result=new Map(), dictionaries=new Set();
  for (const entry of fs.readdirSync(path.join(root,folder),{recursive:true,withFileTypes:true})) {
    if (!entry.isFile()) continue;
    const file=path.relative(root,path.join(entry.parentPath,entry.name)).split(path.sep).join('/');
    if (dictionary.test(file)) {dictionaries.add(file);continue;}
    const entries=strings(file,fs.readFileSync(path.join(root,file),'utf8'));
    if (entries.length) result.set(file,entries);
  }
  return {result,dictionaries};
}

const lexicalOrder = ([a],[b]) => a<b ? -1 : a>b ? 1 : 0;

function counts(entries) {
  const values=new Map();
  for (const {value} of entries) values.set(value,(values.get(value)??0)+1);
  return values;
}

function additions(current,allowed) {
  const reports=[];
  for (const [file,entries] of current) {
    const seen=new Map();
    for (const {value,line} of entries) {
      const count=(seen.get(value)??0)+1;
      seen.set(value,count);
      if (count>(Object.hasOwn(allowed,file) && Object.hasOwn(allowed[file],value) ? allowed[file][value] : 0))
        reports.push(file+':'+line+' Unregistered Han text: '+JSON.stringify(value));
    }
  }
  return reports;
}

function staleEntries(result,allowed) {
  const observed=Object.fromEntries([...result].map(([file,entries])=>[file,Object.fromEntries(counts(entries))]));
  const reports=[];
  for (const [file,values] of Object.entries(allowed)) for (const [value,count] of Object.entries(values))
    if ((Object.hasOwn(observed,file) && Object.hasOwn(observed[file],value) ? observed[file][value] : 0)<count)
      reports.push(manifest+' '+file+': remove unused allowance for '+JSON.stringify(value));
  return reports;
}

function growManifest(previous,current) {
  const reports=[];
  for (const [file,entries] of Object.entries(current)) for (const [text,count] of Object.entries(entries))
    if (!Number.isSafeInteger(count) || count<1 || count>(Object.hasOwn(previous,file) && Object.hasOwn(previous[file],text) ? previous[file][text] : 0))
      reports.push(manifest+' '+file+': the legacy list may only shrink: '+JSON.stringify(text));
  return reports;
}

async function checkDictionaries(files) {
  const reports=[];
  for (const file of files) {
    const [,base,locale]=file.match(dictionary);
    if (locale==='ja') {
      const [fallback,english]=await Promise.all([file,base+'.en.js'].filter(name=>files.has(name))
        .map(name=>import(pathToFileURL(path.join(root,name))).then(module=>module.default)));
      if (!english || !Object.keys(fallback).length || Object.entries(fallback).some(([key,text])=>
        !Object.hasOwn(english,key) || typeof text!=='string' || !text))
        reports.push(file+': unmatched fallback dictionary entry');
      continue;
    }
    const other=base+(locale==='en'?'.zh.js':'.en.js');
    if (!files.has(other)) {reports.push(file+': missing '+other);continue;}
    if (locale==='zh') continue;
    const [en,zh]=await Promise.all([file,other].map(name=>import(pathToFileURL(path.join(root,name))).then(module=>module.default)));
    for (const key of new Set([...Object.keys(en),...Object.keys(zh)])) {
      if (!Object.hasOwn(en,key) || !Object.hasOwn(zh,key) || !en[key] || !zh[key] ||
          typeof en[key]!=='string' || typeof zh[key]!=='string' || han.test(en[key]))
        reports.push(file+': invalid or unmatched bilingual entry '+key);
    }
  }
  return reports;
}

function git(...args) {return execFileSync('git',args,{cwd:root,encoding:'utf8'});}
function historicalManifests() {
  const base=process.env.CHECK_BASE;
  const refs=base ? [base] : ['HEAD',...(process.env.CI && git('rev-list','--parents','-1','HEAD').trim().includes(' ') ? ['HEAD^1'] : [])];
  return refs.filter(ref=>git('ls-tree',ref,'--',manifest).trim()).map(ref=>JSON.parse(git('show',ref+':'+manifest)));
}

async function main() {
  const {result,dictionaries}=scan();
  if (process.argv.includes('--print-baseline')) {
    console.log(JSON.stringify(Object.fromEntries([...result].sort(lexicalOrder)
      .map(([file,entries])=>[file,Object.fromEntries([...counts(entries)].sort(lexicalOrder))])),null,2));
    return;
  }
  const allowed=JSON.parse(fs.readFileSync(path.join(root,manifest),'utf8'));
  const reports=[...additions(result,allowed),...staleEntries(result,allowed),...historicalManifests().flatMap(base=>growManifest(base,allowed)),
    ...await checkDictionaries(dictionaries)];
  if (reports.length) throw Error(reports.join('\n'));
  console.log('Language dictionaries and legacy-source ratchet passed.');
}

module.exports={strings,additions,staleEntries,growManifest};
if(require.main===module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
