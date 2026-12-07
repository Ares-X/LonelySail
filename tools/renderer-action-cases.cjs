'use strict';

const assert = require('node:assert/strict');

async function checkRendererActions(page, actual) {
  if (actual === 'legacy') {
    const result = await page.evaluate(async () => {
      await resumeRendererAction('camera');
      const camera = Naturalist.active;
      await resumeRendererAction('camera');
      Naturalist.close();
      await resumeRendererAction('fishing');
      const fishing = Fishing.phase;
      await resumeRendererAction('fishing');
      const stillFishing = Fishing.phase;
      toggleFishing();
      await resumeRendererAction('office-deliver');
      const invalid = PortOffice.panel.open;
      await resumeRendererAction('office-mail');
      const tab = PortOffice.panel.open && PortOffice.tab;
      PortOffice.panel.close();
      return {camera, fishing, stillFishing, invalid, tab};
    });
    assert.deepEqual(result, {camera:true, fishing:'ready', stillFishing:'ready', invalid:false, tab:'mail'});
    return;
  }

  const result = await page.evaluate(() => {
    const actions = [], restart = restartWithRenderer, near = TempleView.near;
    const state = () => ({
      panel:document.querySelector('dialog[open]')?.id, area:Boat.area, fishing:Fishing.phase,
      observing:Naturalist.active, diving:TempleView.active, deck:!!DeckWalk.previousView, cabin:Cabin.active
    });
    // A real reload would end this document at the first command. Record its
    // boundary to exercise every qualified entry on this same candidate.
    restartWithRenderer = (backend, reason, action) => actions.push([backend, action]);
    try {
      const before = state();
      TempleView.near = false;
      TempleView.toggle();
      const distantTemple = actions.length;
      UI.togglePanel('fleet');
      Naturalist.open();
      toggleFishing();
      TempleView.near = true;
      TempleView.toggle();
      DeckWalk.toggle();
      Cabin.open();
      PortOffice.open('mail');
      return {before, after:state(), distantTemple, actions};
    } finally {
      TempleView.near = near;
      restartWithRenderer = restart;
    }
  });
  assert.equal(result.distantTemple, 0, 'diving away from the temple leaves the current renderer running');
  assert.deepEqual(result.after, result.before, 'candidate feature requests precede changes to the voyage');
  assert.deepEqual(result.actions, ['fleet','camera','fishing','temple','deck','cabin','office-mail']
    .map(action => ['legacy', action]));
}

module.exports = {checkRendererActions};
