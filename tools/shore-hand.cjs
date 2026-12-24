// A captain's hands ashore, for the smokes: turn to a thing, read the order it carries and give it.
'use strict';
const assert = require('node:assert/strict');

// Look straight at one of the place's things and wait until it offers `text`. Without an id the order belongs to the
// spot the captain is resting on.
async function lookAt(page, id, text) {
  const seen = page.waitForFunction(([id, text]) => {
    const {CampShore, Globe, QS, step, byId} = sailQA, {site, place} = CampShore;
    if (id) {
      const thing = place.things().find(thing => thing.id === id);
      if (!thing) return false;
      const at = site.world(thing.u, thing.v), {player} = CampShore;
      const eye = place.eye(site.local(player.x, player.z), CampShore.stance?.rise, 0);
      CampShore.face(at, Math.atan2((thing.floor ?? site.ground(thing.u, thing.v)) + thing.h - eye,
        Math.max(.05, Math.hypot(Globe.dx(at.x - player.x), at.z - player.z))));
    }
    if (QS.has('test')) { step(.05); step(.001); }
    return !byId('shore-order').hidden && ['shore-act', 'shore-also'].find(id => {
      const button = byId(id);
      return !button.hidden && button.lastElementChild.textContent.includes(text);
    });
  }, [id, text], {polling:50, timeout:12000});
  try { return await (await seen).jsonValue(); }
  catch (cause) {
    const now = await page.evaluate(() => {
      const {CampShore, byId} = sailQA, {site, place, player} = CampShore;
      return {at:player && site.local(player.x, player.z), stance:CampShore.stance?.id, offered:!byId('shore-order').hidden && byId('shore-order').innerText,
        things:place.things().map(({id, act, also}) => [id, act?.[0], also?.[0]])};
    });
    throw new Error(`Nothing ashore offers “${text}” at ${id}: ${JSON.stringify(now)}`, {cause});
  }
}

// The keys a player presses: E for the first order, Q for the second.
async function order(page, id, text, press) {
  const button = await lookAt(page, id, text);
  if (press) return press('#' + button);
  assert.equal(await page.locator('#' + button).isDisabled(), false, text);
  await page.evaluate(() => document.querySelector('canvas').focus({preventScroll:true}));
  await page.keyboard.press(button === 'shore-act' ? 'e' : 'q');
}

// Whether a thing offers an order that can be given.
async function offered(page, id, text) {
  return page.locator('#' + await lookAt(page, id, text)).isEnabled();
}

module.exports = {lookAt, order, offered};
