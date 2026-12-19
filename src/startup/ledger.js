import { toast } from '../ui/dom.js';
import { startupText } from './player-text.js';
import { Ledger } from '../storage/ledger.js';
import { AccountSchema } from '../storage/account-schema.js';
import { voyageProgressPrefix } from '../storage/keys.js';
import { buryHardcoreVoyage } from '../storage/slots.js';
import { FishMarket } from '../harbour/fish-market.js';
import { PortOffice } from '../harbour/port-office.js';

import { clearGraphicsVoyage } from '../voyage/position.js';

async function recoverFishReceipts() {
  try { await FishMarket.restore(); }
  catch (error) { toast(startupText('fishReceiptFailed',{detail:error.message})); }
}

function presentLedgerNotice({message,refresh}) {
  if (refresh) PortOffice.refresh();
  if (message) toast(message);
}

export function openVoyageLedger() {
  buryHardcoreVoyage();
  Ledger.open(voyageProgressPrefix()+'harbour',AccountSchema,{
    recoverPending:recoverFishReceipts,notify:presentLedgerNotice,beforeArchiveReload:clearGraphicsVoyage
  });
}
