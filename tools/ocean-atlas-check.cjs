// Verify the ordinary sea entrances and day crossings. Uses Node, Chrome, Python 3 and Pillow.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const gameFile=qaGamePath();
const game=pathToFileURL(gameFile).href;
const galleryTitle = count => '航行图册 · '+count+' 片海域';
const needsWatch = id => id==='squall-passage' || id==='south-polar-drift';
const viewport = {width:1440, height:858};
const {values:{watch:watchSea,unattended}}=parseArgs({
  options:{watch:{type:'string'},unattended:{type:'boolean'}}
});
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

function terrainSurvey({port, rows, columns}) {
  const {Globe, Islands, SeaRegions} = sailQA;
  const width=Globe.width, height=Globe.zSpan;
  const x0=sailQA.DEPARTURE.x-width/2, z0=Globe.zMin;
  const sx=width/columns, sz=height/rows, threshold=-4;
  const cellCount=rows*columns, accessible=new Uint8Array(cellCount);
  const east=new Uint8Array(cellCount), south=new Uint8Array(cellCount);
  const mod=(i,n)=>(i%n+n)%n;
  const point=(col,row)=>[x0+(col+.5)*sx,z0+(row+.5)*sz];
  const depth=(x,z)=>Islands.chartDepth(x,z);
  const wet=(x,z)=>depth(x,z)<=threshold;
  const clear=(x,z,dx,dz,spacing)=>{
    const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/spacing));
    for(let i=1;i<steps;i++) if(!wet(x+dx*i/steps,z+dz*i/steps)) return false;
    return true;
  };
  let landCells=0, periodicSamples=0, maxWrapDifference=0;
  for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
    const [x,z]=point(col,row), elevation=depth(x,z);
    accessible[row*columns+col]=elevation<=threshold;
    if(elevation>=0) landCells++;
    if(row%6===0 && col%7===0){
      maxWrapDifference=Math.max(maxWrapDifference,Math.abs(elevation-depth(x+width,z)));
      periodicSamples++;
    }
  }
  for(let row=0;row<rows;row++) for(let col=0;col<columns;col++){
    const id=row*columns+col;
    if(!accessible[id]) continue;
    const [x,z]=point(col,row);
    if(accessible[row*columns+(col+1)%columns]) east[id]=clear(x,z,sx,0,100);
    if(row+1<rows && accessible[id+columns]) south[id]=clear(x,z,0,sz,100);
  }
  function attachment(x,z) {
    if(!wet(x,z)) return -1;
    const c=Math.floor((x-x0)/sx), r=Math.floor((z-z0)/sz), candidates=[];
    for(let j=Math.max(0,r-2);j<=Math.min(rows-1,r+2);j++) for(let i=c-2;i<=c+2;i++){
      const index=j*columns+mod(i,columns), [cx,cz]=point(i,j);
      if(accessible[index]) candidates.push({index,dx:cx-x,dz:cz-z,distance:Math.hypot(cx-x,cz-z)});
    }
    return candidates.sort((a,b)=>a.distance-b.distance).find(p=>clear(x,z,p.dx,p.dz,40))?.index ?? -1;
  }
  const start=attachment(port.x,port.z);
  if(start<0) throw Error('离港水面无法接到取样网格');
  const visited=new Uint8Array(cellCount), queue=new Int32Array(cellCount);
  visited[start]=1; queue[0]=start; let head=0,tail=1;
  function add(i,open){ if(open && !visited[i]) {visited[i]=1; queue[tail++]=i;} }
  while(head<tail){
    const i=queue[head++], col=i%columns, row=Math.floor(i/columns);
    const w=row*columns+mod(col-1,columns);
    add(w,east[w]); add(row*columns+(col+1)%columns,east[i]);
    if(row>0) add(i-columns,south[i-columns]);
    if(row+1<rows) add(i+columns,south[i]);
  }
  let seamCrossings=0;
  const unwrappedColumns=new Set();
  for(let i=0;i<cellCount;i++) if(visited[i]){
    unwrappedColumns.add(i%columns);
    if(i%columns===columns-1 && east[i]) seamCrossings++;
  }
  return {rows,columns,spacing:[sx,sz],maxEdgeSampleGap:100,maximumTerrainHeight:threshold,
    reachableCells:tail,wetCells:accessible.reduce((a,b)=>a+b,0),landCells,seamCrossings,periodicSamples,maxWrapDifference,
    longitudeColumnsReached:unwrappedColumns.size,
    regions:SeaRegions.places.map(p=>{
      const i=attachment(p.x,p.z);
      return {id:p.id,x:p.x,z:p.z,terrainHeight:depth(p.x,p.z),connected:i>=0 && !!visited[i]};
    })};
}

