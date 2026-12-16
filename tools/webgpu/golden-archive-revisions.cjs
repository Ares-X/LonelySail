'use strict';
// Single-worktree Golden builds: archive verified revisions into one disposable
// source slot. The attached checkout is only read; no checkout or index is reset.
const assert=require('node:assert/strict'), crypto=require('node:crypto'), fs=require('node:fs');
const os=require('node:os'), path=require('node:path'), {execFileSync,spawn}=require('node:child_process');
const {setTimeout:delay}=require('node:timers/promises');

const git=(cwd,args)=>execFileSync('git',['--no-optional-locks',...args],{cwd,encoding:'utf8'});
const oid=/^[0-9a-f]{40}$/;
const sha256=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const scratchRoots=new WeakMap();
function createArchiveScratch(){
  if(typeof process.getuid!=='function')throw Error('--single-worktree needs macOS or Linux');
  const directory=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-golden-')));
  const {dev,ino}=fs.lstatSync(directory);
  const scratch=Object.freeze({path:directory});
  scratchRoots.set(scratch,{dev,ino});
  archiveScratchPath(scratch,true);
  return scratch;
}
function archiveScratchPath(scratch,empty=false){
  const identity=scratchRoots.get(scratch);
  assert(identity,'Archive scratch must come from the Golden private mkdtemp');
  const stat=fs.lstatSync(scratch.path);
  assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0&&
    stat.dev===identity.dev&&stat.ino===identity.ino,'Golden private scratch identity changed');
  if(empty)assert(fs.readdirSync(scratch.path).length===0,'Golden private scratch is not empty');
  return scratch.path;
}
function cleanArchiveScratch(scratch,ownership){
  if(ownership.cleanupSafe!==true)return false;
  fs.rmSync(archiveScratchPath(scratch),{recursive:true});
  scratchRoots.delete(scratch);
  return true;
}

