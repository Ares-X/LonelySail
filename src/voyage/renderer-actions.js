// Re-enter the requested view after the first complete legacy frame. Only
// these local commands can be restored from history; no transaction is replayed.
async function resumeRendererAction(action) {
  // Draught includes cargo, fishing reads the catch log, and the keeper's
  // letter depends on the recorded delivery. The first frame can beat IndexedDB.
  if (!Ledger.loaded && ['anchor', 'fishing', 'keeper-letter'].includes(action)) {
    try { await Ledger.ready; }
    catch { UI.toast('航簿读取失败，无法接续这项操作'); return; }
  }
  switch (action) {
    case 'fleet': if (!byId('fleet').open) UI.togglePanel('fleet'); break;
    case 'camera': if (!Naturalist.active) Naturalist.open(); break;
    case 'fishing': if (Fishing.phase === 'off') toggleFishing(); break;
    case 'temple': if (!TempleView.active) TempleView.toggle(); break;
    case 'deck': if (!DeckWalk.previousView) DeckWalk.toggle(); break;
    case 'cabin': if (!Cabin.active) Cabin.open(); break;
    case 'anchor': if (!Anchorage.point) Anchorage.drop(); break;
    case 'trial': if (SailTrial.phase !== 'sailing') UI.startTrial(); break;
    case 'keeper-letter': PortOffice.open('freight', true); break;
    default: {
      // Match only published office tabs (including when the HUD requested
      // a specific one); account actions below those tabs always need input.
      if (typeof action !== 'string' || !action.startsWith('office-')) return;
      const tab = action.slice('office-'.length);
      const tabs = PortOffice.panel.querySelectorAll('[data-office]');
      if (Array.from(tabs).some(button => button.dataset.office === tab)) PortOffice.open(tab);
    }
  }
}
