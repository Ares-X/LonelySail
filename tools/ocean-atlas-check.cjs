/* Run with Node, Playwright, Chrome, Python 3 and Pillow. --capture uses FFmpeg to
   publish a 12-second sailing clip alongside the regional JPGs, contact sheet and checks.
   PLAYWRIGHT_PATH and CHROME_CHANNEL work as in capture-scene-review.cjs. */
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const {execFileSync} = require('node:child_process');
const {offlineRevision} = require('./offline-revision.cjs');
const {createHash} = require('node:crypto');
const {parseArgs} = require('node:util');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');

const root = path.resolve(__dirname, '..');
const atlas = path.join(root, 'output', '奇幻海域');
const gameFile = qaGamePath();
const game = pathToFileURL(gameFile).href;
const sheetFile = '海域实机总览.jpg';
const clipFile = '南回海盆-鲸跃实航.mp4';
const reportFile = 'atlas-check.json';
const galleryTitle = count => '航行图册 · '+count+' 片海域';
const sheetLayout = count => Math.ceil(count/2);
const needsWatch = id => id==='squall-passage' || id==='south-polar-drift';
const viewport = {width:1440, height:858};
const {values:{capture,watch:watchSea,unattended}}=parseArgs({
  options:{capture:{type:'boolean'},watch:{type:'string'},unattended:{type:'boolean'}}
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

async function midnightAndNoon(page,id,steer) {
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
  // Use the same clock-speed control a player can use; never move the ship or assign the time.
  for(let i=0;i<5;i++) await page.keyboard.press(']');
  return page.evaluate(seamanship=>{
    const {Weather,Sky,S,SeaRegions,Boat,VoyageSurvival,Waves,angWrap}=sailQA;
    let midnight,noon,elapsedHours=0,peakRoll=0;
    // In heavy weather a hand keeps the watch as a player would: after two seconds, reef
    // to a scrap of canvas, keep the bow near the wind and turn it into each called crest.
    // The southern polar entry is photographed under full sail, but leaving the helm
    // in that condition wrecks after a beam strike; use the same watch as the squall passage.
    const start=S.simT,sighted=new Map(),warnings=[],orders=[],strikes=[],held=new Set();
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
      if(look && !look.impact && !sighted.has(look.id)){
        sighted.set(look.id,t); warnings.push({id:look.id,at:t,seconds:look.seconds,height:look.height,required:look.required,bearing:look.bearing,area:Boat.area});
      }
      if(t<nextOrder) return;
      const windFrom=Math.atan2(-Boat.tw[0],-Boat.tw[1]);
      let aim=windFrom+(angWrap(Boat.heading-windFrom)<0?-.15:.15);
      if(look && !look.impact && t-sighted.get(look.id)>=2) aim=look.bearing;
      // Going astern, the rudder turns the bow the other way.
      const turn=(angWrap(aim-Boat.heading)-.9*Boat.yawRate)*(Boat.u-Boat.waterFlow[5]<0?-1:1);
      hold('a',turn>.055); hold('d',turn<-.055); hold('s',Boat.area>.115);
    }
    function observation() {
      const index=SeaRegions.weights.indexOf(Math.max(...SeaRegions.weights));
      return {hour:Weather.hour,sim:S.simT,x:Weather.absX(),z:Weather.absZ(),
        region:SeaRegions.places[index].id,weight:SeaRegions.weights[index],sunY:Sky.sunDir[1],
        rain:Weather.cur.rain,bio:Weather.cur.bio,water:Array.from(Weather.cur.water)};
    }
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
      return {phase,reason,at:S.simT-start,elapsedHours,midnight,noon,orders,warnings,strikes,
        x:Weather.absX(),z:Weather.absZ(),hour:Weather.hour,weatherTime:S.wt,
        heading,roll:Boat.roll,peakRoll,area:Boat.area,speed:Boat.u,rudder:Boat.rudder,flood,
        wind:Weather.cur.wind,windDirection:Waves.windAng,storm:Weather.cur.storm,waveHeight:Waves.Hs,
        lastLookout:lookout && {id:lookout.id,bearing:lookout.bearing,impact:lookout.impact,height:lookout.height,
          relativeAngle:angWrap(lookout.bearing-heading)},
        fellOverboard:phase==='overboard' && !!swimmer};
    }
    try {
      for(let tick=0;tick<30*90;tick++){
        if(seamanship) keepWatch(VoyageSurvival.lookout);
        const previous=Weather.hour; sailQA.step(1/30);
        peakRoll=Math.max(peakRoll,Math.abs(Boat.roll));
        if(VoyageSurvival.phase!=='aboard') return {failure:failure()};
        elapsedHours+=(Weather.hour-previous+24)%24;
        if(!midnight && previous>23 && Weather.hour<1) {sailQA.render();midnight=observation();}
        if(midnight && !noon && previous<12 && Weather.hour>=12) {sailQA.render();noon=observation();}
        if(noon && elapsedHours>=24) return {midnight,noon,elapsedHours,warnings,orders,strikes,peakRoll};
      }
      return {failure:{...failure(),reason:'同一航程未跨过午夜和次日正午'}};
    } finally {
      VoyageSurvival.strike=strike;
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
  const cycle=await midnightAndNoon(page,id,steer);
  if(cycle.failure) {
    const {phase,reason}=cycle.failure;
    throw Error(id+' 跨日航行中断：'+phase+' · '+reason+'\n'+JSON.stringify({
      seed:9848,query:new URL(page.url()).search,entry,snapshot,
      watchSetup:{furled:id==='polar-drift',clockSpeedKeyPresses:5,steered:steer},...cycle.failure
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
  const extra=capture ? `<p><a id="overview" href="${sheetFile}">海域实机总览</a> · <a id="evidence" href="${reportFile}">取样记录</a> · <a id="polar-night" href="${gameLink}?scene=polar-night">双脊冰川 · 极光夜航</a></p>
    <video controls playsinline preload="none" src="${clipFile}"></video>` : '';
  const file=path.join(stage,'index.html');
  await fs.writeFile(file,`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1"><title>孤帆 · ${title}</title>
    <style>html{color-scheme:dark}body{max-width:78rem;margin:auto;padding:1.5rem;font:1rem/1.6 system-ui;background:#101d23;color:#eee8d8}a{color:#b4d8e2}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(24rem,100%),1fr));gap:1.5rem}img,video{max-width:100%;height:auto}</style>
    <header><h1>${title}</h1><a href="${gameLink}">从港口启航</a></header><main>${cards.join('')}</main>${extra}</html>`);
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
  const mouths=['北','南'].flatMap(pole=>[0,180].map(lon=>pole+'极水道 '+lon+'°（暂名）'));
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

async function contactSheet(browser,stage,frames,names) {
  const page=await browser.newPage();
  try{
    const photos=await Promise.all(frames.map(async f=>({
      name:names.get(f.id),hour:f.snapshot.hour,
      image:'data:image/jpeg;base64,'+(await fs.readFile(path.join(stage,f.id+'.jpg'))).toString('base64')
    })));
    const data=await page.evaluate(async ({photos,title,rows})=>{
      const w=640,h=382,gutter=20,caption=42;
      const canvas=document.createElement('canvas');canvas.width=2*w+3*gutter;canvas.height=87+rows*(h+caption)+gutter;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#101d23';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.fillStyle='#ebe8d9';ctx.font='500 33px system-ui';ctx.fillText('孤帆 · '+title,gutter,50);
      for(const [i,photo] of photos.entries()){
        const img=new Image();img.src=photo.image;await img.decode();
        const x=gutter+(i%2)*(w+gutter),y=87+Math.floor(i/2)*(h+caption);
        ctx.drawImage(img,x,y,w,h);ctx.fillStyle='#ebe8d9';ctx.font='500 20px system-ui';ctx.fillText(photo.name,x,y+h+28);
        const m=Math.floor(photo.hour*60)%1440;
        const clock=[Math.floor(m/60),m%60].map(v=>String(v).padStart(2,'0')).join(':');
        ctx.textAlign='right';ctx.fillStyle='#c0c9c4';ctx.font='18px monospace';ctx.fillText(clock,x+w,y+h+27);ctx.textAlign='left';
      }
      return canvas.toDataURL('image/jpeg',.95).split(',')[1];
    },{photos,title:galleryTitle(photos.length),rows:sheetLayout(photos.length)});
    await fs.writeFile(path.join(stage,sheetFile),Buffer.from(data,'base64'));
  }finally{await page.close();}
}

// Record an ordinary real-time voyage, with the game's own frame loop and no fixed-clock API.
async function recordLantern(browser,stage) {
  const context=await browser.newContext({viewport:{width:1280,height:720},deviceScaleFactor:1});
  try{
    const page=await context.newPage();
    await page.goto(game+'?scene=lantern-gyre');
    const take=await page.evaluate(async()=>{
      const stream=document.querySelector('#c').captureStream(24),chunks=[];
      const recorder=new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:7200000});
      recorder.ondataavailable=e=>{if(e.data.size) chunks.push(e.data);};
      const stopped=new Promise((resolve,reject)=>{recorder.onstop=resolve;recorder.onerror=e=>reject(e.error);});
      const startSim=sailQA.S.simT;
      recorder.start();
      try{await new Promise(resolve=>setTimeout(resolve,12400));recorder.stop();await stopped;}
      finally{stream.getTracks().forEach(track=>track.stop());}
      const endSim=sailQA.S.simT;
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result.split(',')[1]);reader.onerror=()=>reject(reader.error);
        reader.readAsDataURL(new Blob(chunks,{type:'video/webm'}));
      });
      return {data,startSim,endSim,ship:sailQA.Boat.ship.id,query:location.search};
    });
    assert.ok(take.endSim-take.startSim>10,'实时录屏期间游戏航行不足十秒');
    const raw=path.join(stage,'recording.webm');
    await fs.writeFile(raw,Buffer.from(take.data,'base64'));
    const filename=clipFile;
    execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-i',raw,'-an','-t','12','-vf','fps=24',
      '-c:v','libx264','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',path.join(stage,filename)]);
    return {filename,query:take.query,ship:take.ship,startSim:take.startSim,sourceEndSim:take.endSim,
      width:1280,height:720,framesPerSecond:24,seconds:12,audio:false};
  }finally{await context.close();}
}

async function verifyCaptureLinks(page,gallery,ids) {
  await page.goto(gallery);
  // Verify the files through the same links a reader uses, before publishing them.
  await page.locator('video').evaluate(video=>{video.preload='metadata';video.load();});
  await page.waitForFunction(()=>document.querySelector('video').readyState>=1);
  const clip=await page.locator('video').evaluate(video=>[video.videoWidth,video.videoHeight,video.duration]);
  assert.deepEqual(clip.slice(0,2),[1280,720]);
  assert.ok(clip[2]>=11.9 && clip[2]<=12.1,'实航视频不是 12 秒：'+clip[2]);

  await page.locator('#overview').click();
  const dimensions=await page.locator('img').evaluate(async image=>{
    await image.decode(); return [image.naturalWidth,image.naturalHeight];
  });
  assert.deepEqual(dimensions,[1340,87+sheetLayout(ids.length)*(382+42)+20]);
  await page.goto(gallery);
  await page.locator('#evidence').click();
  const record=JSON.parse(await page.locator('pre').innerText());
  assert.deepEqual(record.frames.map(frame=>frame.id),ids);
  await page.goto(gallery);
  await page.locator('#polar-night').click();
  await state(page);
  assert.equal(await page.evaluate(()=>sailQA.voyage.id),'polar-night');
}

async function publish(stage,ids) {
  await fs.mkdir(atlas,{recursive:true});
  const files=[...ids.map(id=>id+'.jpg'),'index.html',sheetFile,clipFile,reportFile];
  const replaced=[];
  try{
    for(const name of files){
      const destination=path.join(atlas,name), backup=path.join(stage,'previous-'+name);
      let hadPrevious=true;
      try{await fs.link(destination,backup);}catch(e){if(e.code!=='ENOENT') throw e;hadPrevious=false;}
      await fs.rename(path.join(stage,name),destination);
      replaced.push({destination,backup,hadPrevious});
    }
  }catch(e){
    for(const file of replaced.reverse()){
      if(file.hadPrevious) await fs.rename(file.backup,file.destination);
      else await fs.unlink(file.destination);
    }
    throw e;
  }
}

async function main() {
  // The chart places, not the eight renderer appearances, define the atlas.
  const {SeaRegions}=await import('../src/world/geography.js');
  const ids=SeaRegions.places.map(place=>place.id);
  assert.ok(watchSea===undefined || ids.includes(watchSea),'未知海域：'+watchSea);
  assert.ok(!capture || watchSea===undefined,'--watch 只复跑一片海，不能用于发布图册');
  assert.ok(!unattended || watchSea==='south-polar-drift','--unattended 只用于复现南冠满帆未接舵');
  const source=await fs.readFile(gameFile);
  let revision;
  if(capture){
    const committed=offlineRevision(root,'HEAD',{diagnostics:true});
    revision=committed.commit;
    assert.ok(source.equals(committed.html),'正式出图需锁定游戏源码');
    await fs.mkdir(path.dirname(atlas),{recursive:true});
  }
  // A captured page moves to a sibling directory, so its relative game link stays valid.
  const stage=await fs.mkdtemp(path.join(capture?path.dirname(atlas):os.tmpdir(),'.atlas-check-'));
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
    const regions=await still.evaluate(()=>sailQA.SeaRegions.places.map(({id,name,description})=>({id,name,description})));
    assert.deepEqual(regions.map(p=>p.id),ids);await shots.close();
    const gallery=await writeGallery(stage,regions);
    const sailing=await browser.newContext({viewport,deviceScaleFactor:1});const normal=await sailing.newPage();watch(normal);
    const checks=await realEntrances(normal,gallery,ids);
    assert.deepEqual(errors,[]);await sailing.close();
    const report={gameCommit:revision,gameSha256:hash(source),browser:browser.version(),viewport,
      outputSize:[1280,763],seed:9848,frames,checks,errors};
    if(capture){
      report.clip=await recordLantern(browser,stage);
      assert.ok(source.equals(await fs.readFile(gameFile)),'取图期间游戏文件发生变化');
      await contactSheet(browser,stage,frames,new Map(checks.realtime.map(s=>[s.id,s.name])));
      await fs.writeFile(path.join(stage,reportFile),JSON.stringify(report,null,2)+'\n');
      const preview=await browser.newPage();
      try {await verifyCaptureLinks(preview,gallery,ids);} finally {await preview.close();}
      await publish(stage,ids);
    }
    console.log(ids.length+' 片海区的直达和离港航标均通过。经度接缝开放边数',checks.world.seamCrossings,'；海域连通',checks.world.regions.filter(r=>r.connected).length);
  }finally{
    try{if(browser)await browser.close();}finally{await fs.rm(stage,{recursive:true,force:true});}
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
