'use strict';

function wakeWindow(samples,i) {
  if (i<2 || i+2>=samples.length) return null;
  const row=samples[i], around=samples.slice(i-2,i+3);
  const before=around[1], after=around[3];
  const gap=Math.min(150, 3*(row.frameMs+after.frameMs)/2+25);
  const valid=around.every((frame,j)=>frame.quality===row.quality && frame.size===row.size &&
    frame.opaque>=.99 && frame.control>=22 && Math.abs(frame.control-row.control)<=18 &&
    (j===0 || frame.at-around[j-1].at<=gap));
  const reference=Math.min(around[0].white,before.white,after.white,around[4].white);
  if (!valid || reference<8) return null;
  return {miss:row.white<=reference*.25, neighbours:[before.white,after.white]};
}

function summarizeWake(samples,windowAt) {
  const values = (rows, key) => rows.map(row => row[key]).sort((a,b)=>a-b);
  const percentile = (list, p) => list.length ? list[Math.floor((list.length-1)*p)] : null;
  const windows = [];
  const trail={visibleWindows:0,windowsNearKnot:0,missesNearKnot:0,knotSubmissions:0};
  const knotChanged=(i)=>{
    const current=samples[i]?.trail, before=samples[i-1]?.trail;
    return current && before && current.submit===before.submit+1 &&
      current.ocean.knotT!==null && current.ocean.knotT!==before.ocean.knotT;
  };
  for (let i=1; i<samples.length; i++) {
    const row=samples[i], at=windowAt(samples,i), knot=knotChanged(i);
    if (knot) trail.knotSubmissions++;
    if (!at) continue;
    if (row.trail && row.trail.submit===samples[i-2].trail.submit+2) {
      const near=knot || knotChanged(i-1);
      trail.visibleWindows++;
      if (near) trail.windowsNearKnot++;
      if (near && at.miss) trail.missesNearKnot++;
    }
    if (at.miss) windows.push({frame:i,at:row.at,active:row.active,white:row.white,neighbours:at.neighbours});
  }
  const intervals=windows.slice(1).map((row,i)=>{
    const ms=Math.round(row.active-windows[i].active);
    const cycles=Math.max(1,Math.round(ms/450));
    return {ms,cycles,residualMs:ms-450*cycles};
  });
  const whites=values(samples,'white'), costs=values(samples,'readMs'), frameTimes=values(samples,'frameMs');
  const segments=[...new Set(samples.map(row=>row.size+'@'+row.quality))];
  const durationMs=samples.length>1 ? samples.at(-1).at-samples[0].at : 0;
  const activeMs=samples.length>1 ? samples.at(-1).active-samples[0].active : 0;
  const sufficient=coverage(samples) && durationMs>=19000 && activeMs>=8000 && segments.length===1;
  return {frames:samples.length,durationMs,activeMs,segments,whiteP10:percentile(whites,.1),
    whiteMedian:percentile(whites,.5),whiteP90:percentile(whites,.9),readP95Ms:percentile(costs,.95),
    frameP95Ms:percentile(frameTimes,.95),fps:durationMs ? +(1000*(samples.length-1)/durationMs).toFixed(1) : null,
    brightCoverage:samples.length ? +(samples.filter(row=>row.white>=8).length/samples.length).toFixed(3) : 0,
    decision:sufficient ? (windows.length ? 'review-misses' : 'no-counted-miss') : 'insufficient',
    ...(samples[0]?.trail && {trail}),windows,intervals,near450ms:intervals.filter(interval=>interval.cycles===1 && Math.abs(interval.residualMs)<=90).length,
    near450msMultiple:intervals.filter(interval=>Math.abs(interval.residualMs)<=90).length};

  function coverage(rows) {
    return rows.length>=120 && rows.every(row=>row.opaque>=.99 && row.control>=22) &&
      rows.filter(row=>row.white>=8).length>=rows.length*.75;
  }
}

