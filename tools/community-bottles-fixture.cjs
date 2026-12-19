'use strict';

// The production Worker runs against disposable SQLite; no relay, credentials or deployed endpoint.
const http=require('node:http');
const path=require('node:path');
const {renderBuild}=require('./build-game.cjs');

async function serve(handler) {
  const server=http.createServer(handler);
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  return {origin:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}

async function localSite() {
  const {default:worker}=await import('../backend/worker.mjs');
  const {openTestD1}=await import('../backend/test-support/d1.mjs');
  const db=openTestD1();
  const calls=[];
  const env={DB:db,CHALLENGE_SECRET:'local-browser-test-secret-minimum-32-bytes'};
  let api,site;
  const close=async()=>{
    await Promise.all([site?.close(),api?.close()]);
    db.close();
  };
  try {
    api=await serve(async(req,res)=>{
      try {
        const chunks=[];
        for await(const chunk of req) chunks.push(chunk);
        const body=chunks.length ? Buffer.concat(chunks) : undefined;
        const call={path:req.url,method:req.method};
        calls.push(call);
        const answer=await worker.fetch(new Request(api.origin+req.url,{method:req.method,headers:req.headers,body}),env);
        call.status=answer.status;
        res.writeHead(answer.status,Object.fromEntries(answer.headers));
        res.end(Buffer.from(await answer.arrayBuffer()));
      } catch(error) {
        res.writeHead(500).end();
        console.error(error);
      }
    });
    const savedApi=process.env.LONELYSAIL_COMMUNITY_API;
    process.env.LONELYSAIL_COMMUNITY_API=api.origin;
    let files;
    try {files=renderBuild(true);}
    finally {
      if(savedApi===undefined) delete process.env.LONELYSAIL_COMMUNITY_API;
      else process.env.LONELYSAIL_COMMUNITY_API=savedApi;
    }
    const types={'.js':'text/javascript','.html':'text/html; charset=utf-8','.woff2':'font/woff2','.webp':'image/webp',
      '.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.mp3':'audio/mpeg','.mp4':'video/mp4',
      '.css':'text/css','.json':'application/json'};
    site=await serve((req,res)=>{
      const file=new URL(req.url,site.origin).pathname.slice(1) || 'index.html';
      if(!files.has(file)) return res.writeHead(404).end();
      res.writeHead(200,{'Content-Type':types[path.extname(file)] || 'application/octet-stream'}).end(files.get(file));
    });
    env.ALLOWED_ORIGIN=site.origin;
    return {url:site.origin,api:api.origin,calls,close};
  } catch(error) {
    await close();
    throw error;
  }
}

module.exports={localSite};