function checkedCheckout(root,candidate){
  const absolute=args=>fs.realpathSync(git(root,args).trim());
  assert.equal(absolute(['rev-parse','--show-toplevel']),fs.realpathSync(root),'Not the game checkout root');
  const flags=['rev-parse','--path-format=absolute'];
  const common=absolute([...flags,'--git-common-dir']);
  assert.notEqual(absolute([...flags,'--git-dir']),common,'Use a dedicated linked checkout, not the principal checkout');
  assert.equal(git(root,['rev-parse','--verify','HEAD^{commit}']).trim(),candidate,'Candidate must be the current HEAD');
  assert.equal(git(root,['status','--porcelain=v1','-z','--untracked-files=all']),'','Dedicated checkout must be clean');
  return path.join(common,'lonelysail-assets');
}
function expectedFiles(raw){
  const files=new Map();
  for(const line of raw.split('\0').filter(Boolean)){
    const m=/^(100644|100755) blob ([0-9a-f]{40})\t(.+)$/s.exec(line);
    if(!m)throw Error('Archive mode needs regular source files (no symlinks or submodules)');
    const name=m[3], parts=name.split('/');
    if(path.isAbsolute(name)||name.includes('\\')||parts.some(p=>!p||p==='.'||p==='..'||p.toLowerCase()==='.git')||
        ['.cache','assets','node_modules','output'].includes(parts[0].toLowerCase())||parts.some(p=>p.toLowerCase()==='.npmrc')||files.has(name))
      throw Error('Unsafe or generated revision path: '+name);
    files.set(name,{mode:m[1],hash:m[2]});
  }
  if(!files.size)throw Error('Empty source tree');
  return files;
}
function verifyExport(directory,files){
  function walk(dir,prefix){
    for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
      const at=path.join(dir,entry.name), name=prefix+entry.name;
      if(entry.isDirectory()){ walk(at,name+'/'); continue; }
      const expected=files.get(name);
      if(!entry.isFile()||!expected)throw Error('Unexpected archive entry: '+name);
      const bytes=fs.readFileSync(at), hash=crypto.createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
      if(hash!==expected.hash)throw Error('Archive blob differs from selected tree: '+name);
      if(!!(fs.statSync(at).mode&0o100)!==(expected.mode==='100755'))
        throw Error('Archive file mode differs: '+name);
      files.delete(name);
    }
  }
  walk(directory,'');
  if(files.size)throw Error('Archive did not export tracked files: '+Array.from(files.keys()).slice(0,3).join(', '));
}
// On cancellation no signal is sent to the build group. Its leader may exit
// before its children; after that exit a PGID is not a destructive handle.
async function waitForGroupExit(pid,waitMs=2500){
  if(!pid)return true; // spawn error before a group was created
  const deadline=performance.now()+waitMs;
  for(;;){
    try{process.kill(-pid,0);}
    catch(error){return error.code==='ESRCH';}
    if(performance.now()>=deadline)return false;
    await delay(30);
  }
}
function buildCommand(file,args,options,signal,ownership,waitMs){
  signal.throwIfAborted();
  ownership.cleanupSafe=false;
  return new Promise((resolve,reject)=>{
    let child, error;
    try{child=spawn(file,args,{...options,detached:true,stdio:'inherit'});}
    catch(e){ownership.cleanupSafe=true;reject(e);return;}
    child.on('error',e=>{error=e;});
    child.on('close',async(code,killed)=>{
      // close only covers the leader. The group probe never signals a process.
      ownership.cleanupSafe=await waitForGroupExit(child.pid,waitMs);
      if(!ownership.cleanupSafe){
        reject(Error(file+' process group exit unconfirmed; retained task temporary directory'));
      }else if(signal.aborted){
        reject(signal.reason);
      }else if(error||code!==0){
        reject(error??Error(file+' failed ('+(killed??code)+')'));
      }else resolve();
    });
  });
}
// npm's v3 lock pins tarballs. The supported cacache content-v2 SHA-512
// layout is only an input source; npm never opens it as its writable cache.
function platformMatches(list,value){
  if(list===undefined)return true;
  if(typeof list==='string')list=[list];
  assert(Array.isArray(list)&&list.every(x=>typeof x==='string'),'Unsupported npm lock platform selector');
  return (list.length===1&&list[0]==='any')||
    (!list.includes('!'+value)&&(list.every(x=>x.startsWith('!'))||list.includes(value)));
}
function npmLockDigests(lock,platform=process.platform,arch=process.arch){
  assert(lock?.lockfileVersion===3&&lock.packages&&typeof lock.packages==='object','Expected npm lockfile version 3');
  const digests=new Map();
  for(const [name,info] of Object.entries(lock.packages)){
    if(!name)continue;
    if(info.optional&&(!platformMatches(info.os,platform)||!platformMatches(info.cpu,arch)))continue;
    assert(!info.link&&!info.libc,'Unsupported npm lock object: '+name);
    const match=/^sha512-([a-zA-Z0-9+/]{86}==)$/.exec(info.integrity??'');
    assert(match&&/^https:\/\/registry\.npmjs\.org\/[^?#]+\.tgz$/.test(info.resolved??''),
      'Expected an integrity-pinned registry tarball: '+name);
    const bytes=Buffer.from(match[1],'base64');
    assert(bytes.length===64&&bytes.toString('base64')===match[1],'Noncanonical npm cache digest: '+name);
    digests.set(bytes.toString('hex'),name);
  }
  assert(digests.size,'No npm packages pinned in revision');
  return digests;
}
function readPinnedFile(root,folders,name){
  assert(fs.lstatSync(root).isDirectory(),'Expected a real pinned source directory');
  let current=root;
  for(const part of folders){
    current=path.join(current,part);
    assert(fs.lstatSync(current).isDirectory(),'Expected a nonsymlink pinned source directory');
  }
  const flags=fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK;
  const fd=fs.openSync(path.join(current,name),flags);
  try{
    assert(fs.fstatSync(fd).isFile(),'Expected a regular pinned source file');
    return fs.readFileSync(fd);
  }finally{fs.closeSync(fd);}
}

function seedPrivateNpmCache(approved,privateCache,lock){
  const digests=npmLockDigests(lock);
  for(const [hex,name] of digests){
    const folders=['_cacache','content-v2','sha512',hex.slice(0,2),hex.slice(2,4)];
    let bytes;
    try{
      bytes=readPinnedFile(approved,folders,hex.slice(4));
    }catch(error){
      throw Error('Offline npm cache lacks a readable pinned tarball for '+name,{cause:error});
    }
    assert.equal(crypto.createHash('sha512').update(bytes).digest('hex'),hex,
      'Corrupt npm cache content for '+name+'; approved cache was not modified');
    const destination=path.join(privateCache,...folders);
    fs.mkdirSync(destination,{recursive:true});
    fs.writeFileSync(path.join(destination,hex.slice(4)),bytes,{flag:'wx'});
  }
}

// Run this revision's own immutable lock validation/asset restore and QA builder
// from its archived source; neither HEAD's QA HTML nor the root cache is writable here.
const prepareAndBuild=String.raw`
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict'), crypto=require('node:crypto');
${readPinnedFile}
const sha256=${sha256};
const root=process.cwd(), shared=process.argv[1], local=path.join(root,'.cache','asset-blobs');
const digest=/^[0-9a-f]{64}$/;
const {sha256:hash}=JSON.parse(fs.readFileSync('assets.lock.json','utf8'));
assert(digest.test(hash),'Invalid revision asset manifest hash');
fs.mkdirSync(local,{recursive:true});
function copyPinned(name,hash,size){
  assert(digest.test(hash),'Invalid cached asset hash');
  const data=readPinnedFile(shared,[],name);
  assert((size===undefined||data.length===size)&&sha256(data)===hash,'Corrupt pinned asset: '+name);
  const file=path.join(local,name);
  if(!fs.existsSync(file))fs.writeFileSync(file,data,{flag:'wx'});
}
copyPinned('manifest-'+hash+'.json',hash);
const {prepareAssets,preparedManifest}=require('./tools/prepare-assets.cjs');
for(const {sha256:hash,bytes} of preparedManifest(root))copyPinned(hash,hash,bytes);
(async()=>{
  await prepareAssets(root,()=>{throw Error('The selected asset lock is not present in the approved offline cache');});
  assert.equal(require('./tools/qa-build.cjs').qaGamePath(),path.join(root,'output','qa','lonelysail.html'));
})().catch(e=>{console.error(e);process.exitCode=1;});
`;

function copyQa(root,file){
  const bytes=readPinnedFile(root,['output','qa'],'lonelysail.html');
  fs.writeFileSync(file,bytes,{flag:'wx'});
  return sha256(bytes);
}
function isolatedBuildEnv(temp,privateCache,buildTmp,source=process.env){
  const paths=[path.dirname(process.execPath),...(source.PATH??'').split(path.delimiter)];
  const env={PATH:[...new Set(paths.filter(p=>path.isAbsolute(p)))].join(path.delimiter),HOME:buildTmp};
  for(const name of ['LANG','LC_ALL','LC_CTYPE']){
    if(/^[\w.@-]{1,64}$/.test(source[name]??''))env[name]=source[name];
  }
  return {...env,GIT_CEILING_DIRECTORIES:temp,npm_config_cache:privateCache,npm_config_logs_max:'0',
    TMPDIR:buildTmp,TMP:buildTmp,TEMP:buildTmp};
}
async function buildArchivedPair(root,scratch,base,candidate,ownership){
  assert(ownership?.cleanupSafe===true,'An explicit task cleanup guard is required');
  assert(oid.test(base)&&oid.test(candidate),'Unresolved revision');
  const temp=archiveScratchPath(scratch,true);
  const cache=checkedCheckout(root,candidate);
  const approvedNpm=process.env.GOLDEN_NPM_CACHE;
  assert(approvedNpm&&path.isAbsolute(approvedNpm),'Set GOLDEN_NPM_CACHE to the approved populated npm cache');
  const approved=fs.realpathSync(approvedNpm);
  const taskRoot=fs.realpathSync(temp);
  const within=(child,parent)=>child===parent||child.startsWith(parent+path.sep);
  assert(!within(approved,taskRoot)&&!within(taskRoot,approved),'Approved npm cache must be outside the task scratch');
  const source=path.join(temp,'source'), archive=path.join(temp,'revision.tar');
  const npmCache=path.join(temp,'npm-cache'), buildTmp=path.join(temp,'build-tmp');
  fs.mkdirSync(buildTmp);
  const env=isolatedBuildEnv(temp,npmCache,buildTmp);
  const controller=new AbortController(), signal=controller.signal;
  const interrupt=()=>{
    if(signal.aborted)return;
    console.error('Build cancellation requested; waiting for the current offline command.');
    controller.abort(Error('Single-worktree revision build interrupted'));
  };
  for(const sig of ['SIGINT','SIGTERM'])process.on(sig,interrupt);
  const artifacts=[];
  async function build(sha){
    signal.throwIfAborted();
    archiveScratchPath(scratch);
    const tree=git(root,['rev-parse','--verify',sha+'^{tree}']).trim();
    const files=expectedFiles(git(root,['ls-tree','-r','-z',sha]));
    fs.mkdirSync(source,{mode:0o700});
    assert(fs.readdirSync(source).length===0,'Expected a new empty revision archive slot');
    try{
      await buildCommand('git',['archive','--format=tar','--output='+archive,sha],{cwd:root,env},signal,ownership);
      await buildCommand('tar',['-xf',archive,'-C',source],{cwd:temp,env},signal,ownership);
      verifyExport(source,files);
      seedPrivateNpmCache(approved,npmCache,JSON.parse(fs.readFileSync(path.join(source,'package-lock.json'),'utf8')));
      await buildCommand('npm',['ci','--offline','--ignore-scripts','--no-audit','--no-fund','--cache',npmCache,
        '--userconfig',path.join(buildTmp,'no-user.npmrc'),'--globalconfig',path.join(buildTmp,'no-global.npmrc')],
        {cwd:source,env},signal,ownership);
      await buildCommand(process.execPath,['-e',prepareAndBuild,cache],{cwd:source,env},signal,ownership);
      signal.throwIfAborted();
      archiveScratchPath(scratch);
      const file=path.join(temp,sha+'.html'), html=copyQa(source,file);
      artifacts.push({sha,tree,html});
      return file;
    }finally{
      if(ownership.cleanupSafe){
        archiveScratchPath(scratch);
        fs.rmSync(source,{recursive:true,force:true});
        fs.rmSync(archive,{force:true});
        fs.rmSync(npmCache,{recursive:true,force:true});
      }
    }
  }
  try{
    const a=await build(base), b=base===candidate?a:await build(candidate);
    checkedCheckout(root,candidate);
    return {a,b,artifacts};
  }finally{
    for(const sig of ['SIGINT','SIGTERM'])process.off(sig,interrupt);
  }
}
module.exports={buildArchivedPair,checkedCheckout,expectedFiles,verifyExport,npmLockDigests,seedPrivateNpmCache,isolatedBuildEnv,
  createArchiveScratch,cleanArchiveScratch,archiveScratchPath,readPinnedFile,prepareAndBuild};
