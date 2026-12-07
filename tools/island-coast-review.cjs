// Sail a continuous approach to charted coasts or every generated island.
// Usage: GAME_HTML=... PLAYWRIGHT_PATH=... node tools/island-coast-review.cjs OUT [route]
// All generated islands: node tools/island-coast-review.cjs OUT --generated [cell-x,cell-z]
'use strict';
const {qaGamePath} = require('./qa-build.cjs');

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const routes = [
  {id:'ordinary', name:'普通山岛', start:[-273773,55115]},
  {id:'wind-chain', name:'听风群岛', start:[-257405,40290]},
  {id:'basalt-chain', name:'弦月列岛', start:[-298219,51744]},
  {id:'verdant-grove', name:'浮翠林岛', start:[-252112,56712]},
  {id:'lighthouse', name:'鸬鹚灯岬', start:[-280468,55325]},
];
const generated = process.argv[3]==='--generated';
const requestedId = generated ? process.argv[4] : process.argv[3];
const stops = generated ? [['far',1510], ['middle',520], ['near',65]]
                        : [['far',3600], ['middle',780], ['near',78]];
const html = path.resolve(process.env.GAME_HTML || qaGamePath());
const output = path.resolve(process.argv[2] || path.join(__dirname,'..','output','island-coast-review'));
const hashGame = () => createHash('sha256').update(fs.readFileSync(html)).digest('hex');

// Pick an open-water beam reach for each island from the same wet/dry survey
// the keel uses. Sample a 66 m corridor, including both sides of the boat.
function planGeneratedApproaches() {
  sailQA.Islands.prepareChart();
  const routes=[];
  const types=['山岛','断崖台地','矮沙岛','岩峰岛'];
  const windFrom=sailQA.angWrap(sailQA.Weather.windBearing(0)+Math.PI);
  for(const island of sailQA.Islands.allSites){
    if(!/^-?\d+,-?\d+$/.test(island.id)) continue;
    let start, bestAngle=Infinity;
    for(let bearing=0;bearing<24;bearing++){
      const angle=bearing*Math.PI/12, ux=Math.cos(angle), uz=Math.sin(angle);
      const rim=island.R*sailQA.islShapeJ(island,angle);
      const x=island.x+(rim+1800)*ux, z=island.z+(rim+1800)*uz;
      const heading=Math.atan2(sailQA.Globe.dx(island.x-x),island.z-z);
      const score=Math.abs(Math.abs(sailQA.angWrap(heading-windFrom))-1.6);
      if(score>=bestAngle) continue;
      let clear=true;
      for(let range=66;clear && range<=1800;range+=45){
        const cx=island.x+(rim+range)*ux, cz=island.z+(rim+range)*uz;
        for(const cross of [-33,0,33]){
          if(sailQA.Islands.chartDepth(cx-uz*cross,cz+ux*cross)>=-.8){clear=false;break;}
        }
      }
      if(clear){start=[x,z]; bestAngle=score;}
    }
    if(!start) throw Error('No open-water approach for '+island.id);
    const lon=-sailQA.Globe.dx(island.x-sailQA.DEPARTURE.x)*360/sailQA.Globe.width, lat=sailQA.Globe.latitude(island.z)*90;
    const position=Math.abs(lat).toFixed(1)+'°'+(lat<0?'S':'N')+' '+Math.abs(lon).toFixed(1)+'°'+(lon<0?'W':'E');
    routes.push({id:island.id,grid:island.id.split(',').map(Number),start,name:types[island.type]+' · '+position});
  }
  return routes;
}