async function state(page) {
  await page.waitForFunction(()=>!!window.sailQA?.rendererReady);
  return page.evaluate(()=>{
    const {S,Boat,Weather,Sky,SeaRegions,Waves,SeaRisk}=sailQA;
    const index=SeaRegions.weights.indexOf(Math.max(...SeaRegions.weights));
    return {sim:S.simT,x:Weather.absX(),z:Weather.absZ(),hour:Weather.hour,
      region:SeaRegions.places[index].id,weight:SeaRegions.weights[index],ship:Boat.ship.id,
      heading:Boat.heading,speed:Boat.u,rudder:Boat.rudder,weather:Weather.ovr,area:Boat.area,roll:Boat.roll,
      waterC:Weather.cur.waterC,rain:Weather.cur.rain,snow:Weather.cur.snow,bio:Weather.cur.bio,
      wind:Weather.cur.wind,windDirection:Waves.windAng,storm:Weather.cur.storm,waveHeight:Waves.Hs,
      weatherTime:S.wt,risk:SeaRisk.current?.level,sunY:Sky.sunDir[1],
      halted:sailQA.runtimeHalted,error:document.querySelector('#err').textContent.trim()};
  });
}

async function midnightAndNoon(page,id,steer,clockSteps) {
  // The polar departure initially runs before the swell with all canvas set.
  // Shorten sail after the photograph, before leaving the helm for the long watch.
  if(id==='polar-drift'){
    await page.keyboard.down('s');
    try {
      const area=await page.evaluate(()=>{
        for(let i=0;i<120;i++) sailQA.step(1/30);
        return sailQA.Boat.area;
      });
      assert.equal(area,0,id+' 未完成收帆');
    } finally {await page.keyboard.up('s');}
  }
  for(let i=0;i<clockSteps;i++) await page.keyboard.press(']');
  return page.evaluate(seamanship=>{
    const {Weather,Sky,S,SeaRegions,Boat,VoyageSurvival,Waves,angWrap}=sailQA;
    let midnight,noon,elapsedHours=0,peakRoll=0;
    // In heavy weather a hand keeps the watch as a player would: after two seconds, reef
    // to a scrap of canvas, keep the bow near the wind and turn it into each called crest.
    // The southern polar entry is photographed under full sail, but leaving the helm
    // in that condition wrecks after a beam strike; use the same watch as the squall passage.
    const start=S.simT,sighted=new Map(),warnings=new Map(),orders=[],strikes=[],held=new Set();
    // Leave a quarter second between actual orders. Polling on a fixed
    // quarter-second grid would hold the halyard past the requested reef.
    let nextOrder=2;
    function hold(key,down){
      if(held.has(key)===down) return;
      nextOrder=S.simT-start+.25;
      dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));
      orders.push({at:S.simT-start,key,down});
      if(down) held.add(key); else held.delete(key);
    }
    function keepWatch(look){
      const t=S.simT-start;
      if(look && !look.impact && !sighted.has(look.id)) sighted.set(look.id,t);
      if(t<nextOrder) return;
      const windFrom=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
      let aim=windFrom+(angWrap(Boat.heading-windFrom)<0?-.15:.15);
      if(look && !look.impact && t-sighted.get(look.id)>=2) aim=look.bearing;
      // Going astern, the rudder turns the bow the other way.
      const turn=angWrap(aim-Boat.heading)-.9*Boat.yawRate;
      hold('a',turn>.055); hold('d',turn<-.055); hold('s',Boat.area>.115);
    }
    function observation() {
      const index=SeaRegions.weights.indexOf(Math.max(...SeaRegions.weights));
      return {hour:Weather.hour,sim:S.simT,x:Weather.absX(),z:Weather.absZ(),
        region:SeaRegions.places[index].id,weight:SeaRegions.weights[index],sunY:Sky.sunDir[1],
        rain:Weather.cur.rain,bio:Weather.cur.bio,water:Array.from(Weather.cur.water)};
    }
    // A first sighting can switch on storm watch for the next physics
    // substep. Pair ETA with the turn budget at first sight, before that
    // rescan. The helm still acts only on the next visible frame.
    const observe=VoyageSurvival.observe;
    VoyageSurvival.observe=function(crest,dt){
      observe.call(this,crest,dt);
      const look=this.lookout;
      if(!look || look.impact || warnings.has(look.id)) return;
      const {id,seconds,height,required,bearing}=look;
      warnings.set(id,{id,at:S.simT-start,seconds,height,required,bearing,area:Boat.area});
    };
    // Read the actual contact, not the last lookout (which may be a different crest).
    const strike=VoyageSurvival.strike;
    VoyageSurvival.strike=function(crest,notice){
      const contact={at:S.simT-start,id:crest.id,bearing:crest.bearing,height:crest.height,notice,
        relativeAngle:angWrap(crest.bearing-Boat.heading),area:Boat.area,speed:Boat.u,roll:Boat.roll};
      try {return strike.call(this,crest,notice);}
      finally {strikes.push({...contact,flood:this.flood,phase:this.phase,reason:this.reason});}
    };
    function failure() {
      const {phase,reason,lookout,swimmer,flood}=VoyageSurvival;
      const heading=Boat.heading;
      return {phase,reason,at:S.simT-start,elapsedHours,midnight,noon,orders,warnings:[...warnings.values()],strikes,
        x:Weather.absX(),z:Weather.absZ(),hour:Weather.hour,weatherTime:S.wt,
        heading,roll:Boat.roll,peakRoll,area:Boat.area,speed:Boat.u,rudder:Boat.rudder,flood,
        wind:Weather.cur.wind,windDirection:Waves.windAng,storm:Weather.cur.storm,waveHeight:Waves.Hs,
        lastLookout:lookout && {id:lookout.id,bearing:lookout.bearing,impact:lookout.impact,height:lookout.height,
          relativeAngle:angWrap(lookout.bearing-heading)},
        fellOverboard:phase==='overboard' && !!swimmer};
    }
    try {
      // Keep the original 90 s at 32x budget in weather time.
      const ticks=30*90*32/(Weather.timeFlow*60);
      for(let tick=0;tick<ticks;tick++){
        if(seamanship) keepWatch(VoyageSurvival.lookout);
        const previous=Weather.hour; sailQA.step(1/30);
        peakRoll=Math.max(peakRoll,Math.abs(Boat.roll));
        if(VoyageSurvival.phase!=='aboard') return {failure:failure()};
        elapsedHours+=(Weather.hour-previous+24)%24;
        if(!midnight && previous>23 && Weather.hour<1) {sailQA.render();midnight=observation();}
        if(midnight && !noon && previous<12 && Weather.hour>=12) {sailQA.render();noon=observation();}
        if(noon && elapsedHours>=24) return {midnight,noon,elapsedHours,warnings:[...warnings.values()],orders,strikes,peakRoll};
      }
      return {failure:{...failure(),reason:'同一航程未跨过午夜和次日正午'}};
    } finally {
      VoyageSurvival.observe=observe; VoyageSurvival.strike=strike;
      for(const key of [...held]) hold(key,false);
    }
  },steer);
}

