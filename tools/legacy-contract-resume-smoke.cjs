'use strict';

const assert = require('node:assert/strict');
const {withContractGame} = require('./contract-game.cjs');

async function check(page) {
  const result=await page.evaluate(async()=>{
    const {Ledger,Freight,Boat,Weather,UI,FLEET,FogVoyage,OffshoreMail,VoyageSurvival}=sailQA;
    const snapshot=(ship,x,z)=>({ship,x,z,heading:.6,u:.2,v:0,area:.5,sheet:.8,autoTrim:true,hour:8,hourTgt:null});
    const fog={id:'fog',owner:'old-a',rest:true,seq:7,stage:'out',atSea:5,boat:snapshot('junk',-275532,54246),
      crew:{x:2,z:3,speed:0,heading:.5},log:{player:[],follower:[],mark:null}};
    const mail={id:'mail',owner:'old-b',rest:true,seq:2,stage:'search',route:'mirror',boat:snapshot('sloop',-274972,54816)};
    const original=structuredClone(Ledger.state);
    original.coins=231;
    Object.assign(original.fleet.owned,{junk:true});
    original.shipyard.junk={name:'丹霞',dye:'indigo'};
    original.fogVoyage.active=fog;
    original.offshoreMail.active=mail;
    const account=()=>new Promise((resolve,reject)=>{
      const req=Ledger.db.transaction('accounts').objectStore('accounts').get('captain');
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
    });
    // A concurrent write is durable before another tab receives its change event.
    // Use that same gap to exercise stale ownership and the real IDB transaction abort.
    const store=value=>new Promise((resolve,reject)=>{
      const tx=Ledger.db.transaction('accounts','readwrite');
      tx.objectStore('accounts').put(value,'captain');
      tx.oncomplete=resolve; tx.onabort=()=>reject(tx.error);
    });
    const reset=async()=>{
      const fresh=structuredClone(original);
      await store(fresh); Ledger.state=fresh;
      UI.board(FLEET.find(hull=>hull.id==='sloop'));
      Object.assign(VoyageSurvival,{loaded:true,phase:'aboard',epoch:0,flood:0,swimmer:null});
      FogVoyage.trip=OffshoreMail.trip=null;
    };
    const rejection=async action=>{
      try {await action();return null;} catch(error) {return error.message;}
    };
    const pose=()=>[Boat.ship.id,Weather.absX(),Weather.absZ(),VoyageSurvival.epoch];
    await reset();
    await FogVoyage.act('resume');
    const first=await account(),firstPose=pose();
    const occupied=await rejection(()=>OffshoreMail.resume());
    const afterRejected=await account();
    VoyageSurvival.flood=.24;
    await FogVoyage.act('rest');
    const resting=(await account()).fogVoyage.active;
    await OffshoreMail.resume();
    const second=await account(),secondPose=pose(),flood=VoyageSurvival.flood;
    const failures=[];
    for(const [mutate,resume] of [
      [d=>d.fogVoyage.active.owner='other-tab',()=>FogVoyage.act('resume')],
      [d=>d.offshoreMail.active.seq++,()=>OffshoreMail.resume()],
      [d=>delete d.fleet.owned.junk,()=>FogVoyage.act('resume')],
      [d=>d.offshoreMail.active.boat.x=NaN,()=>OffshoreMail.resume()],
      [d=>d.fishMarket.hold.sardine={count:1,value:10,kg:10000},()=>FogVoyage.act('resume')],
      [d=>d.navigation.position={...VoyageSurvival.position(),swimmer:{id:'rescue',x:0,z:0,heading:0,seconds:0}},()=>OffshoreMail.resume()]
    ]) {
      await reset();
      const concurrent=await account(); mutate(concurrent); await store(concurrent);
      const reason=await rejection(resume), after=await account();
      failures.push({reason,concurrent,after,epoch:VoyageSurvival.epoch,ship:Boat.ship.id});
    }
    return {original,owner:Freight.owner,first,firstPose,occupied,afterRejected,resting,second,secondPose,flood,failures};
  });
  const {original,owner,first,second,resting}=result;
  assert.equal(first.fleet.active,'junk');
  assert.equal(first.fogVoyage.active.owner,owner);
  assert.equal(first.fogVoyage.active.seq,8);
  assert.deepEqual(first.offshoreMail.active,original.offshoreMail.active);
  assert.deepEqual(result.firstPose,['junk',-275532,54246,1]);
  assert.match(result.occupied,/当前的运单/);
  assert.deepEqual(result.afterRejected,first);
  assert.equal(resting.boat.flood,.24);
  assert.equal(second.offshoreMail.active.seq,3);
  assert.equal(second.offshoreMail.active.owner,owner);
  assert.equal(second.navigation.position.ship,'sloop');
  assert.deepEqual(result.secondPose,['sloop',-274972,54816,2]);
  assert.equal(result.flood,0);
  assert.deepEqual(second.fogVoyage.active,resting);
  assert.equal(second.coins,original.coins);
  assert.deepEqual(second.fleet.owned,original.fleet.owned);
  assert.deepEqual(second.shipyard,original.shipyard);
  const expected=[/另一处更新/,/另一处更新/,/原船不在船队/,/完整的船位/,/超过原船载重/,/先回到船上/];
  for(const [index,failure] of result.failures.entries()) {
    assert.match(failure.reason,expected[index]);
    assert.deepEqual(failure.after,failure.concurrent);
    assert.equal(failure.epoch,0);
    assert.equal(failure.ship,'sloop');
  }
}
withContractGame(check)
  .then(()=>console.log('旧航簿与邮艇分别续接原船；占用、过期、未拥有、坏船位与超载均完整回滚。'))
  .catch(error=>{console.error(error);process.exitCode=1;});
