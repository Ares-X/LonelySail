'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');

// The crew's sail handling when the rudder has too little flow to steer.
async function crew(){
  const {crewSheets}=await import('../src/vessels/crew-sheets.js');
  const {FLEET_SPECS}=await import('../src/vessels/fleet-catalog.js');
  const ship=id=>FLEET_SPECS.find(s=>s.id===id);
  const boat=(id,u=0)=>({ship:ship(id),u,waterFlow:[0,0,0,0,0,0],aback:0});
  return {crewSheets,boat};
}

test('stopped head to wind with the helm over, the crew backs the sail to turn the bow the asked way',async()=>{
  const {crewSheets,boat}=await crew();
  for(const id of ['sloop','junk','corsair','black-pearl']){
    const b=boat(id);
    for(const steer of [1,-1]){
      const r=crewSheets(b,.1,steer);
      assert.equal(b.aback,1,id);
      assert.equal(r.turn,steer,id);
      assert.equal(r.letRun,1,id);
    }
  }
});

test('going astern the helm turns the bow the other way, and the crew backs for that turn',async()=>{
  const {crewSheets,boat}=await crew();
  const b=boat('sloop',-.5);
  assert.equal(crewSheets(b,.2,1).turn,-1);
  assert.equal(b.aback,1);
});

test('the crew holds the sail aback until the bow lies off the wind, then sheets in',async()=>{
  const {crewSheets,boat}=await crew();
  const b=boat('junk');
  crewSheets(b,.3,1);
  // Between the no-go angle and release the latch holds; no flapping at the edge.
  assert.equal(crewSheets(b,.7,1).letRun,1);
  assert.equal(b.aback,1);
  const drawing=crewSheets(b,.85,1);
  assert.equal(b.aback,0);
  assert.equal(drawing.letRun,0);
  // Luffing back toward the edge does not throw the sail aback again.
  crewSheets(b,.7,1);
  assert.equal(b.aback,0);
});

test('with way on, or without helm, the sail stays on its leeward side',async()=>{
  const {crewSheets,boat}=await crew();
  const moving=boat('sloop',1.5);
  assert.ok(crewSheets(moving,.3,1).letRun<.01);
  assert.equal(moving.aback,0);
  const idle=boat('sloop');
  crewSheets(idle,.1,0);
  assert.equal(idle.aback,0);
  // A close-hauled boat under way keeps its ordinary trim.
  assert.equal(crewSheets(boat('sloop',1.9),.68,1).letRun,0);
});

test('a passing wave at the rudder does not back a drawing square sail',async()=>{
  const {crewSheets,boat}=await crew();
  for (const id of ['corsair','black-pearl']) {
    const b=boat(id,1.5);
    b.waterFlow[5]=1.6;
    assert.equal(crewSheets(b,.83,1).letRun,0,id);
    assert.equal(b.aback,0,id);
    b.u=-.4;
    crewSheets(b,.3,1);
    assert.equal(crewSheets(b,.83,1).letRun,1,id);
    assert.equal(b.aback,1,id);
  }
});

test('the pilot accounts for apparent wind and distance gained on the mark',async()=>{
  const {beatAngle}=await import('../src/navigation/beat.js');
  const {boat}=await crew();
  const night=boat('corsair').ship, pearl=boat('black-pearl').ship;
  // The faster frigate brings her wind further forward in the same breeze.
  assert.ok(beatAngle(pearl,4,0,0)>beatAngle(night,4,0,0));
  assert.ok(beatAngle(pearl,4,0,0)>beatAngle(pearl,15,0,0));
  assert.ok(beatAngle(night,4,.8,0)>beatAngle(night,4,0,0));
  assert.equal(beatAngle(night,4,.8,0),beatAngle(night,4,-.8,0));
});
