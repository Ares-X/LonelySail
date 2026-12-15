// End-to-end Gate-1 smoke for #206 ship provisions:
// 1) Harbour provisions shop UI (desktop 1280x720 + mobile 390x844, >=44px buy targets).
// 2) Buying repairKit (18c/8kg) and firestarter (8c/5kg) updates coins, inventory, and Freight.cargoKg.
// 3) Slot cap (sloop=4), overweight rejection (Shipyard.canLoad), and ship-switch guard.
// 4) Two-tab concurrent purchase of the last slot (exactly 1 succeeds, 1 fails).
// 5) At-sea repair kit: rejected >1.5 m/s, interrupted if accelerating, succeeds in 8s (+22% capped at 75%), stops ongoing flooding even below floodThreshold.
// 6) Rainy camp fire: fails without firestarter, succeeds and consumes 1 firestarter in rain; dry weather needs none.
// 7) Camp roast packed to boat (#camp-pack): respects galley reservation, allows full-hold conversion (net 0 kg delta), enforces 3-meal cap, eatMeal consumes 1.
// 8) Old-save migration via real IndexedDB reload.
// 9) Shipwreck single-transaction settlement clears repairKit, firestarter, and meals alongside cargo/fish.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const {launchBrowser} = require('./browser.cjs');
const {qaGamePath} = require('./qa-build.cjs');
const {waitForVoyageFrame} = require('./game-ready.cjs');

const url = pathToFileURL(path.resolve(process.argv[2] || qaGamePath())).href;
const shotDir = process.env.PROVISIONS_SHOT_DIR || '';

async function bootAtPort(page, query = '?test') {
  await page.goto(url + query);
  await waitForVoyageFrame(page);
  await page.waitForFunction(() => window.sailQA?.Ledger?.loaded);
}

async function openProvisionsTab(page) {
  await page.locator('#port-open').click();
  await page.locator('#port-office').waitFor({state: 'visible'});
  await page.locator('button[data-office="tackle"]').click();
  await page.locator('.provisions-shop').waitFor({state: 'visible'});
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(a => a.finished)));
}

async function assertBuyButtonTouchTargets(page, label) {
  const sizes = await page.evaluate(() => Array.from(document.querySelectorAll('.provisions-buy'), b => {
    const r = b.getBoundingClientRect();
    return {id: b.id, width: r.width, height: r.height};
  }));
  assert.ok(sizes.length >= 2, `${label}: expected >=2 provisions buttons`);
  for (const s of sizes) {
    assert.ok(s.width >= 44 && s.height >= 44, `${label}: ${s.id} too small (${s.width}x${s.height})`);
  }
}