// Installed only in this review page. After the initial placement, only physical
// helm inputs advance the voyage. Render periodically to exercise moving LODs.
function setUp(route) {
  let island;
  if (route.grid) island=sailQA.Islands.gen(...route.grid);
  else if (route.id==='ordinary') island=sailQA.Islands.gen(-87,18);
  else if (route.id==='lighthouse') island=sailQA.Islands.landmarks.find(i=>i.kind==='lighthouse');
  else island=sailQA.Islands.worldLand.find(i=>i.landGroup===route.id && i.labelLand);
  if (!island) throw Error('Unknown review coast '+route.id);
  const [startX,startZ]=route.start;
  const startDepth=sailQA.Islands.chartDepth(startX,startZ);
  if (startDepth>=-4) throw Error('Starting point is too shallow: '+startDepth);
  sailQA.Waves.originX=startX; sailQA.Waves.originZ=startZ; sailQA.Boat.x=0; sailQA.Boat.z=0;
  sailQA.Islands.timer=0; sailQA.Islands.update(0);
  sailQA.Weather.hour=14.25; sailQA.Weather.paused=true;
  sailQA.Weather.init(sailQA.OVR.find(w=>w.name==='晴朗')); sailQA.Weather.paused=true;
  sailQA.Waves.windAng=sailQA.Weather.windBearing(0);
  const headingToLand=()=>Math.atan2(sailQA.Globe.dx(island.x-sailQA.Weather.absX()),island.z-sailQA.Weather.absZ());
  sailQA.Boat.heading=headingToLand(); sailQA.Boat.u=2.4; sailQA.Boat.v=0; sailQA.Boat.yawRate=0; sailQA.Boat.autoTrim=true;
  sailQA.Cam.mode=2; sailQA.Cam.pitch=.185; sailQA.Cam.yawOff=0; sailQA.Cam.frameX=0; sailQA.Cam.frameY=0;
  sailQA.Cam.minFrameAspect=0; sailQA.Cam.deckEye=null; sailQA.Cam.first=true; sailQA.Cam.update(0);
  let steps=0, rendered=0;
  const track=[];
  function distanceToDryLand() {
    const dx=sailQA.Globe.dx(sailQA.Weather.absX()-island.x), dz=sailQA.Weather.absZ()-island.z;
    const distance=Math.hypot(dx,dz), ux=dx/distance, uz=dz/distance;
    const chartRadius=island.R*sailQA.islShapeJ(island,Math.atan2(dz,dx));
    let outer=Math.min(chartRadius+30,distance), inner=outer;
    while(inner>2 && sailQA.islHeightJ(island,ux*inner,uz*inner)<=.16) inner-=3;
    for(let k=0;k<12;k++){
      const radius=(outer+inner)/2;
      if(sailQA.islHeightJ(island,ux*radius,uz*radius)>.16) inner=radius;
      else outer=radius;
    }
    return distance-outer;
  }
  async function sailTo(limit) {
    let range=distanceToDryLand(), closest=range, lastProgress=steps;
    while(range>limit){
      const wanted=headingToLand(), windFrom=sailQA.angWrap(sailQA.Waves.windAng+Math.PI);
      const relative=sailQA.angWrap(wanted-windFrom);
      const target=Math.abs(relative)<.85 ? windFrom+.85*(relative<0?-1:1) : wanted;
      const slip=sailQA.clamp(Math.atan2(sailQA.Boat.v,Math.max(1,sailQA.Boat.u)),-.14,.14);
      const steer=(sailQA.angWrap(target-sailQA.Boat.heading)-slip-.88*sailQA.Boat.yawRate)*(sailQA.Boat.u-sailQA.Boat.waterFlow[5]<-.06?-1:1);
      sailQA.Keys.KeyA=steer>.045; sailQA.Keys.KeyD=steer<-.045;
      sailQA.step(.12,0,.12,.12); steps++;
      if(sailQA.Boat.ground) throw Error('Grounded on '+route.id+' at step '+steps);
      if(steps%90===0)track.push([steps,sailQA.Weather.absX(),sailQA.Weather.absZ(),sailQA.S.dist,sailQA.Islands.chartDepth(sailQA.Weather.absX(),sailQA.Weather.absZ())]);
      if(steps%180===0){
        sailQA.Cam.yawOff=sailQA.angWrap(headingToLand()-sailQA.Boat.heading)-.035; sailQA.Cam.pitch=.175; sailQA.Cam.update(0);
        sailQA.render(); rendered++;
        if(sailQA.gl.getError()) throw Error('WebGL error en route to '+route.id);
        await new Promise(done=>setTimeout(done,4));
      }
      if(steps%5===0){
        range=distanceToDryLand();
        if(range<closest-.5){closest=range;lastProgress=steps;}
        if(steps-lastProgress>3500 || steps>120000) throw Error(route.id+' stopped making progress at '+range+' m');
      }
    }
    sailQA.Keys.KeyA=false; sailQA.Keys.KeyD=false;
    // The normal orbit camera looks past the sail. Only the player's camera
    // changes here. Wait for any asynchronous height tiles in the new view.
    sailQA.Cam.mode=0; sailQA.Cam.dist=14; sailQA.Cam.pitch=.16; sailQA.Cam.frameX=0; sailQA.Cam.frameY=0;
    const framing=route.grid ? .095-(sailQA.Boat.ship.followQuarter||0) : .30;
    sailQA.Cam.yawOff=sailQA.angWrap(headingToLand()-sailQA.Boat.heading)+framing; sailQA.Cam.idle=0; sailQA.Cam.first=true; sailQA.Cam.update(0);
    const end=performance.now()+35000;
    let settled=false;
    while(performance.now()<end){
      sailQA.render();
      const blending=[...sailQA.coastalSurveys.values()].some(s=>s.previous && s.previous!==s.active && performance.now()-s.changed<425);
      if(!sailQA.pendingCoastalTiles.size && (typeof sailQA.pendingScenery==='undefined'||!sailQA.pendingScenery.size) && !blending){settled=true;break;}
      await new Promise(done=>setTimeout(done,18));
    }
    if(!settled) throw Error('Terrain did not settle at '+route.id+' '+range+' m');
    const err=document.querySelector('#err').textContent;
    if(err || sailQA.gl.getError() || sailQA.gl.isContextLost()) throw Error(err || 'Invalid WebGL frame');
    const result={range,travel:sailQA.S.dist,steps,rendered,world:[sailQA.Weather.absX(),sailQA.Weather.absZ()],
      depth:sailQA.Islands.chartDepth(sailQA.Weather.absX(),sailQA.Weather.absZ()),hour:sailQA.Weather.hour,eye:sailQA.Cam.pos.slice(),
      image:document.querySelector('#c').toDataURL('image/jpeg',.965).split(',')[1]};
    sailQA.Cam.mode=2; sailQA.Cam.yawOff=sailQA.angWrap(headingToLand()-sailQA.Boat.heading)-.035; sailQA.Cam.pitch=.175; sailQA.Cam.first=true; sailQA.Cam.update(0);
    return result;
  }
  window.islandCoastReview={sailTo,track};
  return {start:route.start,startDepth,island:island.id,seed:9848};
}

