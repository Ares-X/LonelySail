'use strict';

const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {test}=require('node:test');

for (const jobs of [1,2]) test(`a timed-out smoke cannot block the next test or the failure summary (SMOKE_JOBS=${jobs})`,
  {skip:process.platform==='win32'?'Requires a process that can ignore SIGTERM':false},()=>{
    const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lonelysail-runner-test-'));
    try {
      const entry=path.join(dir,'run-all-smoke.cjs');
      fs.copyFileSync(path.join(__dirname,'run-all-smoke.cjs'),entry);
      fs.writeFileSync(path.join(dir,'a-stubborn-smoke.cjs'),[
        "process.on('SIGTERM',()=>{});",
        "console.log('installed SIGTERM handler');",
        "setTimeout(()=>process.exit(7),6500);"
      ].join('\n'));
      fs.writeFileSync(path.join(dir,'b-next-smoke.cjs'),"process.exit(0);\n");
      const result=spawnSync(process.execPath,[entry],{
        env:{...process.env,PLAYWRIGHT_PATH:entry,SMOKE_TIMEOUT_MS:'1000',SMOKE_JOBS:String(jobs),TMPDIR:dir},
        encoding:'utf8',timeout:4500,killSignal:'SIGKILL'
      });
      assert.ifError(result.error);
      assert.equal(result.status,1);
      assert.match(result.stdout+result.stderr,/a-stubborn-smoke\.cjs/);
      assert.match(result.stderr,/失败.*(ETIMEDOUT|超过 1000 毫秒)/);
      assert.match(result.stderr,/a-stubborn-smoke\.cjs\.log/);
      assert.match(result.stderr,/installed SIGTERM handler/);
      assert.match(result.stdout,/b-next-smoke\.cjs\s+通过/);
      assert.match(result.stdout,/通过 1 项，失败 1 项。/);
    } finally {fs.rmSync(dir,{recursive:true,force:true});}
  });