async function captureSea(page,id,stage) {
  await page.goto(game+'?test&practice&scene='+id);
  const entry=await state(page);
  // The whale clears the surface at 8.5 s. In the strait the hull clears the foreground wave on entry.
  const total=({'flying-fish':20,'lantern-gyre':510,'squall-passage':0})[id] ?? 120;
  const jpeg=await page.evaluate(total=>{
    for(let i=0;i<Math.min(20,total);i++) sailQA.step(1/60);
    sailQA.render();
    if(total>20){for(let i=20;i<total;i++) sailQA.step(1/60); sailQA.render();}
    return document.querySelector('#c').toDataURL('image/jpeg',.965).split(',')[1];
  },total);
  const snapshot=await state(page);
  assert.equal(snapshot.region,id); assert.ok(snapshot.weight>.8,id+' 不在目标海区核心');
  assert.equal(snapshot.weather,-1); assert.deepEqual([snapshot.halted,snapshot.error],[false,'']);
  const target=path.join(stage,id+'.jpg');
  await fs.writeFile(target,Buffer.from(jpeg,'base64'));
  execFileSync('python3',['-c',
    `import sys
from PIL import Image
with Image.open(sys.argv[1]) as source:
    assert source.size == (1440, 858)
    photo = source.resize((1280, 763), Image.Resampling.LANCZOS)
photo.save(sys.argv[1], quality=91, optimize=True, subsampling=0)`,target]);
  const steer=needsWatch(id) && !unattended;
  // A 360 s front lasts just 11.25 s at 32x. The swell needs two
  // physical wave periods to build. Stand this watch on the sailing clock.
  const clockSteps=id==='squall-passage'?0:5;
  const cycle=await midnightAndNoon(page,id,steer,clockSteps);
  if(cycle.failure) {
    const {phase,reason}=cycle.failure;
    throw Error(id+' 跨日航行中断：'+phase+' · '+reason+'\n'+JSON.stringify({
      seed:9848,query:new URL(page.url()).search,entry,snapshot,
      watchSetup:{furled:id==='polar-drift',clockSpeedKeyPresses:clockSteps,steered:steer},...cycle.failure
    }));
  }
  assert.equal(cycle.midnight.region,id); assert.equal(cycle.noon.region,id);
  assert.ok(cycle.midnight.sunY<0 && cycle.noon.sunY>0,id+' 日夜光照方向');
  assert.ok(cycle.noon.sim>cycle.midnight.sim && cycle.midnight.sim>snapshot.sim);
  if(id==='squall-passage'){
    // Keep two seconds for the hand on the keys and the full turn for this hull and heading.
    assert.ok(cycle.warnings.length>0,id+' 瞭望未报来浪');
    console.log('来浪、所需反应时间和帆量',cycle.warnings);
    const late=cycle.warnings.filter(w=>!(w.seconds>=Math.max(4,w.required)));
    assert.deepEqual(late,[],id+' 来浪预警太晚');
  }
  return {id,stepsAfterEntry:total,secondsAfterEntry:total/60,sha256:hash(await fs.readFile(target)),entry,snapshot,cycle};
}