async function main() {
  const browser = await launchBrowser();
  const errors = [];
  const attachErrorWatch = page => {
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  };

  try {
    // --- Context 1: Desktop (1280x720) shop, buy, slot/weight limits, ship switch, two-tab concurrency, repair, rain fire, wreck ---
    const context = await browser.newContext({viewport: {width: 1280, height: 720}});
    const page = await context.newPage();
    attachErrorWatch(page);

    await bootAtPort(page, '?test');
    // Seed enough coins for testing provisions shop and ship ownership.
    await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => {
        draft.coins = 500;
        draft.fleet.owned.corsair = true;
      });
    });

    // 1) Open port office -> provisions & tackle tab, verify >=44px touch targets and capture desktop screenshot.
    await openProvisionsTab(page);
    await assertBuyButtonTouchTargets(page, 'desktop-1280x720');
    if (shotDir) {
      fs.mkdirSync(shotDir, {recursive: true});
      await page.screenshot({path: path.join(shotDir, 'provisions-desktop-1280x720.png')});
    }

    // 2) Buy repairKit (18c, 8kg) and firestarter (8c, 5kg) through UI buttons; check coins & Freight.cargoKg.
    const beforeCargoKg = await page.evaluate(() => sailQA.Freight.cargoKg);
    await page.locator('#provision-buy-repairKit').click();
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.repairKit === 1);
    const afterKit = await page.evaluate(() => ({
      coins: sailQA.Ledger.state.coins,
      cargoKg: sailQA.Freight.cargoKg,
    }));
    assert.equal(afterKit.coins, 482);
    assert.equal(+(afterKit.cargoKg - beforeCargoKg).toFixed(2), 8);

    await page.locator('#provision-buy-firestarter').click();
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.firestarter === 1);
    const afterFire = await page.evaluate(() => ({
      coins: sailQA.Ledger.state.coins,
      cargoKg: sailQA.Freight.cargoKg,
    }));
    assert.equal(afterFire.coins, 474);
    assert.equal(+(afterFire.cargoKg - beforeCargoKg).toFixed(2), 13);

    // 3) Slot cap on sloop (4 slots): buy 2 more firestarters -> 4/4 full, 5th rejected.
    await page.locator('#provision-buy-firestarter').click();
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.firestarter === 2);
    await page.locator('#provision-buy-firestarter').click();
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.firestarter === 3);
    assert.equal(await page.locator('#provision-buy-repairKit').isDisabled(), true);
    const fifthErr = await page.evaluate(async () => {
      try { await sailQA.Provisions.buy('repairKit', 'home'); return null; }
      catch (err) { return err.message; }
    });
    assert.match(fifthErr || '', /补给格已满/);

    // 3b) Overweight rejection via Shipyard.canLoad & Provisions.buy.
    const overweightErr = await page.evaluate(async () => {
      const cap = sailQA.Boat.ship.capacityKg;
      await sailQA.Ledger.change(draft => {
        draft.provisions = {repairKit: 0, firestarter: 0, meals: []};
        draft.fishMarket.hold.tuna = {count: 1, value: 50, kg: cap - 4};
      });
      const canLoad8 = sailQA.Shipyard.canLoad(sailQA.Boat.ship, 8);
      let msg = null;
      try { await sailQA.Provisions.buy('repairKit', 'home'); }
      catch (err) { msg = err.message; }
      return {canLoad8, msg};
    });
    assert.equal(overweightErr.canLoad8, false);
    assert.match(overweightErr.msg || '', /装载上限/);

    // 3c) Switching from corsair (8 slots, 5 provisions) down to sloop (4 slots) is blocked.
    const switchBlock = await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => {
        draft.fishMarket.hold = {};
        draft.fleet.active = 'corsair';
        draft.provisions = {repairKit: 3, firestarter: 2, meals: []};
      });
      const sloop = sailQA.FLEET.find(s => s.id === 'sloop');
      return sailQA.Shipyard.berthBlock(sloop);
    });
    assert.match(switchBlock || '', /补给/);

    // 4) Two-tab concurrent purchase of the LAST sloop slot (3/4 -> both buy -> exactly 1 succeeds, 1 fails).
    await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => {
        draft.fleet.active = 'sloop';
        draft.provisions = {repairKit: 2, firestarter: 1, meals: []};
        draft.coins = 500;
      });
    });
    const page2 = await context.newPage();
    attachErrorWatch(page2);
    await bootAtPort(page2, '?test');
    const [res1, res2] = await Promise.all([
      page.evaluate(() => sailQA.Provisions.buy('firestarter', 'home').then(() => ({ok: true}), e => ({ok: false, msg: e.message}))),
      page2.evaluate(() => sailQA.Provisions.buy('firestarter', 'home').then(() => ({ok: true}), e => ({ok: false, msg: e.message}))),
    ]);
    await page2.close();
    const okCount = [res1, res2].filter(r => r.ok).length;
    const failCount = [res1, res2].filter(r => !r.ok).length;
    assert.equal(okCount, 1, `expected exactly 1 tab to win last slot: ${JSON.stringify([res1, res2])}`);
    assert.equal(failCount, 1, `expected exactly 1 tab to lose last slot: ${JSON.stringify([res1, res2])}`);
    const afterTwoTab = await page.evaluate(async () => {
      await sailQA.Ledger.reload();
      const p = sailQA.Ledger.state.provisions;
      return {used: p.repairKit + p.firestarter, firestarter: p.firestarter};
    });
    assert.equal(afterTwoTab.used, 4);
    assert.equal(afterTwoTab.firestarter, 2);

    // 5) At-sea repair kit: speed gate, cancel on speed-up, 8s repair (+22% cap 75%), stops flooding even below floodThreshold.
    await page.keyboard.press('Escape');
    await page.evaluate(async () => {
      sailQA.setSail(true);
      await sailQA.Ledger.change(draft => {
        draft.fleet.active = 'sloop';
        draft.provisions = {repairKit: 3, firestarter: 1, meals: []};
        draft.shipyard.sloop = {...sailQA.Shipyard.fit('sloop', draft.shipyard), condition: 10};
      });
      sailQA.Islands.active = [];
      sailQA.Waves.A.fill(0); sailQA.Waves.Q.fill(0); sailQA.Waves.shape.fill(0);
      sailQA.VoyageSurvival.flood = 0.25;
    });

    // 5a) Rejected at >1.5 m/s.
    const fastRejected = await page.evaluate(() => {
      Object.assign(sailQA.Boat, {u: 2.8, v: 0, area: 0});
      sailQA.Anchorage.point = null;
      return sailQA.Provisions.startRepair();
    });
    assert.equal(fastRejected, false);

    // 5b) Starts at <=1.5 m/s, cancels if accelerating above 1.5 m/s, kit untouched.
    const canceled = await page.evaluate(() => {
      Object.assign(sailQA.Boat, {u: 0.4, v: 0, area: 0});
      const started = sailQA.Provisions.startRepair();
      sailQA.Provisions.update(3);
      sailQA.Boat.u = 2.4;
      sailQA.Provisions.update(0.2);
      return {started, active: !!sailQA.Provisions.repair, kits: sailQA.Ledger.state.provisions.repairKit};
    });
    assert.deepEqual(canceled, {started: true, active: false, kits: 3});

    // No further harbour updates run while overboard, even if the skipper later climbs back.
    assert.deepEqual(await page.evaluate(() => {
      sailQA.Boat.u = 0;
      const started = sailQA.Provisions.startRepair();
      sailQA.VoyageSurvival.phase = 'overboard';
      sailQA.VoyageSurvival.phase = 'aboard';
      return [started, !!sailQA.Provisions.repair, document.querySelector('#provision-repair-card').hidden,
        sailQA.Ledger.state.provisions.repairKit];
    }), [true, false, true, 3]);

    // Use the deck menu and advance the normal simulation at low speed.
    await page.evaluate(() => {
      Object.assign(sailQA.Boat, {u: 0.3, v: 0, area: 0, roll: 0});
      sailQA.step(.05);
      sailQA.render();
    });
    await page.locator('#deck-tools-toggle').click();
    await page.locator('#provision-repair').click();
    await page.locator('#provision-repair-card').waitFor({state:'visible'});
    await page.evaluate(() => {
      for (let i = 0; i < 85; i++) {
        Object.assign(sailQA.Boat,{u:.3,v:0,area:0,roll:0});
        sailQA.step(.1,0);
      }
    });
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.repairKit === 2 && !sailQA.Provisions.repair);
    const afterRepair1 = await page.evaluate(() => {
      const cond = sailQA.Shipyard.fit('sloop').condition;
      const threshold = sailQA.Shipyard.floodThreshold('sloop');
      // Continue sailing 4s while condition < floodThreshold to verify ongoing flooding stays sealed!
      for (let i = 0; i < 40; i++) {
        sailQA.Boat.u = 0.3; sailQA.Boat.v = 0; sailQA.Boat.area = 0; sailQA.Boat.roll = 0;
        sailQA.step(0.1, 0);
      }
      return {
        condition: cond,
        threshold,
        flood: sailQA.VoyageSurvival.flood,
        leakSealed: sailQA.VoyageSurvival.leakSealed,
      };
    });
    assert.equal(afterRepair1.condition, 32);
    assert.ok(afterRepair1.condition < afterRepair1.threshold, 'expected condition still below floodThreshold');
    assert.equal(afterRepair1.flood, 0);
    assert.equal(afterRepair1.leakSealed, true);

    const restored = await context.newPage();
    attachErrorWatch(restored);
    await bootAtPort(restored);
    assert.deepEqual(await restored.evaluate(() => [
      sailQA.Ledger.state.provisions.repairKit, sailQA.Shipyard.fit('sloop').condition, sailQA.VoyageSurvival.leakSealed
    ]), [2,32,true]);
    await restored.close();
    await page.evaluate(() => sailQA.Shipyard.strike('sloop',1.2));
    assert.equal(await page.evaluate(() => sailQA.VoyageSurvival.leakSealed),false);

    // 5d) Field repair cap at 75%: set condition to 65 -> repair -> caps at exact 75.
    await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => {
        draft.shipyard.sloop = {...sailQA.Shipyard.fit('sloop', draft.shipyard), condition: 65};
      });
      Object.assign(sailQA.Boat, {u: 0.2, v: 0, area: 0});
      sailQA.Provisions.startRepair();
      for (let i = 0; i < 85; i++) {
        sailQA.Boat.u = 0.2; sailQA.Boat.v = 0; sailQA.Boat.area = 0;
        sailQA.step(0.1, 0);
      }
    });
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.repairKit === 1 && !sailQA.Provisions.repair);
    assert.equal(await page.evaluate(() => sailQA.Shipyard.fit('sloop').condition), 75);

    // 6) Rainy camp fire: fails when firestarter === 0, succeeds and consumes 1 when firestarter === 1; dry succeeds at 0.
    const rainCheck = await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => { draft.provisions.firestarter = 0; });
      const sim = new sailQA.CampfireSimulation('out');
      sailQA.CampShore.distanceTo = () => 1.0;
      sailQA.CampLife.site = {};
      sailQA.CampLife.fire = sim;
      sailQA.CampLife.current = {
        visit: 99,
        fire: sim.snapshot(0),
        weather: {rain: 0.6, windX: 0, windZ: 0, sunElevation: 0.3},
        listener: {distance: 1.0, roof: 0},
      };
      sailQA.CampLife.refresh = () => { sailQA.CampLife.current.fire = sim.snapshot(sailQA.S.simT); };

      // Rain without firestarter -> stays out.
      sailQA.CampLife.act('ignite');
      const rainNoTinder = sim.snapshot(sailQA.S.simT).state;

      // Rain with 1 firestarter -> lights & consumes 1.
      await sailQA.Ledger.change(draft => { draft.provisions.firestarter = 1; });
      sailQA.CampLife.act('ignite');
      return {rainNoTinder};
    });
    assert.equal(rainCheck.rainNoTinder, 'out');
    await page.waitForFunction(() => sailQA.Ledger.state.provisions.firestarter === 0 && sailQA.CampLife.fire.snapshot(sailQA.S.simT).state === 'small');

    const dryIgnite = await page.evaluate(() => {
      sailQA.CampLife.fire.setState('out', sailQA.S.simT, true);
      sailQA.CampLife.current.fire = sailQA.CampLife.fire.snapshot(sailQA.S.simT);
      sailQA.CampLife.current.weather.rain = 0;
      const ok = sailQA.CampLife.act('ignite');
      const state = sailQA.CampLife.fire.snapshot(sailQA.S.simT).state;
      sailQA.CampLife.site = null;
      sailQA.CampLife.current = null;
      return {ok, state, left: sailQA.Ledger.state.provisions.firestarter};
    });
    assert.deepEqual(dryIgnite, {ok: true, state: 'small', left: 0});

    // 8) Old-save migration via real IndexedDB reload (remove provisions key directly).
    const migrated = await page.evaluate(async () => {
      await new Promise((resolve, reject) => {
        const tx = sailQA.Ledger.db.transaction('accounts', 'readwrite');
        const store = tx.objectStore('accounts');
        store.get('captain').onsuccess = e => {
          const account = e.target.result;
          delete account.provisions;
          account.revision++;
          store.put(account, 'captain');
        };
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error);
      });
      await sailQA.Ledger.reload();
      return sailQA.Ledger.state.provisions;
    });
    assert.deepEqual(migrated, {repairKit: 0, firestarter: 0, meals: []});

    // 9) Shipwreck clears provisions (repairKit, firestarter, meals) in the SAME single-transaction Ledger.change!
    const wreckResult = await page.evaluate(async () => {
      await sailQA.Ledger.change(draft => {
        draft.fleet.active = 'sloop';
        draft.provisions = {repairKit: 2, firestarter: 1, meals: [{fish: 'scad', kg: 0.8, kind: 'camp-roast'}]};
        draft.fishMarket.hold.sardine = {count: 2, value: 8, kg: 0.5};
      });
      const revBefore = sailQA.Ledger.state.revision;
      sailQA.VoyageSurvival.lose('测试暗礁沉船');
      await sailQA.VoyageSurvival.settle();
      return {
        revDelta: sailQA.Ledger.state.revision - revBefore,
        provisions: sailQA.Ledger.state.provisions,
        hold: sailQA.Ledger.state.fishMarket.hold,
        cargo: sailQA.Ledger.state.freight.cargo,
      };
    });
    assert.equal(wreckResult.revDelta, 1, 'wreck settlement must clear provisions in the single ledger transaction');
    assert.deepEqual(wreckResult.provisions, {repairKit: 0, firestarter: 0, meals: []});
    assert.deepEqual(wreckResult.hold, {});
    assert.equal(wreckResult.cargo, null);

    await context.close();

    // --- Context 2: Mobile (390x844) provisions UI screenshot + camp roast pack (#camp-pack) full-hold, 3-meal cap, eatMeal ---
    const mobileContext = await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true});
    const mobile = await mobileContext.newPage();
    attachErrorWatch(mobile);
    await bootAtPort(mobile, '?test');
    await mobile.evaluate(async () => {
      await sailQA.Ledger.change(draft => { draft.coins = 300; });
    });
    await openProvisionsTab(mobile);
    await assertBuyButtonTouchTargets(mobile, 'mobile-390x844');
    if (shotDir) {
      await mobile.screenshot({path: path.join(shotDir, 'provisions-mobile-390x844.png')});
    }
    await mobile.keyboard.press('Escape');

    // Camp roast pack test: full-hold conversion (net 0 delta), reservation respect, 3-meal cap, eatMeal.
    await mobile.evaluate(async () => {
      const cap = sailQA.Boat.ship.capacityKg;
      await sailQA.Ledger.change(draft => {
        draft.provisions = {repairKit: 0, firestarter: 0, meals: []};
        // Fill hold to EXACT capacity with 4 fish + 2 reserved scad so hold is 100% full.
        draft.fishMarket.order = {recipe: 'grill', port: 'home', ticket: 'prov-pack-test'};
        draft.fishMarket.hold = {
          scad: {count: 2, value: 24, kg: 2.0}, // all 2 reserved by order
          mackerel: {count: 4, value: 80, kg: +(cap - 2.0).toFixed(3)}, // 4 equal portions filling exact capacity
        };
      });
      const actions = document.createElement('div');
      actions.style.cssText = 'position:fixed;inset:0 0 auto;z-index:999;background:#fff;color:#111;padding:8px';
      document.body.append(actions);
      const sim = new sailQA.CampfireSimulation('steady');
      const sample = {
        visit: 7, elapsed: 0, firePoint: [0, .15, -2], canvasPoint: [1, 1, -2], pinesPoint: [-2, 2, -7],
        weather: {rain: 0, windX: 0, windZ: 0, sunElevation: .3}, listener: {roof: 0}, light: {height: 0},
      };
      const f = window.packFixture = {sim, time: 0, sample};
      Object.defineProperty(sailQA.CampShore, 'active', {configurable: true, value: true});
      sailQA.CampShore.distanceTo = () => 0;
      sailQA.CampLife.site = {}; sailQA.CampLife.sample = () => f.sample;
      f.advance = seconds => {
        f.time += seconds; sim.advance(seconds, f.time);
        f.sample.elapsed = f.time; f.sample.fire = sim.snapshot(f.time);
        sailQA.CampCooking.update(seconds);
      };
      f.advance(0);
      sailQA.CampCooking.mount(actions);
    });

    // Verify reserved scad is excluded from #camp-fish options, only mackerel available.
    const options = await mobile.evaluate(() => Array.from(document.querySelectorAll('#camp-fish option'), o => o.value));
    assert.deepEqual(options, ['mackerel']);

    const fullCargoBeforePack = await mobile.evaluate(() => sailQA.Freight.cargoKg);
    const cookAndPack = async expectedMeals => {
      await mobile.locator('#camp-grill').tap();
      await mobile.evaluate(() => packFixture.advance(12));
      await mobile.locator('#camp-turn').tap();
      await mobile.evaluate(() => packFixture.advance(24));
      assert.equal(await mobile.locator('#camp-pack').isEnabled(), true);
      await mobile.locator('#camp-pack').tap();
      await mobile.waitForFunction(n => sailQA.Ledger.state.provisions.meals.length === n, expectedMeals);
    };
    await cookAndPack(1);
    const fullCargoAfterPack1 = await mobile.evaluate(() => sailQA.Freight.cargoKg);
    assert.ok(Math.abs(fullCargoAfterPack1 - fullCargoBeforePack) < 0.05,
      `packing from full hold must preserve total weight (before=${fullCargoBeforePack}, after=${fullCargoAfterPack1})`);

    await cookAndPack(2);
    await cookAndPack(3);

    // 4th fish cooked -> #camp-pack must be disabled at 3-meal cap.
    await mobile.locator('#camp-grill').tap();
    await mobile.evaluate(() => packFixture.advance(12));
    await mobile.locator('#camp-turn').tap();
    await mobile.evaluate(() => packFixture.advance(24));
    assert.equal(await mobile.locator('#camp-pack').isDisabled(), true, '4th meal must be blocked by 3-meal cap');
    assert.equal(await mobile.locator('#camp-serve').isEnabled(), true, 'normal eating at camp still enabled');

    // Eating a packed meal consumes 1 and reduces Freight.cargoKg.
    const ate = await mobile.evaluate(async () => {
      Object.defineProperty(sailQA.CampShore, 'active', {configurable: true, value: false});
      const before = sailQA.Freight.cargoKg;
      sailQA.VoyageSurvival.flood=.2;
      const ok = await sailQA.Provisions.eatMeal();
      if (sailQA.VoyageSurvival.flood!==.2) throw Error('吃鱼改变了船舱积水');
      return {ok, meals: sailQA.Ledger.state.provisions.meals.length, before, after: sailQA.Freight.cargoKg};
    });
    assert.equal(ate.ok, true);
    assert.equal(ate.meals, 2);
    assert.ok(ate.after < ate.before, 'eating packed roast fish must reduce Freight.cargoKg');

    await mobileContext.close();
    assert.equal(errors.length, 0, `unexpected page/console errors: ${errors.join('; ')}`);
    console.log('PROVISIONS_SMOKE_OK', JSON.stringify({
      twoTab: [res1.ok, res2.ok],
      afterRepair1,
      wreckClearedInOneTx: wreckResult.revDelta === 1,
      fullHoldPackKg: {before: fullCargoBeforePack, after: fullCargoAfterPack1},
      ateMealKg: {before: ate.before, after: ate.after},
    }));
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
