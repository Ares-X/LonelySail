// Exercise the optional route forecast and compare its samples with on-water weather.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {launchBrowser} = require('./browser.cjs');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test&nostart';

const forecastWords={
  en:{title:'Short-term forecast',label:'Weather estimates by ship time',time:'Ship time',here:'Here',route:'Along route',
    offsets:['+1 h','+3 h'],stationary:/^Forecast for this spot\./,routed:/^Route estimate at \d+ kn\./,
    breeze:/Light air|Wind from (?:N|NE|E|SE|S|SW|W|NW), \d+ kn/,
    preview:/^Weather preview: Very heavy rain\./,clearing:/^Natural weather is returning\./,clock:/^The forecast returns when the ship’s clock runs normally again\.$/},
  zh:{title:'短期天气预报',label:'未来船时天气估计',time:'船时',here:'留在原地',route:'沿领航线',
    offsets:['+1 小时','+3 小时'],stationary:/原地天气/,routed:/沿图上航线/,
    breeze:/风微|来风/,preview:/天气预览 · 暴雨/,clearing:/正在恢复自然天气/,clock:/船钟恢复正常/}
};

async function checkControls(page,language) {
  const words=forecastWords[language];
  await page.goto(url);
  await waitForVoyageFrame(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.locator('#chart-open').click();
  const readings=page.locator('#chart-weather-table'), ahead=page.locator('#chart-weather-ahead-1');
  assert.ok(await readings.isHidden());
  await page.locator('#chart-weather summary').click();
  await readings.waitFor();
  assert.equal(await page.locator('#chart-weather').getAttribute('lang'),language==='en'?'en':'zh-Hans');
  assert.equal(await page.locator('#chart-weather-title').innerText(),words.title);
  assert.equal(await readings.getAttribute('aria-label'),words.label);
  assert.deepEqual(await readings.locator('th[scope=col]').allTextContents(),[words.time,words.here,words.route]);
  assert.deepEqual(await readings.locator('th[scope=row]').allTextContents(),words.offsets);
  assert.match(await page.locator('#chart-weather-note').innerText(),words.stationary);
  assert.ok(await ahead.isHidden());
  for (const hours of [1,3]) {
    const row=await page.locator('#chart-weather-stay-'+hours).innerText();
    assert.match(row,words.breeze);
    if (language==='en') assert.doesNotMatch(row,/\p{Script=Han}/u);
  }
  await page.locator('#chart-coasts').click();
  // The harbour and its light both read “Beacon Cape” in English.
  const port=await page.evaluateHandle(()=>sailQA.Chart.rows.get('cape'));
  await port.click();
  assert.match(await page.locator('#chart-weather-note').innerText(),words.routed);
  assert.match(await ahead.innerText(),words.breeze);
  assert.deepEqual(await page.evaluate(()=>sailQA.Chart.weatherMarks.map(mark=>mark.hours)),[1,3]);
  const markLabels=await page.evaluate(()=>{
    const {Chart}=sailQA, labels=[], ctx=Chart.ctx, fillText=ctx.fillText;
    ctx.fillText=function(label,...args){
      if (/^\+[13] /.test(label)) labels.push(label);
      return fillText.call(this,label,...args);
    };
    try {Chart.draw();} finally {ctx.fillText=fillText;}
    return labels;
  });
  assert.ok(markLabels.length>0,'Expected a real forecast marker on the chart');
  for(const label of markLabels) assert.match(label,language==='en'?/^\+[13] h$/:/^\+[13] 时$/);
  assert.equal(await page.evaluate(()=>sailQA.PassagePilot.target),null);
  await page.keyboard.press('Escape');
  await page.keyboard.press('3');
  await page.keyboard.press('g');
  assert.ok(await readings.isHidden());
  assert.match(await page.locator('#chart-weather-note').innerText(),words.preview);
  // Exercise the real weather transition while the game frame loop is held for testing.
  await page.evaluate(()=>sailQA.Weather.advancePreview(30));
  await page.keyboard.press('Escape');
  await page.keyboard.press('0');
  await page.keyboard.press('g');
  assert.ok(await readings.isHidden());
  assert.match(await page.locator('#chart-weather-note').innerText(),words.clearing);
  await page.keyboard.press('Escape');
  await page.evaluate(()=>sailQA.Weather.advancePreview(150));
  await page.keyboard.press('t');
  await page.keyboard.press('g');
  assert.ok(await readings.isHidden());
  assert.match(await page.locator('#chart-weather-note').innerText(),words.clock);
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await page.keyboard.press('g');
  assert.ok(await readings.isVisible());
  await page.locator('#chart-weather summary').click();
  assert.ok(await readings.isHidden());
}

// The lamp scatters off mist, not the rain included in the total extinction.
// Keep the same voyage alive: reinitializing the weather would hide a stale coefficient.
async function checkLampMist(page) {
  await page.goto(url+'&practice&scene=09');
  await waitForVoyageFrame(page);
  assert.equal(await page.evaluate(()=>sailQA.Weather.cur.bio),0,'Ordinary night sailing at the cape');
  const mist=()=>page.evaluate(()=>sailQA.Weather.cur.mist);
  const clear=await mist();
  for (const key of ['4','1']) {
    const before=await mist();
    await page.keyboard.press(key);
    assert.equal(await mist(),before,'No jump when selecting a new weather front');
    const [mid,end]=await page.evaluate(()=>[10,30].map(seconds=>{
      for(let i=0;i<seconds*4;i++) sailQA.Weather.update(.25);
      return sailQA.Weather.cur.mist;
    }));
    assert.ok(key==='4' ? clear<mid && mid<end : before>mid && mid>end,
      'Lamp scattering must follow both the arrival and retreat of fog');
  }
}

async function checkNightWater(page) {
  await page.goto(url+'&practice&scene=14');
  await waitForVoyageFrame(page);
  const readings=await page.evaluate(()=>{
    const {Weather,Boat,Waves,DEPARTURE,Sky}=sailQA;
    function read() {
      Weather.hour=23;
      Sky.update(Weather.cur,Weather.hour);
      Weather.update(0);
      return [Weather.cur.bio,Weather.mood];
    }
    const tide=read();
    // The former glow preview was on a random bright patch outside the star tide.
    Boat.x=DEPARTURE.x-200-Waves.originX; Boat.z=DEPARTURE.z+1400-Waves.originZ;
    Weather.init();
    return [tide,read()];
  });
  assert.deepEqual(readings,[[1,'night'],[0,'starry']]);
}

async function checkForecast(page) {
  const result=await page.evaluate(()=>{
    const strait=sailQA.SeaRegions.places[5], polar=sailQA.SeaRegions.places[7], seam=sailQA.DEPARTURE.x+sailQA.Globe.width/2;
    const pointAcross=sailQA.chartPointAlongRoute(seam-100,sailQA.DEPARTURE.z,[{x:seam-sailQA.Globe.width+100,z:sailQA.DEPARTURE.z}],150);
    const forecast=(x,z,t)=>sailQA.Weather.forecastAt(x,z,t,8);
    const snapshot=()=>JSON.stringify([sailQA.Weather.cur,sailQA.Weather.F,sailQA.Weather.showers,sailQA.SeaRegions.weights,sailQA.WMap.cx,sailQA.WMap.cz]);
    const before=snapshot(), t=sailQA.S.wt;
    const straitAtOne=forecast(strait.x,strait.z,t+60), straitAtThree=forecast(strait.x,strait.z,t+180);
    const seamA=forecast(seam-.01,sailQA.DEPARTURE.z,t), seamB=forecast(seam+.01,sailQA.DEPARTURE.z,t);
    const polarA=forecast(polar.x,polar.z,t), polarB=forecast(polar.x+sailQA.Globe.width,polar.z,t);
    const unchanged=snapshot()===before;
    sailQA.Waves.originX=strait.x;sailQA.Waves.originZ=strait.z; sailQA.Boat.x=sailQA.Boat.z=0;
    sailQA.Weather.lastSolarX=strait.x;sailQA.Weather.hour=5;sailQA.Weather.timer=0;
    // The clock advances by three ship-hours, keeping the live weather smoothing.
    for (let i=0;i<180;i++) {
      sailQA.S.wt++;
      sailQA.Weather.update(1);
    }
    const errors=Object.fromEntries(['wind','rain','fogA','swell'].map(key=>
      [key,Math.abs(sailQA.Weather.cur[key]-straitAtThree[key])]));
    return {nowrapError:Math.abs(pointAcross.x-(seam+50)), unchanged, errors,
      seamDiff:Math.abs(seamA.wind-seamB.wind), polarDiff:Math.abs(polarA.fogA-polarB.fogA),
      passingRain:Math.abs(straitAtOne.rain-straitAtThree.rain)};
  });
  assert.ok(result.unchanged, 'Forecasting must leave live weather, the GPU weather map, and sea weights alone');
  assert.ok(result.nowrapError<1e-8 && result.seamDiff<.001 && result.polarDiff<1e-8,JSON.stringify(result));
  assert.ok(result.passingRain>.02,JSON.stringify(result));
  assert.ok(result.errors.wind<.25 && result.errors.rain<.04 && result.errors.fogA<.04 && result.errors.swell<.15,
    JSON.stringify(result));
}

// Drift normally exposes only a strip of new air. Crossing the longitude seam,
// jumping the clock, and a storm clearing must also match a freshly built map.
async function checkWeatherMap(page) {
  const result=await page.evaluate(()=>{
    const {Boat,Globe,SeaRisk,S,Waves,WMap}=sailQA;
    const fresh={...WMap};
    fresh.init();
    const area=SeaRisk.regions().find(region=>region.id==='abyss');
    const front={x:area.x,z:area.z,area,along:area.R,across:area.R,activity:1};
    const cell=WMap.size/WMap.N,frames=[];
    for(const [dx,dz,time,storm] of [
      [0,0,0,true],[0,0,0,false],[1,-1,0,false],[-2,3,0,true],
      [Globe.width/cell-.5,4,55,true],[-130,160,750,false],[0,0,0,true]
    ]){
      Waves.originX=area.x+dx*cell-Boat.x; Waves.originZ=area.z+dz*cell-Boat.z;
      S.wt=time; SeaRisk.fronts=storm?[front]:[];
      WMap.build(); fresh.builtAt=-Infinity; fresh.build();
      if(!WMap.data.every((v,i)=>v===fresh.data[i]))throw Error('Weather cache differs from a full rebuild');
      frames.push(WMap.data.slice());
    }
    fresh.tex.texture.destroy();
    return {stormCleared:frames[0].some((v,i)=>i%4===1 && v>frames[1][i])};
  });
  assert.deepEqual(result,{stormCleared:true});
}

(async()=>{
  const browser=await launchBrowser();
  try {
    for (const [width,height,language] of [[1120,760,'zh'],[390,844,'zh'],[390,844,'en']]) {
      const page=await browser.newPage({viewport:{width,height},hasTouch:width<400,locale:language==='en'?'en-US':'zh-CN'});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      try {
        await checkControls(page,language);
        if (width>400) {await checkForecast(page); await checkWeatherMap(page); await checkLampMist(page); await checkNightWater(page);}
        assert.deepEqual(errors,[]);
      } finally {await page.close();}
    }
    console.log('Optional chart forecasts, routed and stationary estimates, weather preview, ship clock, natural showers, and longitude wrap passed.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
