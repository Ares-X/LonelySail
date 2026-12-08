import { Ledger } from '../storage/ledger.js';
import { AccountSchema } from '../storage/account-schema.js';
import { readLocal, voyageProgressPrefix } from '../storage/keys.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import { FishMarket } from '../harbour/fish-market.js';
import { PortOffice } from '../harbour/port-office.js';
import { UI } from '../ui/hud.js';
import { clearGraphicsVoyage } from '../voyage/position.js';

async function recoverFishReceipts() {
  try { await FishMarket.restore(); }
  catch (error) { UI.toast('鱼没收进舱 · '+error.message); }
}

function presentLedgerNotice({message,refresh}) {
  if (refresh) PortOffice.refresh();
  if (message) UI.toast(message);
}

export function openVoyageLedger() {
  Ledger.open(voyageProgressPrefix()+'harbour',AccountSchema,{
    legacyShip:isVoyagePreview() ? null : readLocal('lone-sail.ship'),
    recoverPending:recoverFishReceipts,notify:presentLedgerNotice,beforeArchiveReload:clearGraphicsVoyage
  });
}
