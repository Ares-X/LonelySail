/* Replay one hooked specimen with the same time, place, line and run seed.
   The other fishing smoke tests cover cast, selection and the landed log. */
'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT_PATH || 'playwright');
const game=pathToFileURL(path.resolve(process.argv[2] || path.join(__dirname,'..','lone_sail_v2.html')));

async function trial(page,id,play) {
  await page.goto(game.href+'?test&scene=flying-fish');
  await page.locator('#fish-open').click();
  return page.evaluate(({id,play})=>{
    const f=Fishing, dt=1/30;
    Math.random=mulberry32(27);
    Weather.hour=12; Weather.paused=true; Weather.init(OVR.find(p=>p.name==='无风'));
    Waves.setSea(Weather.cur.wind,Weather.cur.swell,Weather.cur.chop,Weather.cur.ripple);
    const species=f.species.find(s=>s.id===id);
    const length={grouper:.60,mahi:1.04,scad:.30,'pacific-saury':.30}[id];
    f.catchFish={species,length,weight:species.mass*length**3,
      bite:{...fishingConditions(),ground:'coast',hour:12,rod:f.rodId,bait:f.baitId,method:f.method}};
    if (id==='grouper' && play!=='deep') {
      // Tangential cast along the submerged rock at the foot of the lighthouse.
      const rock=Islands.landmarks.find(site=>site.id==='charted-lighthouse');
      let z=rock.z;
      while (Islands.chartDepth(rock.x,z)>-2.45 && z-rock.z<rock.R*1.65) z+=.25;
      f.target={x:rock.x,z}; Boat.heading=Math.PI/2-1.42;
      Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,0,0);
      const rail=FishingStation.origin;
      Boat.x+=rock.x-14-rail.x; Boat.z+=z-rail.z;
      Boat.model=M4.trs([Boat.x,Boat.y,Boat.z],Boat.heading,0,0);
    } else f.target=f.castPoint(FishingStation.origin,FishingStation.bearing,14);
    const origin=FishingStation.origin;
    f.angle=Math.atan2(f.target.x-origin.x,f.target.z-origin.z);
    f.distance=Math.hypot(f.target.x-origin.x,f.target.z-origin.z);
    const bed=Islands.chartDepth(f.target.x,f.target.z);
    f.floatDepth=id==='grouper'?Math.min(-bed-.2,2):.7;
    f.transition('bite',''); f.setHook();
    const cover=f.cover?{...f.cover}:null, start={...f.target};
    const key=(code,value,down)=>window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',
      {code,key:value,bubbles:true,cancelable:true}));
    const cues=new Set(); let selected=0,elapsed=0,peakHold=0,peakWear=0,peakSide=0,readAt=null,openedSpool=false;
    const max=play==='deep'?2:32;
    for(let n=0;n<max/dt && f.phase==='fight';n++) {
      const cue=f.fightCue();
      if(cue) cues.add(cue.kind);
      if((cue?.kind==='cover' || cue?.kind==='leap') && readAt===null) readAt=elapsed;
      if(cue?.kind==='return' && play==='gather' && !openedSpool) {
        key('Space',' ',false); openedSpool=true;
      } else if(!f.held && (!openedSpool || f.recoveringSlack)) key('Space',' ',true);
      if(cue?.kind==='cover') {
        const counter=play==='counter' || (play==='recover' && elapsed-readAt>=1);
        const side=cue.side*(counter?-1:1);
        if(side!==selected) {
          if(selected) key(selected<0?'KeyA':'KeyD',selected<0?'a':'d',false);
          key(side<0?'KeyA':'KeyD',side<0?'a':'d',true);
          selected=side;
        }
      }
      if(id==='mahi' && n===0) key('ArrowUp','ArrowUp',true);
      if(id==='mahi' && readAt!==null && (play==='lower' || (play==='recover' && elapsed-readAt>=1)))
        key('ArrowDown','ArrowDown',true);
      GAME.step(dt); elapsed+=dt;
      peakSide=Math.max(peakSide,Math.abs(f.sidePressure)); peakHold=Math.max(peakHold,f.reefHold); peakWear=Math.max(peakWear,f.hookWear);
    }
    GAME.render();
    return {id,play,phase:f.phase,message:f.message,response:f.fightResponse,
      note:f.voyageLog[id]?.heaviest?.response,book:f.records[id]?.heaviest?.response,elapsed,peakHold,peakWear,peakSide,
      cues:[...cues],bed,cover:cover && Math.hypot(cover.x-start.x,cover.z-start.z),
      webgl:document.querySelector('#c').getContext('webgl2').getError()};
  },{id,play});
}

async function main(){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || 'chrome',headless:true,
    args:process.platform==='darwin'?['--use-angle=metal']:[]});
  try {
    const page=await browser.newPage({viewport:{width:920,height:620}}),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const tests=[['grouper','follow'],['grouper','counter'],['grouper','recover'],['grouper','deep'],['mahi','high'],['mahi','lower'],['mahi','recover'],['scad','reel'],['scad','gather'],['pacific-saury','reel']];
    const outcomes=[];
    for(const [id,play] of tests) outcomes.push(await trial(page,id,play));
    const [follow,counter,recoveredReef,deep,high,lower,recoveredJump,shoal,gathered,glide]=outcomes;
    console.log(JSON.stringify(outcomes,null,2));
    assert.ok(follow.bed < -.5 && follow.cover>2 && follow.cover<5 && counter.cover===follow.cover);
    assert.ok(follow.peakSide>.70 && counter.peakSide>.70,'侧牵输入通过键盘平滑生效');
    assert.ok(follow.phase==='lost' && follow.message.includes('礁') && counter.phase==='landed' && counter.response==='clear-cover','同一礁坡可将鱼带回开水');
    assert.ok(recoveredReef.phase==='landed' && recoveredReef.peakHold>counter.peakHold,'读出礁坡约一秒后再侧牵，仍来得及解围');
    assert.ok(counter.peakHold<follow.peakHold && deep.cover===null && !deep.cues.includes('cover'));
    assert.ok(high.phase==='lost' && high.message.includes('跃') && lower.phase==='landed' && lower.response==='low-jump','跃水随鱼降竿可保住鱼');
    assert.ok(lower.peakWear<high.peakWear);
    assert.ok(recoveredJump.phase==='landed' && recoveredJump.peakWear>lower.peakWear,'读到冲出水面约一秒时落竿可救鱼，已有钩伤仍然存在');
    assert.ok(shoal.phase==='landed' && glide.phase==='landed' && shoal.cues.includes('return') && !glide.cues.includes('return'));
    assert.ok(glide.elapsed>shoal.elapsed+1,'小群鱼与长身表层鱼的搏斗节奏有差异');
    assert.ok(gathered.phase==='landed' && gathered.response==='gather-slack','收回迎船游回时松出的钓线');
    assert.equal(counter.book,counter.response); assert.equal(lower.book,lower.response); assert.equal(gathered.note,gathered.response);
    assert.ok(outcomes.every(r=>r.webgl===0)); assert.deepEqual(errors,[]);
  } finally {await browser.close();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
