import { fishRecord } from '../storage/account-records.js';
import { t } from '../i18n/language.js';

// All retained sardines are small. The tackle box already holds sardine strips,
// not a generic fish bait or whole live fish.
export const baitPortionsForCatch = id => id==='sardine' ? 3 : 0;

// Called inside the same ledger edit as the reservation check. A button's quote
// identifies the lot before the cut; a repeat of that quote can't cut another fish.
export function cutCatchForBait(draft,{id,archiveId,count,kg,value},reservedId) {
  const portions=baitPortionsForCatch(id);
  const market=draft.fishMarket, lot=market.hold[id];
  if (draft.archiveId!==archiveId || draft.navigation.casualty || !portions ||
      !lot || lot.count<1 || lot.count!==count || lot.kg!==kg || lot.value!==value)
    throw Error(t('fish-sales','cutBaitChanged'));
  if (reservedId===id) throw Error(t('fish-sales','cutBaitReserved'));
  fishRecord.take(market,id,1,Math.round(lot.value/lot.count));
  market.bait[id]+=portions;
  return t('fish-sales','cutBaitDone',{portions});
}
