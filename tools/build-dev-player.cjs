'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {randomBytes}=require('node:crypto');
const {config,wrapDeveloperPlayer,CSP}=require('./dev-player-boot.cjs');
function makeDeveloperPlayer(authorization,render){
  const p=config(authorization.origin,authorization.buildId);
  const stock=render(false,{developerPlayer:p}).get('lonelysail.html');
  return wrapDeveloperPlayer(stock,p);
}
function serveDeveloperPlayer(origin,html){
  const expected=new URL(origin);
  const server=http.createServer((request,response)=>{
    const path=(request.url||'').split('?')[0];
    if(request.method!=='GET'||request.headers.host!==expected.host||path!=='/'){
      response.writeHead(404,{'cache-control':'no-store'});response.end();return;
    }
    response.writeHead(200,{'content-type':'text/html; charset=utf-8',
      'content-security-policy':CSP+"; frame-ancestors 'none'",
      'cache-control':'no-store','cross-origin-opener-policy':'same-origin',
      'referrer-policy':'no-referrer','x-content-type-options':'nosniff'});
    response.end(html);
  });
  server.listen(Number(expected.port),'127.0.0.1',()=>console.log('Developer test player: '+origin+'/'));
  return server;
}
function main(argv){
  if(argv.length<1||argv.length>2||argv[1]&&argv[1]!=='--serve')throw Error('Usage: node tools/build-dev-player.cjs http://localhost:<dedicated-port> [--serve]');
  const origin=argv[0],buildId=randomBytes(16).toString('hex');
  const authorization=config(origin,buildId);
  const html=makeDeveloperPlayer(authorization,require('./build-game.cjs').renderBuild);
  const folder=path.resolve(__dirname,'../output/dev-player');
  fs.mkdirSync(folder,{recursive:true});
  const filename=path.join(folder,authorization.buildId+'.html');
  fs.writeFileSync(filename,html,{mode:0o600,flag:'wx'});
  console.log('Private developer player (not production): '+filename+' at '+origin);
  if(argv[1]==='--serve')serveDeveloperPlayer(origin,html);
}
module.exports={makeDeveloperPlayer,serveDeveloperPlayer};
if(require.main===module)main(process.argv.slice(2));
