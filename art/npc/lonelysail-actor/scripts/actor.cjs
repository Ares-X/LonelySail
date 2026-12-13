#!/usr/bin/env node
const fs=require('node:fs'),path=require('node:path'),{spawnSync}=require('node:child_process');
const [mode,folder,...args]=process.argv.slice(2);
const fail=m=>{console.error(m);process.exit(1)};
const actions=['init','blink','check','sheet','fit','build','verify','movie','study','compare','masks','measure'];
if(!folder||!actions.includes(mode))fail('node actor.cjs '+actions.join('|')+' DIR [reference.png] [previous.jpg]');
const root=path.resolve(folder),template=path.resolve(__dirname,'../assets/amos');
if(mode==='init'){
 if(fs.existsSync(root))fail('Choose a new directory. Existing work has been preserved.');
 fs.cpSync(template,root,{recursive:true,force:false,errorOnExist:true});
 console.log('Created',root);process.exit(0);
}
if(!fs.existsSync(path.join(root,'director.js')))fail('Expected a trusted actor source directory, or use init first.');
const dirs=[root,process.cwd(),process.env.GAME_ROOT].filter(Boolean).map(p=>path.resolve(p,'node_modules'));
const env={...process.env,NODE_PATH:[...dirs,process.env.NODE_PATH].filter(Boolean).join(path.delimiter)};
function run(file,...params){
 const res=spawnSync(process.execPath,[file+'.cjs',...params],{cwd:root,env,encoding:'utf8',maxBuffer:1024*1024});
 if(res.error)fail(res.error.message);
 if(res.status!==0)fail(path.basename(file)+' failed. '+[res.stdout,res.stderr].join('\n').split('\n').map(l=>l.slice(0,200)).slice(0,9).join('\n'));
 console.log(path.basename(file)+': '+(res.stdout.trim().split('\n').at(-1)||'OK').slice(0,170));
}
const input=i=>{if(!args[i]||!fs.statSync(args[i],{throwIfNoEntry:false})?.isFile())fail('Missing input '+(i+1));return path.resolve(args[i])};
if(mode==='blink'){
 run('test');
 run(path.join(__dirname,'blink'),root,...args);
}
if(mode==='fit'){
 const views=fs.existsSync(path.join(root,'views.json'));
 if(views&&!args[1])fail('Calibrated actor. Use fit DIR original.png four-view.png');
 run('sculpt',input(0),...(views?[input(1)]:[]));
}
if(mode==='compare'){
 const previous=path.resolve(args[0]||'');
 if(!args[0]||!fs.existsSync(path.join(previous,'film/sculpt.js')))fail('compare DIR oldSourceDir');
 run(path.join(__dirname,'compare'),previous,root,'Amos-Compare.html');
 process.exit(0);
}
if(mode==='masks'||mode==='measure'){
 const original=input(0),sheet=input(1);
 const target=path.join(root,'qa',mode);
 const python=process.env.ACTOR_PYTHON||'python3';
 fs.mkdirSync(target,{recursive:true});
 function task(name,...files){
    const res=spawnSync(python,[path.join(__dirname,name+'.py'),...files],{cwd:root,env:{...env,HF_HUB_OFFLINE:'1'},encoding:'utf8'});
    if(res.error||res.status)fail(res.error?.message||res.stderr.slice(-680));
 }
 if(mode==='masks'){
   if(!args[2])fail('Specify local SAM2 weights directory');
   task('segment',path.resolve(args[2]),original,sheet,target);
 }
 task('measure',root,original,sheet,target);
 if(mode==='masks')run(path.join(__dirname,'mask-report'),root,original,sheet,target);
 console.log(path.join(target,'analysis.json'));process.exit(0);
}
if(mode==='study'){
 run('study-build',input(0),input(1));run('study-test');
}else{
 run('test');
 if(['build','verify','movie'].includes(mode))run('build');
 if(['sheet','verify','movie'].includes(mode))run('sheet');
 if(['verify','movie'].includes(mode))run('verify',...mode==='movie'?['--movie']:[]);
}
