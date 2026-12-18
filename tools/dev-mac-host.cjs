'use strict';
// Developer tool only. Never imported in game/compiler default graph.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const net=require('node:net'),assert=require('node:assert/strict'),cp=require('node:child_process');
const execFile=require('node:util').promisify(cp.execFile);
const inside=(child,parent)=>child===parent||child.startsWith(parent+path.sep);
const real=p=>fs.realpathSync(p);
const CANARY=String.raw`const net=require('node:net');
const p=Number(process.argv[1]),wrong=Number(process.argv[2]);
const tryIt=port=>new Promise(resolve=>{
 const s=net.connect({host:'127.0.0.1',port});
 s.once('connect',()=>{s.destroy();resolve('connected')});
 s.once('error',e=>resolve(e.code));
 s.setTimeout(1500,()=>s.destroy(Error('timeout')));
});
(async()=>console.log(JSON.stringify([await tryIt(p),await tryIt(wrong)])))();`;
function makeMacChromeHost({port,checkOwnedLoopbackListener,chromePath='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}={}){
 if(process.platform!=='darwin')throw Error('Isolated Dev player is not supported on this OS');
 assert(Number.isInteger(port)&&port>=1024&&port<=65535);
 if(typeof checkOwnedLoopbackListener!=='function'||checkOwnedLoopbackListener(port)!==true)
   throw Error('Exact owned immutable loopback listener is required');
 const sandbox='/usr/bin/sandbox-exec', home=real(os.homedir()), browser=real(chromePath), node=real(process.execPath);
 const tempBase=real(os.tmpdir());
 assert(!inside(tempBase,home)&&!inside(browser,home)&&!inside(node,home),'Dev tools and scratch must remain outside protected user home');
 assert(inside(browser,real('/Applications')),'Use the independently installed system Chrome app');
 for(const p of [sandbox,browser,node])fs.accessSync(p,fs.constants.X_OK);
 assert(!/[\r\n]/.test(home),'Refusing unsuitable home path');
 const root=fs.mkdtempSync(path.join(tempBase,'lonelysail-dev-'));
 fs.chmodSync(root,0o700);
 const dir=name=>{const p=path.join(root,name);fs.mkdirSync(p,{mode:0o700});return p;};
 const tmp=dir('tmp'),emptyHome=dir('home');
 const policy=path.join(root,'chrome.sb');
 fs.writeFileSync(policy,[
  '(version 1)','(allow default)','(deny network-outbound)',
  '(allow network-outbound (remote ip "localhost:'+port+'"))',
  '(deny file-read* file-write* (subpath '+JSON.stringify(home)+'))',
  '(deny mach-lookup (global-name "com.apple.pboard") (global-name "com.apple.pasteboard.1"))'
 ].join('\n')+'\n',{mode:0o600,flag:'wx'});
 const marker=path.join(root,'browser-pid');
 const wrapper=path.join(root,'isolated-chrome');
 // Runtime only environment, never default Chrome or arbitrary per-user Chrome flags.
 const script=[
  '#!/bin/bash','set -euo pipefail','set +x','profile=','pipe=no',
  'for arg in "$@"; do',' case "$arg" in',
  '  --user-data-dir=*) profile="$(printf \'%s\' "$arg" | /usr/bin/cut -d= -f2-)";;','  --remote-debugging-pipe) pipe=yes;;',' esac','done',
  'case "$profile" in "$LS_DEV_TMP"/playwright_chromiumdev_profile-*) ;; *) exit 21;; esac',
  '[ "$pipe" = yes ]',
  '(umask 077; set -C; printf \'%s\\n%s\\n\' "$$" "$profile" > "$LS_DEV_MARKER")',
  'exec /usr/bin/sandbox-exec -f "$LS_DEV_POLICY" "$LS_DEV_CHROME" "$@"'
 ].join('\n')+'\n';
 fs.writeFileSync(wrapper,script,{mode:0o700,flag:'wx'});
 let context=null, chrome=null, launched=false, provedNetwork=false, closed=false, savedTmp;
 let owned=null;
 const env={PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:emptyHome,CFFIXED_USER_HOME:emptyHome,TMPDIR:tmp,
   LS_DEV_CHROME:browser,LS_DEV_TMP:tmp,LS_DEV_MARKER:marker,LS_DEV_POLICY:policy};
 async function proveNetwork(){
  if(closed||launched||provedNetwork||checkOwnedLoopbackListener(port)!==true)throw Error('Wrong Dev canary phase or listener');
  let hits=0;
  const denied=net.createServer(s=>{hits++;s.destroy();});
  await new Promise((resolve,reject)=>{denied.once('error',reject);denied.listen(0,'127.0.0.1',resolve);});
  try{
   const wrong=denied.address().port;
   assert.notEqual(port,wrong);
   const {stdout,stderr}=await execFile(sandbox,['-f',policy,node,'-e',CANARY,String(port),String(wrong)],{env,timeout:5000});
   assert.equal(stderr,'');
   const pair=JSON.parse(stdout);assert.equal(pair[0],'connected');assert.match(pair[1],/^(EPERM|EACCES)$/);assert.equal(hits,0);
   provedNetwork=true;
  }finally{await new Promise(resolve=>denied.close(resolve));}
 }
 function readOwned(){
  const [rawPid,profile]=fs.readFileSync(marker,'utf8').trim().split('\n');
  const pid=Number(rawPid);
  assert(Number.isSafeInteger(pid)&&pid>1&&typeof profile==='string');
  assert.equal(real(profile),profile);
  assert.equal(path.dirname(profile),tmp);
  assert(path.basename(profile).startsWith('playwright_chromiumdev_profile-'));
  process.kill(pid,0);
  const command=cp.execFileSync('/bin/ps',['-p',String(pid),'-o','command='],{encoding:'utf8',timeout:1500});
  assert(command.includes(browser)&&command.includes('--user-data-dir='+profile)&&command.includes('--remote-debugging-pipe'));
  return Object.freeze({pid,profile});
 }
 async function launch({loadChromium,installDrivers}={}){
  if(closed||launched||!provedNetwork||typeof installDrivers!=='function'||typeof loadChromium!=='function')
    throw Error('Dev Chrome requires driver and OS proof');
  launched=true;
  savedTmp=process.env.TMPDIR;
  process.env.TMPDIR=tmp; // This module is run only in the dedicated repo-owned CLI process.
  try{
   // Load Playwright only after setting TMPDIR, then retain one fresh browser
   // context across stock mode choices — no persistent/default context reuse.
   const chromium=loadChromium();
   chrome=await chromium.launch({headless:false,executablePath:wrapper,env,timeout:15000,
     args:['--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check']});
   owned=readOwned();
   context=await chrome.newContext({acceptDownloads:false,serviceWorkers:'block',permissions:[],viewport:null});
   assert.deepEqual(await context.storageState({indexedDB:true}),{cookies:[],origins:[]});
   assert.equal(context.pages().length,0,'Refuse unexpected bootstrap tabs or URLs');
   const page=await context.newPage();assert.equal(page.url(),'about:blank');
   await installDrivers({context,page,chrome,...owned}); // install pinned CDP route and permissions before any real navigation
   return Object.freeze({context,page,checkProcess:()=>{
     if(closed||!provedNetwork||!chrome.isConnected()||checkOwnedLoopbackListener(port)!==true)return false;
     try{process.kill(owned.pid,0);return real(owned.profile)===owned.profile;}
     catch{return false;}
   }});
  }catch(e){await close();throw e;}
 }
 async function close(){
  if(closed)return;
  closed=true;
  let failure=null;
  try{await context?.close();}catch(e){failure=e;}
  try{await chrome?.close();}catch(e){failure??=e;}
  try{
   // If a marker survives, distinguish exited from unknown-live. Never kill
   // or remove live scratch if the actual owned Chrome can't be proven.
   if(fs.existsSync(marker)){
    assert(fs.lstatSync(marker).isFile(),'Unknown Chrome marker; retain private scratch');
    const rawPid=Number(fs.readFileSync(marker,'utf8').trim().split('\n')[0]);
    assert(Number.isSafeInteger(rawPid)&&rawPid>1,'Unknown Chrome identity; retain private scratch');
    const running=()=>{try{process.kill(rawPid,0);return true;}catch(e){if(e.code==='ESRCH')return false;throw e;}};
    if(running()){
     const verified=readOwned();assert.equal(verified.pid,rawPid);
     process.kill(rawPid,'SIGTERM');
     for(let i=0;i<20&&running();i++)await new Promise(r=>setTimeout(r,100));
     assert(!running(),'Owned Chrome still alive; retain private scratch');
    }
   }
   // Strict creator-owned scratch only; never a user's HOME or project tree.
   assert(real(root)===root&&path.dirname(root)===tempBase&&!inside(root,home));
   fs.rmSync(root,{recursive:true,force:true});
  }finally{
   if(launched){if(savedTmp===undefined)delete process.env.TMPDIR;else process.env.TMPDIR=savedTmp;}
  }
  if(failure)throw failure;
 }
 return Object.freeze({proveNetwork,launch,close});
}
module.exports={makeMacChromeHost};