// The home quay lies inside Cloud Mirror (#788). Sail beyond the charted
// rim before measuring the blend and distance of the entry into the basin.
function harborPassage(){
  const {Boat,Weather,S,SeaRegions,Islands,Globe,Chart,courseTo,southernApproach,harbourAt}=sailQA;
  const sea=SeaRegions.places.find(p=>p.id==='cloud-mirror'), index=SeaRegions.places.indexOf(sea);
  // Split the two southern marks to avoid beating straight upwind to the
  // tide line or turning back over the Needles from the roadstead.
  const tide=Chart.places.find(p=>p.id==='tide-line');
  const outward={x:tide.x+Globe.dx(southernApproach.x-tide.x)/2,z:(tide.z+southernApproach.z)/2};
  function position(){return {x:Weather.absX(),z:Weather.absZ(),hour:Weather.hour,sim:S.simT,
    sailed:S.dist,heading:Boat.heading,weight:SeaRegions.weights[index]};}
  const departure={...position(),harbour:harbourAt()?.id};
  const track=[departure],origin=performance.timeOrigin,url=location.href;
  let start,held='',helmChanges=0,peakRudder=0,highestBottom=-Infinity;
  function press(key,down){
    dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));
  }
  function steer(key){
    if(key===held)return;
    if(held)press(held,false);
    if(key)press(key,true);
    held=key;helmChanges++;
  }
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  try{
    for(let sec=0;sec<2400;sec++){
      const x=Weather.absX(),z=Weather.absZ();
      const entry=courseTo(sea,x,z);
      if(!start && !entry.inside){
        // Shake out the departure reef for the sheltered run into the basin.
        press('w',true);
        start=position();track.push(start);
        helmChanges=0;peakRudder=0;
      }
      const aim=start?entry:outward;
      let course=Math.atan2(Globe.dx(aim.x-x),aim.z-z);
      const windFrom=Math.atan2(-Boat.tw[0],-Boat.tw[1]),angle=wrap(course-windFrom);
      if(Math.abs(angle)<.76)course=windFrom+(angle<0?-.76:.76);
      const error=wrap(course-Boat.heading)-1.6*Boat.yawRate;
      steer(Math.abs(error)<.025?'':error>0?'a':'d');
      for(let f=0;f<30;f++) sailQA.step(1/30);
      peakRudder=Math.max(peakRudder,Math.abs(Boat.rudder));
      highestBottom=Math.max(highestBottom,Islands.chartDepth(Weather.absX(),Weather.absZ()));
      if((sec+1)%60===0)track.push(position());
      if(start && courseTo(sea).core){
        sailQA.render();const finish=position();track.push(finish);
        return {departure,start,finish,track,helmChanges,peakRudder,highestBottom,stepSeconds:1/30,
          sameDocument:performance.timeOrigin===origin && url===location.href,sceneInUrl:new URL(url).searchParams.get('scene')};
      }
    }
    throw Error('港口至云镜海未抵达：'+JSON.stringify(position())+' 上个轨迹 '+JSON.stringify(track.slice(-3)));
  }finally{steer('');if(start)press('w',false);}
}

