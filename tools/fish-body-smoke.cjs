// Controlled strike fixture. Fishing's ordinary cast, take and landing are
// covered separately by fishing-smoke. Here the actual renderer owns the lips.
'use strict';
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');
const {sampleFishSubmissions} = require('./qa-readback.cjs');
const {qaGamePath} = require('./qa-build.cjs');

const cases = [
  ['european-plaice', .56, 'worm'], ['japanese-flounder', .69, 'shrimp'],
  ['black-bream', .47, 'shrimp'], ['sand-whiting', .30, 'worm'],
  ['cutlassfish', 1.12, 'shrimp'], ['sardine', .26, 'shrimp'], ['grouper', .58, 'shrimp'],
  ['spear-goby', .25, 'worm',true], ['swordfish',1.46,'squid',true], ['european-conger',.52,'worm',true]
];

function strike([id,length,bait]) {
  const {Fishing:f, FishingStation:station, fishingConditions} = sailQA;
  const species = f.species.find(s => s.id === id);
  f.baitId = bait;
  f.catchFish = {species,length,weight:species.mass*length**3,visualSeed:171612,
    bite:{...fishingConditions(),ground:Object.keys(species.grounds)[0],rod:f.rodId,bait,method:f.method}};
  f.target = f.castPoint(station.origin,station.bearing,9);
  f.angle = station.bearing;
  f.distance = 9;
  f.transition('bite','');
  f.actionDown();
  f.actionUp(true);
}

function lipAtDraw({frame,stock}) {
  const {Fishing:f, FishingVisual:visual, M4} = sailQA;
  if (f.phase !== 'fight') throw Error(f.phase);
  const caught = f.catchFish, moving = visual.whitingFrame;
  const {mouth,count} = moving?.fish === caught
    ? {mouth:moving.model.mouth,count:moving.mesh.count} : visual.fish(caught.species,!stock);
  const slot = mouth.vertices.length === 1 ? 0 : caught.visualMouthSlot;
  const start = 3 * mouth.vertices[slot], lip = mouth.positions.slice(start,start+3);
  const submitted = frame.fish.find(row => !row.mirror);
  if (submitted.count !== count) throw Error('A different body reached the renderer');
  return M4.xform(submitted.model, lip);
}

async function main() {
  const url = pathToFileURL(process.argv[2] || qaGamePath());
  const browser = await launchBrowser(), errors = [];
  try {
    for (const specimen of cases) {
      const page = await browser.newPage({viewport:{width:1024,height:576}});
      page.on('pageerror',error => errors.push(error.message));
      try {
        await page.goto(url.href+'?test&scene=01&seed=7');
        await waitForVoyageFrame(page);
        await page.locator('#fish-open').click();
        if(specimen===cases[0]){
          // Stock models include compressed discs, eels and long bills. The
          // selected lip must stay in the rigid section after normalisation.
          const unbound = await page.evaluate(() => sailQA.Fishing.species.filter(species => {
            const {p,mouthVertices} = sailQA.FishingVisual.buildFish(species);
            return !mouthVertices?.length || mouthVertices.some(i=>!(p[3*i+2] >= (species.shape==='eel' ? .4 : .26)));
          }).map(s=>s.id));
          assert.deepEqual(unbound,[]);
        }
        await page.evaluate(strike,specimen);
        let maxGap = 0, mirrors = 0;
        for (const steps of [1, 18, 32]) {
          await page.evaluate(n => { for (let i=0;i<n;i++) sailQA.step(1/30); },steps);
          const frame = await page.evaluate(sampleFishSubmissions);
          const main = frame.fish.find(row => !row.mirror);
          assert.ok(main && main.count > 0, specimen[0]);
          const lip = await page.evaluate(lipAtDraw,{frame,stock:specimen[3]});
          for (const submission of frame.fish) {
            assert.deepEqual(submission.model,main.model);
            assert.deepEqual(submission.pose,main.pose);
            assert.equal(submission.count,main.count);
            if (submission.mirror) mirrors++;
            const ends = frame.lines.filter(row => row.mirror === submission.mirror);
            const gap = Math.min(...ends.map(({end}) => Math.hypot(...end.map((v,j) => v-lip[j]))));
            assert.ok(gap < .00001, specimen[0]+' disconnected by '+gap+' m');
            maxGap = Math.max(maxGap,gap);
          }
        }
        assert.ok(mirrors>0, specimen[0]+' missing reflection');
        console.log(JSON.stringify({id:specimen[0],maxGap,mirrors}));
      } finally { await page.close(); }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
