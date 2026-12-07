// Exercise the optional route forecast and compare its samples with on-water weather.
'use strict';
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright-core');
const url=pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href+'?test&nostart';

async function checkControls(page) {
  await page.goto(url);
  await waitForVoyageFrame(page);
  await page.evaluate(()=>sailQA.Ledger.ready.then(()=>true));
  await page.locator('#chart-open').click();
  const readings=page.locator('#chart-weather-table'), ahead=page.locator('#chart-weather-ahead-1');
  assert.ok(await readings.isHidden());
  await page.locator('#chart-weather summary').click();
  await readings.waitFor();
  assert.match(await page.locator('#chart-weather-note').innerText(),/原地天气/);
  assert.ok(await ahead.isHidden());
  await page.locator('#chart-coasts').click();
  await page.getByRole('button',{name:/灯岬港/}).click();
  assert.match(await page.locator('#chart-weather-note').innerText(),/沿图上航线/);
  assert.match(await ahead.innerText(),/风微|来风/);
  assert.equal(await page.evaluate(()=>sailQA.Chart.weatherMarks.length),2);
  assert.equal(await page.evaluate(()=>sailQA.PassagePilot.target),null);
  await page.keyboard.press('Escape');
  await page.keyboard.press('3');
  await page.keyboard.press('g');
  assert.ok(await readings.isHidden());
  assert.match(await page.locator('#chart-weather-note').innerText(),/天气预览 · 暴雨/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('0');
  // Exercise the real weather transition while the game frame loop is held for testing.
  await page.evaluate(()=>sailQA.Weather.advancePreview(150));
  await page.keyboard.press('t');
  await page.keyboard.press('g');
  assert.ok(await readings.isHidden());
  assert.match(await page.locator('#chart-weather-note').innerText(),/船钟恢复正常/);
  await page.keyboard.press('Escape');
  await page.keyboard.press('t');
  await page.keyboard.press('g');
  assert.ok(await readings.isVisible());
  await page.locator('#chart-weather summary').click();
  assert.ok(await readings.isHidden());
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
    const {Boat,Globe,SeaRisk,S,Waves,WMap,gl}=sailQA;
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
    gl.deleteTexture(fresh.tex);
    return {stormCleared:frames[0].some((v,i)=>i%4===1 && v>frames[1][i]),error:gl.getError()};
  });
  assert.deepEqual(result,{stormCleared:true,error:0});
}

(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.CHROME_CHANNEL || 'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    for (const viewport of [{width:1120,height:760},{width:390,height:844}]) {
      const page=await browser.newPage({viewport,hasTouch:viewport.width<400});
      const errors=[];page.on('pageerror',error=>errors.push(error.message));
      try {
        await checkControls(page);
        if (viewport.width>400) {await checkForecast(page); await checkWeatherMap(page);}
        assert.deepEqual(errors,[]);
      } finally {await page.close();}
    }
    console.log('Optional chart forecasts, routed and stationary estimates, weather preview, ship clock, natural showers, and longitude wrap passed.');
  } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