async function writeGallery(stage,places) {
  const escape=text=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const gameLink=escape(path.relative(stage,gameFile).split(path.sep).join('/'));
  const cards=places.map(({id,name,description})=>{
    const scene=encodeURIComponent(id),label=escape(name);
    return `<article><a class="depart" href="${gameLink}?scene=${scene}"><h2>${label}</h2></a>
    <p>${escape(description)}</p><a href="${scene}.jpg"><img width="1280" height="763" alt="${label}" src="${scene}.jpg"></a></article>`;
  });
  const title=galleryTitle(places.length);
  const file=path.join(stage,'index.html');
  await fs.writeFile(file,`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>孤帆 · ${title}</title>
    <style>html{color-scheme:dark}body{max-width:78rem;margin:auto;padding:1.5rem;font:1rem/1.6 system-ui;background:#101d23;color:#eee8d8}a{color:#b4d8e2}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(24rem,100%),1fr));gap:1.5rem}img{max-width:100%;height:auto}</style>
    <header><h1>${title}</h1><a href="${gameLink}">从港口启航</a></header><main>${cards.join('')}</main></html>`);
  return pathToFileURL(file).href;
}

async function realEntrances(page,gallery,ids) {
  await page.goto(gallery);
  const links=await page.locator('a.depart').evaluateAll(a=>a.map(el=>({
    id:new URL(el.href).searchParams.get('scene'),url:el.href,name:el.querySelector('h2').textContent
  })));
  assert.deepEqual(links.map(l=>l.id),ids);
  assert.equal(await page.locator('h1').textContent(),galleryTitle(ids.length));
  const images=await page.locator('article img').evaluateAll(async list=>Promise.all(list.map(async im=>{
    await im.decode(); return [im.naturalWidth,im.naturalHeight,im.src===im.closest('article').lastElementChild.href];
  })));
  assert.deepEqual(images,ids.map(()=>[1280,763,true]));
  await page.locator('header a').click(); await page.locator('#launch').click();
  await waitForVoyageFrame(page);
  await page.waitForFunction(()=>sailQA.underway && sailQA.VoyageSurvival.loaded);
  const port=await state(page);
  let moved;
  await page.keyboard.down('d');
  try {
    await page.waitForFunction(start=>sailQA.S.simT>start+.55,port.sim);
    moved=await state(page);
  } finally {await page.keyboard.up('d');}
  assert.ok(moved.rudder<-.04 && Math.hypot(moved.x-port.x,moved.z-port.z)>.05);
  await page.keyboard.press('g');
  const entries=await page.locator('#places .place:visible .place-name').allTextContents();
  const soundings=await page.evaluate(()=>sailQA.markedWaters.map(mark=>mark.name));
  const mouths=['北','南'].flatMap(pole=>[0,180].map(lon=>pole+'极水道 '+lon+'°'));
  assert.deepEqual(entries,[...links.map(l=>l.name),...soundings,...mouths]);
  const seaMark=name=>page.locator('#places').getByRole('button').filter({has:page.getByText(name,{exact:true})});
  for(const l of links){
    await seaMark(l.name).click();
    assert.equal(await page.locator('#sea-depart').getAttribute('href'),'?scene='+l.id);
    assert.match(await page.locator('#route').textContent(),new RegExp(l.name));
  }
  await seaMark(links[0].name).click();
  await page.locator('#chart .panel-close').click();
  const passage=await page.evaluate(harborPassage);
  assert.equal(passage.departure.harbour,'home');
  assert.ok(passage.sameDocument && passage.sceneInUrl===null && passage.start.weight<.1 && passage.finish.weight>.6);
  assert.ok(passage.finish.sailed>passage.start.sailed+1000 && passage.peakRudder>.1 && passage.helmChanges>1);
  console.log('起航港出海后连续驶回云镜海内圈',Math.round(passage.finish.sailed-passage.start.sailed),'米',
    passage.start.weight,'→',passage.finish.weight);
  const realtime=[];
  for(const l of links){
    await page.goto(gallery); await page.locator('a.depart[href$="?scene='+l.id+'"]').click();
    assert.equal(page.url(),game+'?scene='+l.id);
    const before=await state(page); await page.waitForFunction(t=>sailQA.S.simT>t+.08,before.sim);
    const after=await state(page);
    assert.equal(after.region,l.id);assert.ok(after.weight>.8 && after.speed>0);
    assert.equal(after.weather,-1);assert.deepEqual([after.halted,after.error],[false,'']);
    assert.ok(await page.evaluate(()=>sailQA.underway),l.name+' 应已启航');
    const launch=page.locator('#launch');
    if(await launch.isVisible()) assert.equal((await launch.textContent()).trim(),'开启声音');
    realtime.push({id:l.id,name:l.name,hour:after.hour,ship:after.ship});
  }
  const world=await page.evaluate(terrainSurvey,{port,rows:96,columns:192});
  assert.ok(world.landCells>0 && world.maxWrapDifference<.01);
  assert.equal(world.longitudeColumnsReached,world.columns);
  assert.ok(world.seamCrossings>0); assert.ok(world.regions.every(r=>r.connected),JSON.stringify(world.regions));
  return {port,moved,passage,realtime,world};
}

