import { toast } from '../ui/dom.js';
import { Ledger } from '../storage/ledger.js';
import { AccountSchema } from '../storage/account-schema.js';
import { readLocal, voyageProgressPrefix, voyageSlot } from '../storage/keys.js';
import { buryHardcoreVoyage } from '../storage/hardcore.js';
import { FishMarket } from '../harbour/fish-market.js';
import { PortOffice } from '../harbour/port-office.js';

import { clearGraphicsVoyage } from '../voyage/position.js';

async function recoverFishReceipts() {
  try { await FishMarket.restore(); }
  catch (error) { toast('鱼没收进舱 · '+error.message); }
}

function presentLedgerNotice({message,refresh}) {
  if (refresh) PortOffice.refresh();
  if (message) toast(message);
}

export function openVoyageLedger() {
  buryHardcoreVoyage();
  Ledger.open(voyageProgressPrefix()+'harbour',AccountSchema,{
    legacyShip:voyageSlot==='story' ? readLocal('lone-sail.ship') : null,
    recoverPending:recoverFishReceipts,notify:presentLedgerNotice,beforeArchiveReload:clearGraphicsVoyage
  });
}
