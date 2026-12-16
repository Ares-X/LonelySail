'use strict';

const assert=require('node:assert/strict'), crypto=require('node:crypto'), fs=require('node:fs');
const path=require('node:path'), test=require('node:test');
const {buildArchivedPair,createArchiveScratch,cleanArchiveScratch,isolatedBuildEnv,seedPrivateNpmCache}=
  require('./golden-archive-revisions.cjs');

const posix={skip:typeof process.getuid!=='function'};
const contentHash=data=>crypto.createHash('sha512').update(data).digest();

test('Golden keeps live build scratch and rejects forged or previously used roots',posix,async t=>{
  const scratch=createArchiveScratch(), state={cleanupSafe:true};
  t.after(()=>{
    if(fs.existsSync(scratch.path))cleanArchiveScratch(scratch,state);
  });
  const sha='a'.repeat(40);
  await assert.rejects(buildArchivedPair(process.cwd(),{path:scratch.path},sha,sha,state),/private mkdtemp/);
  const witness=path.join(scratch.path,'witness');
  fs.writeFileSync(witness,'keep');
  await assert.rejects(buildArchivedPair(process.cwd(),scratch,sha,sha,state),/not empty/);
  assert.equal(cleanArchiveScratch(scratch,{cleanupSafe:false}),false);
  assert.equal(fs.readFileSync(witness,'utf8'),'keep');
});

test('Golden seeds exact offline packages without linking, rewriting or following the approved cache',posix,t=>{
  const scratch=createArchiveScratch();
  t.after(()=>cleanArchiveScratch(scratch,{cleanupSafe:true}));
  const payload=Buffer.from('deterministic pinned package fixture'), digest=contentHash(payload);
  const hex=digest.toString('hex'), content=path.join('_cacache','content-v2','sha512',hex.slice(0,2),hex.slice(2,4),hex.slice(4));
  const approved=path.join(scratch.path,'approved'), privateCache=path.join(scratch.path,'private');
  const pin=path.join(approved,content), seeded=path.join(privateCache,content);
  const lock={lockfileVersion:3,packages:{'node_modules/example':{
    integrity:'sha512-'+digest.toString('base64'),resolved:'https://registry.npmjs.org/example/-/example-1.0.0.tgz'
  }}};
  fs.mkdirSync(path.dirname(pin),{recursive:true});
  fs.writeFileSync(pin,payload);
  const before=fs.statSync(pin,{bigint:true});
  seedPrivateNpmCache(approved,privateCache,lock);
  assert.deepEqual(fs.readFileSync(seeded),payload);
  assert.notEqual(fs.statSync(seeded,{bigint:true}).ino,before.ino);
  assert.equal(fs.statSync(pin,{bigint:true}).mtimeNs,before.mtimeNs);
  const bad=Buffer.from('bad bytes');
  fs.writeFileSync(pin,bad);
  const rejected=path.join(scratch.path,'rejected');
  assert.throws(()=>seedPrivateNpmCache(approved,rejected,lock),/Corrupt npm cache/);
  assert.deepEqual(fs.readFileSync(pin),bad);
  assert(!fs.existsSync(rejected));
  fs.unlinkSync(pin);
  fs.symlinkSync(seeded,pin);
  assert.throws(()=>seedPrivateNpmCache(approved,rejected,lock),e=>e.cause?.code==='ELOOP');
  assert(fs.lstatSync(pin).isSymbolicLink());
});

test('Golden keeps the installed tools but does not inherit external build overrides',()=>{
  const good=path.dirname(process.execPath), privateRoot=path.join(good,'example-scratch');
  const tmp=path.join(privateRoot,'tmp'), cache=path.join(privateRoot,'npm-cache');
  const env=isolatedBuildEnv(privateRoot,cache,tmp,{
    PATH:good,HOME:'outside',LANG:'en_US.UTF-8',
    ESBUILD_BINARY_PATH:'outside/esbuild',NODE_V8_COVERAGE:'outside/coverage',
    NODE_OPTIONS:'--require outside/code',npm_config_platform:'wrong',npm_config_cache:'shared'
  });
  assert.equal(env.PATH,good);
  assert.equal(env.LANG,'en_US.UTF-8');
  for(const key of ['HOME','TMPDIR','TMP','TEMP'])assert.equal(env[key],tmp);
  assert.equal(env.npm_config_cache,cache);
  for(const key of ['ESBUILD_BINARY_PATH','NODE_V8_COVERAGE','NODE_OPTIONS','npm_config_platform'])
    assert(!Object.hasOwn(env,key),key);
});