function installWake633Capture(summarize,windowAt) {
  const arm=location.pathname.match(/^\/wake633\/([ab])\/(?:index\.html)?$/)?.[1];
  const query=new URLSearchParams(location.search);
  if (window!==window.top || !window.wake633Isolated || !arm ||
      query.get('wakeCapture')!=='1' || query.get('scene')!=='glass-lagoon' ||
      query.get('seed')!=='9848' || query.get('practice')!=='' ||
      [...query.keys()].some(key=>!['wakeCapture','scene','seed','practice','capture'].includes(key))) return;

  const root=document.documentElement;
  const image=document.createElement('canvas');
  image.width=320; image.height=560;
  const image2d=image.getContext('2d',{willReadFrequently:true});
  // Normalized to the portrait, default orbit of glass-lagoon. Lower left is behind the stern.
  const wake=[.045,.678,.265,.858];
  const control=[.74,.59,.86,.65];
  const bow=[.62,.55,.77,.61];
  const trailCrops=[], recentCrops=[];
  const samples=[];
  const state={result:null,arm};
  window.wake633Capture=state;
  const previous=window.recordLonelySailTime;
  let readyAt, firstAt, active=0, canvas, backend;
  const timeout=setTimeout(()=>finish('timeout'),60000);

  function finish(stop) {
    if (state.result) return;
    window.markDeparture?.('finalizing');
    clearTimeout(timeout);
    if (window.recordLonelySailTime===observe) window.recordLonelySailTime=previous;
    const rect=canvas?.getBoundingClientRect();
    const prepared=window.LoneSailCover?.preparedGraphics();
    const adapter=prepared?.adapter?.info;
    state.result={schema:'lonelysail.wake633/1',arm,scene:'glass-lagoon',seed:9848,stop,
      bundle:document.querySelector('script[data-game]')?.dataset.game,backend:backend??prepared?.api??null,
      adapter:adapter ? {vendor:adapter.vendor,architecture:adapter.architecture,description:adapter.description} : null,
      canvas:canvas ? [canvas.width,canvas.height] : null, css:rect ? [rect.width,rect.height] : null,
      pixelRatio:devicePixelRatio,userAgent:navigator.userAgent,metric:{grid:[image.width,image.height],wake,control,
        minRgb:150,maxSpread:55,minNeighbourWhite:8,maxLocalFraction:.25},
      summary:summarize(samples,windowAt),samples,
      ...(state.traceLevel===4 && {diagnostic:'wake633-trail-level4',crops:trailCrops.map(encodeCrop)})};
    window.dispatchEvent(new CustomEvent('wake633capture',{detail:state.result}));
  }

  function count(data, region, whiteRegion) {
    const [x0,y0,x1,y1]=region.map((n,i)=>Math.round(n*(i%2 ? image.height : image.width)));
    let white=0, cyan=0, opaque=0, light=0;
    for (let y=y0; y<y1; y++) for (let x=x0; x<x1; x++) {
      const i=4*(y*image.width+x);
      const r=data[i],g=data[i+1],b=data[i+2],lo=Math.min(r,g,b);
      opaque+=Number(data[i+3]===255);
      light+=g;
      if (whiteRegion && lo>=150 && Math.max(r,g,b)-lo<=55) white++;
      if (whiteRegion && g>=130 && b>=125 && g-r>=24 && b-r>=20) cyan++;
    }
    const size=(x1-x0)*(y1-y0);
    return {white,cyan,opaque:opaque/size,light:light/size};
  }

  const [x0,y0,x1,y1]=wake.map((n,i)=>Math.round(n*(i%2 ? image.height : image.width)));
  const cropWidth=x1-x0,cropHeight=y1-y0;
  function rememberCrop(pixels) {
    const cropped=new Uint8ClampedArray(cropWidth*cropHeight*4);
    for(let y=0;y<cropHeight;y++) {
      const start=4*((y+y0)*image.width+x0);
      cropped.set(pixels.subarray(start,start+cropWidth*4),y*cropWidth*4);
    }
    recentCrops.push(cropped);
    if (recentCrops.length>5) recentCrops.shift();
    if (recentCrops.length<5 || trailCrops.length>=5) return;
    const center=samples.length-3, miss=windowAt(samples,center)?.miss;
    if (trailCrops.length===0 || miss) trailCrops.push({frame:center,kind:miss?'miss':'reference',
      submits:samples.slice(center-1,center+2).map(row=>row.trail.submit),pixels:recentCrops.slice(1,4)});
  }
  function encodeCrop({frame,kind,submits,pixels}) {
    const sheet=document.createElement('canvas');
    sheet.width=3*cropWidth; sheet.height=cropHeight;
    const ctx=sheet.getContext('2d');
    pixels.forEach((rgba,i)=>ctx.putImageData(new ImageData(rgba,cropWidth,cropHeight),i*cropWidth,0));
    return {frame,kind,submits,png:sheet.toDataURL('image/png')};
  }

  function observe(seconds,quality,elapsed,drew,trail) {
    previous?.(seconds,quality,elapsed,drew);
    if (!root.matches('[data-boot=ready][data-scene-presented][data-underway]') || document.hidden) return;
    const now=performance.now();
    readyAt??=now;
    active+=1000*seconds;
    if (!drew || now-readyAt<2000) return;
    canvas??=document.getElementById('c');
    backend??=window.LoneSailCover?.preparedGraphics()?.api;
    if (!canvas || !['webgpu','webgl2'].includes(backend) || !image2d) return finish('capture-unavailable');
    const aspect=canvas.clientWidth/canvas.clientHeight;
    if (!(aspect>=.43 && aspect<=.64)) return finish('camera-layout-unsupported');
    firstAt??=now;
    const trace=state.traceLevel===4;
    if (trace && (quality!==4 || !trail?.ocean)) return finish('trail-trace-mismatch');
    try {
      image2d.clearRect(0,0,image.width,image.height);
      image2d.drawImage(canvas,0,0,image.width,image.height);
      const pixels=image2d.getImageData(0,0,image.width,image.height).data;
      const tail=count(pixels,wake,true), reference=count(pixels,control,false);
      samples.push({at:Math.round(now-firstAt),active:Math.round(active),quality,size:canvas.width+'x'+canvas.height,
        frameMs:Math.round(1000*elapsed),white:tail.white,opaque:+Math.min(tail.opaque,reference.opaque).toFixed(3),
        control:Math.round(reference.light),readMs:Math.round(10*(performance.now()-now))/10,
        ...(trace && {trail,cyan:tail.cyan,bow:count(pixels,bow,true).white})});
      if ([1,100,250,500].includes(samples.length)) window.markDeparture?.('sample'+samples.length);
      if (trace && trailCrops.length<5) rememberCrop(pixels);
    } catch (error) {
      console.error('wake633 canvas capture:',error);
      finish('read-failed');
    }
    if (now-firstAt>=(trace ? 30000 : 20000)) finish('complete');
  }

  window.recordLonelySailTime=observe;
}

function injectWake633Capture(html) {
  if (!html.includes('</head>')) throw Error('Missing wake633 preview head');
  return html.replace('</head>',()=> '<script>('+installWake633Capture+')('+summarizeWake+','+wakeWindow+');</script></head>');
}

module.exports={injectWake633Capture};