async function main() {
  // The chart places, not the eight renderer appearances, define the atlas.
  const {SeaRegions}=await import('../src/world/geography.js');
  const ids=SeaRegions.places.map(place=>place.id);
  assert.ok(watchSea===undefined || ids.includes(watchSea),'未知海域：'+watchSea);
  assert.ok(!unattended || watchSea==='south-polar-drift','--unattended 只用于复现南冠满帆未接舵');
  const stage=await fs.mkdtemp(path.join(os.tmpdir(),'.atlas-check-'));
  let browser;
  try{
    browser=await launchBrowser();
    const shots=await browser.newContext({viewport,deviceScaleFactor:1});
    await shots.addInitScript(()=>{let n=9848;Math.random=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);});
    const errors=[];
    function watch(p) {
      p.on('pageerror',e=>errors.push(e.message));
      p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    }
    const still=await shots.newPage();watch(still);const frames=[];
    for(const id of watchSea ? [watchSea] : ids){
      frames.push(await captureSea(still,id,stage));console.log('已验证海区及跨日',id);
    }
    assert.deepEqual(errors,[]);
    if(watchSea) {console.log(JSON.stringify(frames[0]));return;}
    assert.equal(new Set(frames.map(f=>f.sha256)).size,ids.length);
    // The southern seas retain their provisional names in old catch records.
    const {chartedPlaceName}=await import('../src/i18n/world-places.js');
    const regions=await still.evaluate(()=>sailQA.SeaRegions.places.map(({id,kind,name,description})=>({id,kind,name,description})));
    for (const p of regions) p.name=chartedPlaceName(p,'zh');
    assert.deepEqual(regions.map(p=>p.id),ids);await shots.close();
    const gallery=await writeGallery(stage,regions);
    const sailing=await browser.newContext({viewport,deviceScaleFactor:1});const normal=await sailing.newPage();watch(normal);
    const checks=await realEntrances(normal,gallery,ids);
    assert.deepEqual(errors,[]);await sailing.close();
    console.log(ids.length+' 片海区的直达和离港航标均通过。经度接缝开放边数',checks.world.seamCrossings,'；海域连通',checks.world.regions.filter(r=>r.connected).length);
  }finally{
    try{if(browser)await browser.close();}finally{await fs.rm(stage,{recursive:true,force:true});}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
