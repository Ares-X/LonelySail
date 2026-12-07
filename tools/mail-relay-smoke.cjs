// Both routes are surveyed at their full beam. Sail the first restored mail run with the normal tiller and sails.
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
async function main(){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try{
    const touch=!!process.env.RELAY_TOUCH;
    const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1060,height:740},hasTouch:touch});
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','lonelysail.html'))).href+'?test';
    const ready=async page=>{
      await page.waitForFunction(()=>window.GAME && Ledger.loaded && VoyageSurvival.loaded);
      // The test clock owns the first frame. Present the restored voyage before using its cockpit.
      await page.evaluate(()=>GAME.render());
      await page.waitForFunction(()=>document.documentElement.dataset.boot==='ready');
    };
    const office=async(page=p)=>{
      await page.locator('#port-open').click();
      await page.locator('[data-office="mail"]').click();
    };
    const btn=key=>p.locator('[data-relay="'+key+'"]:visible');
    const photo=async name=>{if(process.env.RELAY_PHOTOS){await p.evaluate(()=>GAME.render());await p.screenshot({path:path.join(process.env.RELAY_PHOTOS,(touch?'手机':'')+name+'.jpg')});}};
    await p.goto(url);await ready(p);await office();
    const waiting=await context.newPage();
    waiting.on('pageerror',e=>errors.push(e.message));
    await waiting.goto(url);await ready(waiting);
    assert.equal(await waiting.evaluate(()=>PortOffice.atPort()?.id),'home');
    assert.equal(await btn('start-sound').count(),0,'旧存档还没有修好的邮路');
    await p.evaluate(()=>Ledger.change(d=>{d.offshoreMail={active:null,last:null,log:{mirror:{id:'first',route:'mirror',outcome:'ride',port:'home',bearings:2,pay:42},squall:{id:'second',route:'squall',outcome:'tow',port:'cape',bearings:2,pay:95}}};}));
    const deep=await p.evaluate(()=>Object.keys(MailRelay.lines).map(line=>{
      const l=MailRelay.lines[line], {cycle}=MailRelay.pose(line,0);
      let shallow=-Infinity;
      for(let d=0;d<cycle;d+=2){
        const h=MailRelay.pose(line,d);
        for(const beam of [-12,0,12]){
          const x=h.x+beam*Math.cos(h.heading),z=h.z-beam*Math.sin(h.heading);
          shallow=Math.max(shallow,Islands.chartDepth(x,z));
          if(harbourContact(x,z,Math.sin(h.heading),Math.cos(h.heading),5,2))throw Error(l.name+'贴岸');
        }
      }
      const planner=MailRelay.stopMark({line},1);
      Chart.select(planner);
      return {line,shallow,plan:Chart.pilotage().mode};
    }));
    assert.ok(deep.every(a=>a.shallow<-3 && ['direct','tack'].includes(a.plan)),JSON.stringify(deep));
    await btn('start-sound').click();await p.waitForFunction(()=>!!MailRelay.live);
    await photo('岬南邮班折返点');
    await btn('stop-1').click();assert.equal(await p.evaluate(()=>Chart.target.id),'mail-relay-sound-1');
    await p.locator('#chart .panel-close').click();
    await p.keyboard.press('Escape');await p.locator('#launch').click();
    assert.ok(await p.evaluate(async()=>{try{await MailRelay.act('exchange');return false;}catch{return true;}}),'在远处不能换袋');
    const approach=await p.evaluate(()=>{
      let held='',grounded=false,best=Infinity;const l=MailRelay.lines.sound;
      function steer(next){if(next===held)return;if(held)window.dispatchEvent(new KeyboardEvent('keyup',{code:'Key'+held,key:held.toLowerCase()}));if(next)window.dispatchEvent(new KeyboardEvent('keydown',{code:'Key'+next,key:next.toLowerCase()}));held=next;}
      let f,i=0;
      for(;i<9500;i++){
        f=MailRelay.fix();best=Math.min(f.range,best);if(f.ready)break;
        const spot=MailRelay.pose('sound',MailRelay.track(MailRelay.live).travel+
          l.speed*Math.min(38,6+f.range/3));
        const dx=Globe.dx(spot.x+6*Math.cos(spot.heading)-Weather.absX()),dz=spot.z-6*Math.sin(spot.heading)-Weather.absZ();
        const hd=Math.atan2(dx,dz),err=angWrap(hd-Boat.heading)-Boat.yawRate*2;
        steer(Math.abs(err)<.028?'':err>0?'A':'D');
        const desired=f.range>32?3.6:f.range>17?2.8:1.85;
        Keys.KeyX=Boat.u>desired+.55;
        Keys.KeyW=Boat.area<.97 && Boat.u<desired-.12;
        Keys.KeyS=Boat.area>.2 && Boat.u>desired+.25;
        GAME.step(.1);
        grounded ||=Boat.ground>0;
      }
      steer('');Keys.KeyX=Keys.KeyS=Keys.KeyW=false;MailRelay.hud();GAME.render();
      return {i,ready:f.ready,best,grounded,point:f.range,hd:f.same,u:Boat.u,px:Weather.absX()-DEPARTURE.x,pz:Weather.absZ()-DEPARTURE.z};
    });
    assert.ok(approach.ready&&!approach.grounded,JSON.stringify(approach));
    await photo('并舷交邮');
    if (touch) {
      const hand=await btn('exchange').boundingBox(),tip=await p.locator('#toast').boundingBox();
      assert.ok(hand && hand.width>=44 && hand.height>=44 && hand.y+hand.height<=844);
      if (tip && await p.locator('#toast').isVisible())
        assert.ok(tip.y>=hand.y+hand.height || tip.y+tip.height<hand.y,'地标提示遮住换袋');
    }
    const glance=p.locator('#relay-glance');
    await glance.click();
    assert.equal(await glance.getAttribute('aria-pressed'),'true');
    assert.ok(await p.evaluate(()=>{
      const boat=MailRelay.fix().boat;
      return Math.abs(Cam.tgt[0]-Globe.dx(boat.x-Waves.originX))<.05 && Math.abs(Cam.tgt[2]-(boat.z-Waves.originZ))<.05;
    }),'望邮船必须朝向在动的红角帆');
    await glance.click();
    assert.equal(await glance.getAttribute('aria-pressed'),'false');
    await btn('exchange').click();await p.waitForFunction(()=>MailRelay.job.phase==='back');
    await p.evaluate(()=>{for(let n=0;n<7;n++)GAME.step(.1);GAME.render();});
    await photo('邮袋过舷');
    const money=await p.evaluate(()=>Ledger.state.coins);
    const bag=await p.evaluate(()=>({id:MailRelay.job.id,owner:MailRelay.job.owner,x:Weather.absX(),z:Weather.absZ()}));
    // The crew that stayed in port can mark the bag but cannot claim it remotely.
    await waiting.waitForFunction(id=>MailRelay.job?.id===id && MailRelay.job.phase==='back',bag.id);
    await office(waiting);
    assert.ok(await waiting.evaluate(()=>courseTo(MailRelay.job).range>40));
    assert.ok(await waiting.locator('[data-relay=resume]:visible').isDisabled());
    const refused=await waiting.evaluate(async()=>{
      try {await MailRelay.act('resume');} catch(error){return {reason:error.message,owner:MailRelay.job.owner};}
    });
    assert.match(refused.reason,/四十米/);
    assert.equal(refused.owner,bag.owner);
    await waiting.locator('[data-relay=mark]:visible').click();
    assert.equal(await waiting.evaluate(()=>Chart.target.id),'relay-pickup');
    await waiting.close();

    // Reload restores this hull at sea. Custody still requires an explicit handover.
    await p.reload();await ready(p);await office();
    const resumed=await p.evaluate(()=>({id:MailRelay.job.id,owner:MailRelay.job.owner,claimed:!!MailRelay.live,
      session:Freight.owner,range:courseTo(MailRelay.job).range,x:Weather.absX(),z:Weather.absZ()}));
    assert.equal(resumed.id,bag.id);assert.equal(resumed.owner,bag.owner);
    assert.notEqual(resumed.session,bag.owner);assert.equal(resumed.claimed,false);
    assert.ok(resumed.range<=40 && Math.hypot(resumed.x-bag.x,resumed.z-bag.z)<1,JSON.stringify(resumed));
    assert.ok(await btn('resume').isEnabled());
    await btn('resume').click();await p.waitForFunction(()=>!!MailRelay.live);
    assert.deepEqual(await p.evaluate(()=>[MailRelay.live.id,MailRelay.live.owner,Weather.absX(),Weather.absZ()]),
      [bag.id,resumed.session,resumed.x,resumed.z]);
    await btn('mark').click();
    await p.evaluate(()=>{Boat.area=.13;}); // A short sail is enough for the exchange.
    await p.locator('#passage-start').click();
    assert.ok(await p.evaluate(()=>PassagePilot.sail>.8),'引水回收件港时应重新升帆');
    const ret=await p.evaluate(()=>{
      let grounded=false;
      for(let i=0;i<18000&&PortOffice.atPort()?.id!=='cape';i++){GAME.step(.12);grounded ||=Boat.ground>0;if(!PassagePilot.target)break;}
      MailRelay.hud();return {port:PortOffice.atPort()?.id,grounded,nav:Chart.pilotage().mode,x:Weather.absX()-DEPARTURE.x,z:Weather.absZ()-DEPARTURE.z};
    });
    assert.equal(ret.port,'cape',JSON.stringify(ret));assert.ok(!ret.grounded);
    await office();
    await p.evaluate(async()=>{MailRelay.checkpoint();await VoyageSurvival.checkpoint(true);});
    await p.waitForFunction(()=>!MailRelay.saving && courseTo(MailRelay.job).range<1);
    // A second session comes alongside the recorded bag and assumes responsibility for it.
    // The old captain's open counter cannot settle that same id even at the correct berth.
    const peer=await context.newPage();peer.on('pageerror',e=>errors.push(e.message));await peer.goto(url);
    await ready(peer);
    assert.ok(await peer.evaluate(()=>PortOffice.atPort()?.id==='cape' && courseTo(MailRelay.job).range<=40));
    await office(peer);
    await peer.locator('[data-relay=resume]:visible').click();await peer.waitForFunction(()=>!!MailRelay.live);
    assert.ok(await p.evaluate(async()=>{try{await MailRelay.act('deliver');return false;}catch{return true;}}));
    // A queued duplicate from the live tab must also lose the race to the visible handover.
    await peer.locator('#port-office').evaluate(panel=>panel.addEventListener('click',()=>{
      queueMicrotask(()=>{window.duplicatePost=MailRelay.act('deliver').then(()=>false,()=>true);});
    },{once:true}));
    await peer.locator('[data-relay=deliver]').click();await peer.waitForFunction(()=>!MailRelay.job);
    assert.ok(await peer.evaluate(()=>window.duplicatePost));
    const settled=await peer.evaluate(()=>({coins:Ledger.state.coins,done:Ledger.state.mailRelay.done.sound,reply:Ledger.state.mailRelay.last.reply}));
    assert.equal(settled.coins-money,38);assert.equal(settled.done,1);
    await peer.locator('[data-relay=start-sound]').click();await peer.waitForFunction(()=>!!MailRelay.live);
    assert.equal(await peer.evaluate(()=>MailRelay.letter(MailRelay.live)[1]),'禾婆婆');
    await peer.locator('[data-relay=cancel]').click();await peer.waitForFunction(()=>!MailRelay.job);
    assert.equal(await peer.evaluate(()=>Ledger.state.coins),settled.coins);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({deep,approach,ret,settled}));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