async function main() {
  fs.mkdirSync(output,{recursive:true});
  const url=pathToFileURL(html); url.searchParams.set('test',''); url.searchParams.set('scene','01');
  const sourceSha256=hashGame(), index=[];
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    let candidates=routes;
    if(generated){
      const chart=await browser.newPage();
      try{
        await chart.goto(url.href);
        candidates=await chart.evaluate(planGeneratedApproaches);
      }finally{await chart.close();}
    }
    const selection=requestedId ? candidates.filter(r=>r.id===requestedId) : candidates;
    if(!selection.length) throw Error('No matching island approach: '+(requestedId||'all'));
    const viewport=generated ? {width:1200,height:675} : {width:1440,height:810};
    for(const route of selection){
      const page=await browser.newPage({viewport,deviceScaleFactor:1});
      const errors=[]; page.on('pageerror',error=>errors.push(error.message));
      try{
        await page.addInitScript(()=>{let seed=9848;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);});
        await page.goto(url.href);const setup=await page.evaluate(setUp,route);
        const stages=[];
        for(const [name,limit] of stops){
          const capture=await page.evaluate(limit=>window.islandCoastReview.sailTo(limit),limit);
          const file=route.id+'-'+name+'.jpg';
          fs.writeFileSync(path.join(output,file),Buffer.from(capture.image,'base64')); delete capture.image;
          assert(capture.depth<0 && capture.range<=limit && !errors.length,errors.join('\n'));
          stages.push({name,file,...capture});console.log(route.id,name,Math.round(capture.range),Math.round(capture.travel));
        }
        assert.equal(hashGame(),sourceSha256,'Game changed during capture');
        const track=await page.evaluate(()=>window.islandCoastReview.track);
        fs.writeFileSync(path.join(output,route.id+'.json'),JSON.stringify({sourceSha256,setup,stages,track},null,2)+'\n');
        index.push({id:route.id,name:route.name,group:generated?'程序海岛':'海岛与列岛',travel:Math.round(stages.at(-1).travel),
          frames:stages.map(({file,range})=>({file,range:Math.round(range)})),
          distanceNote:'自船位向目标岛心量至首处高于平均海平面 0.16 米的地形；距离与累计对地航程均为米。'});
        fs.writeFileSync(path.join(output,'routes.json'),JSON.stringify(index,null,2)+'\n');
      }finally{await page.close();}
    }
  }finally{await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
