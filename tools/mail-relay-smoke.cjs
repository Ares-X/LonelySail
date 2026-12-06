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
    const context=await browser.newContext({viewport:{width:1060,height:740}});
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    const url=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'..','lone_sail_v2.html'))).href+'?test';
    const load=async()=>{await p.goto(url);await p.evaluate(()=>Ledger.ready.then(()=>true));};
    const office=async()=>{
      await p.locator('#port-open').click();
      await p.locator('[data-office="mail"]').click();
    };
    const btn=key=>p.locator('[data-relay="'+key+'"]:visible');
    const photo=async name=>{if(process.env.RELAY_PHOTOS){await p.evaluate(()=>GAME.render());await p.screenshot({path:path.join(process.env.RELAY_PHOTOS,name+'.jpg')});}};
    await load();await office();
    assert.equal(await btn('start-sound').count(),0,'旧存档还没有修好的邮路');
    await p.evaluate(()=>Ledger.change(d=>{d.offshoreMail={active:null,last:null,log:{mirror:{outcome:'ride'},squall:{outcome:'tow'}}};}));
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
    await btn('exchange').click();await p.waitForFunction(()=>MailRelay.job.phase==='back');
    await p.evaluate(()=>{for(let n=0;n<7;n++)GAME.step(.1);GAME.render();});
    await photo('邮袋过舷');
    const money=await p.evaluate(()=>Ledger.state.coins);
    await load();await office();
    assert.ok(await btn('resume').isDisabled(),'船不在邮袋上次的位置');
    await btn('mark').click();assert.equal(await p.evaluate(()=>Chart.target.id),'relay-pickup');
    // Take the new session back to the location in the account. The resume action
    // must leave the hull where the player brought it, even when the origin was rebased.
    await p.locator('#chart .panel-close').click();
    await p.evaluate(()=>{const j=MailRelay.job;Boat.x=Globe.dx(j.x-Waves.originX);Boat.z=j.z-Waves.originZ;PortOffice.refresh();});
    await btn('resume').click();await p.waitForFunction(()=>!!MailRelay.live);
    await btn('mark').click();await p.locator('#passage-start').click();
    const ret=await p.evaluate(()=>{
      let grounded=false;
      for(let i=0;i<18000&&PortOffice.atPort()?.id!=='cape';i++){GAME.step(.12);grounded ||=Boat.ground>0;if(!PassagePilot.target)break;}
      MailRelay.hud();return {port:PortOffice.atPort()?.id,grounded,nav:Chart.pilotage().mode,x:Weather.absX()-DEPARTURE.x,z:Weather.absZ()-DEPARTURE.z};
    });
    assert.equal(ret.port,'cape',JSON.stringify(ret));assert.ok(!ret.grounded);
    await office();await btn('deliver').click();await p.waitForFunction(()=>!MailRelay.job);
    const settled=await p.evaluate(()=>({coins:Ledger.state.coins,done:Ledger.state.mailRelay.done.sound,reply:Ledger.state.mailRelay.last.reply}));
    assert.equal(settled.coins-money,38);assert.equal(settled.done,1);
    await btn('start-sound').click();await p.waitForFunction(()=>!!MailRelay.live);
    assert.equal(await p.evaluate(()=>MailRelay.letter(MailRelay.live)[1]),'禾婆婆');
    await btn('cancel').click();await p.waitForFunction(()=>!MailRelay.job);
    assert.equal(await p.evaluate(()=>Ledger.state.coins),settled.coins);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({deep,approach,ret,settled}));
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
