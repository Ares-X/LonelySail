// Follow the same helm, sails, weather and rebasing as play, drawing at three
// chart soundings on each approach. The only helm input is a course to the cape.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const routes = [
  {scene:'north-ice-approach', name:'北冕冰原', coast:'charted-north-ice-6', mark:[-6530,16675]},
  {scene:'south-ice-approach', name:'南冠极陆', coast:'charted-south-ice-7', mark:[-1646,-16562]},
  {scene:'glacier-approach', name:'双脊冰川', coast:'charted-twin-ridge-glacier', mark:[29172,14808]}
];
const stages = [['far',2100], ['middle',680], ['near',85]];
const targetDir = path.resolve(process.argv[2] || path.join(__dirname,'..','output','polar-coast-review'));
const html = path.resolve(process.env.GAME_HTML || path.join(__dirname,'../lone_sail_v2.html'));

async function sail(page,route){
  const url=pathToFileURL(html);
  url.searchParams.set('scene',route.scene);
  url.searchParams.set('test','');
  await page.goto(url.href,{waitUntil:'load',timeout:120000});
  await page.waitForFunction(()=>window.GAME);
  // Use the slowest ordinary ship-clock setting for daylight across a long reach.
  for(let i=0;i<4;i++)await page.keyboard.press('[');
  const captures=[];
  for(const [stage,limit] of stages){
    const state=await page.evaluate(async({route,limit})=>{
      const island=Islands.worldLand.find(i=>i.id===route.coast);
      if(!island)throw Error('Unknown coast '+route.coast);
      const sounding=()=>{
        const x=Globe.dx(Weather.absX()-island.x),z=Weather.absZ()-island.z;
        return Math.hypot(x,z)-island.R*islShapeJ(island,Math.atan2(z,x));
      };
      while(sounding()>limit){
        const dx=Globe.dx(DEPARTURE.x+route.mark[0]-Weather.absX());
        const dz=DEPARTURE.z+route.mark[1]-Weather.absZ();
        const leeway=Math.atan2(Boat.v,Math.max(.8,Boat.u));
        PassagePilot.departureHeading=Math.atan2(dx,dz)-clamp(leeway,-.35,.35);
        for(let j=0;j<12;j++)GAME.step(.1,0,.1);
        if(Boat.ground || S.simT>2000)throw Error('Approach stalled '+JSON.stringify([S.simT,sounding(),Boat.u,Boat.v,Boat.heading,Boat.ground]));
      }
      GAME.render();
      const deadline=performance.now()+45000;
      while(typeof pendingScenery!=='undefined' && pendingScenery.size){
        if(performance.now()>deadline)throw Error('Ice geometry did not settle');
        await new Promise(done=>setTimeout(done,16));
      }
      GAME.render();
      const error=gl.getError() || byId('err').textContent;
      if(error)throw Error(String(error));
      const round=n=>Math.round(n*100)/100;
      return {seconds:round(S.simT),sailed:round(S.dist),range:round(sounding()),depth:round(-Islands.heightAt(Boat.x,Boat.z)),
        heading:round(-Boat.heading*180/Math.PI),clock:round(Weather.hour),wind:round(Weather.cur.wind),wave:round(Waves.Hs),
        dx:round(Weather.absX()-DEPARTURE.x),dz:round(Weather.absZ()-DEPARTURE.z),
        image:byId('c').toDataURL('image/jpeg',.95).split(',')[1]};
    },{route,limit});
    const file=route.scene+'-'+stage+'.jpg';
    fs.writeFileSync(path.join(targetDir,file),Buffer.from(state.image,'base64'));delete state.image;
    captures.push({stage,file,...state});console.log(route.scene,stage,state.range,state.sailed);
  }
  return captures;
}

(async()=>{
  fs.mkdirSync(targetDir,{recursive:true});
  const browser=await chromium.launch({channel:'chrome',args:['--use-angle=metal','--ignore-gpu-blocklist']});
  try{
    const result={},routesIndex=[];
    for(const route of routes){
      const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
      await page.addInitScript(()=>{let seed=9848;Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);});
      try{result[route.scene]=await sail(page,route);}finally{await page.close();}
      const frames=result[route.scene];
      if(frames.some((p,i)=>p.depth<=0 || (i && (p.sailed<=frames[i-1].sailed || p.range>=frames[i-1].range))))
        throw Error('Soundings are out of sequence on '+route.scene);
      routesIndex.push({id:route.scene,name:route.name,group:'极地海岸',travel:frames.at(-1).sailed,
        frames:frames.map(({file,range})=>({file,range})),
        distanceNote:'船位至本段海岸的径向水线距离，按岛心方位计算。航程为船体累计对地航程，单位均为米。'});
      fs.writeFileSync(path.join(targetDir,'routes.json'),JSON.stringify(routesIndex,null,2)+'\n');
      fs.writeFileSync(path.join(targetDir,'soundings.json'),JSON.stringify(result,null,2)+'\n');
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
