const launchBrowser = opts => require('playwright-core').chromium.launch({channel:'chrome',...opts});
const {pathToFileURL}=require('node:url'),fs=require('node:fs'),assert=require('node:assert/strict');
(async()=>{
 const b=await launchBrowser({args:['--disable-gpu']});
 try{
  fs.mkdirSync('qa',{recursive:true});
  const p=await b.newPage({offline:true,viewport:{width:1100,height:880}});
  const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,150)));
  await p.goto(pathToFileURL(process.cwd()+'/Amos-Study.html').href);
  await p.waitForFunction(()=>document.querySelector('#frame').textContent.length>1,null,{timeout:4000});
  const snap=name=>p.screenshot({path:'qa/'+name+'.jpg',quality:94});
  const repr=id=>p.locator(id).evaluate(el=>el.toDataURL().length);
  await snap('study');
  // Fixed window in the aligned original, away from the cabin and hair.
  const sample=id=>p.locator(id).evaluate(el=>{
    const data=el.getContext('2d').getImageData(0,0,520,520).data,out=[];
    for(let y=0;y<260;y++)for(let x=0;x<260;x++){
      if(((x-122)/45)**2+((y-137)/67)**2>1)continue;
      for(let c=0;c<3;c++){
        const i=4*(1040*y+2*x)+c;
        out.push((data[i]+data[i+4]+data[i+2080]+data[i+2084])*.25);
      }
    }
    return out;
  });
  const ref=await sample('#left'),live=await sample('#pose');
  const mae=values=>values.reduce((sum,v,i)=>sum+Math.abs(v-ref[i]),0)/ref.length;
  const before=await repr('#left'),face=await repr('#pose');
  await p.click('#old');
  const old=await sample('#left');
  console.log('review crop pixels / RGB MAE previous and live',ref.length/3,mae(old),mae(live));
  assert.ok(mae(live)<mae(old));
  assert.notEqual(await repr('#left'),before);await p.click('#old');assert.equal(await repr('#left'),before);
  await p.click('#clay');assert.notEqual(await repr('#pose'),face);await snap('shape');await p.click('#clay');
  for(const id of ['#yaw','#pitch','#eyes','#lids']){
   await p.locator(id).press('End');assert.notEqual(await repr('#pose'),face);await p.click('#hold');assert.equal(await repr('#pose'),face);
  }
  const seen=new Set();
  for(const id of ['calm','avert','tired']){
   await p.click('#'+id);seen.add(await repr('#pose'));
  }
  assert.equal(seen.size,3);assert.ok(+await p.inputValue('#lids')>=35);
  await p.click('#hold');
  await p.click('#blink');await p.waitForFunction(()=>+document.querySelector('#lids').value>10);
  await p.click('#hold');await p.click('#play');
  await p.waitForFunction(()=>document.querySelector('#play').textContent==='播放转身',null,{timeout:6500});
  console.log('end yaw',await p.inputValue('#yaw'));assert.ok(+await p.inputValue('#yaw')>55);await snap('side');
  await p.setViewportSize({width:390,height:844});await p.click('#hold');await snap('mobile');
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.deepEqual(errors,[]);
  console.log('study passed');
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,320));process.exitCode=1});
