import { S } from '../voyage/state.js';
import { Ledger } from '../storage/ledger.js';
import { campRecord } from '../storage/camp-record.js';

// Minutes on the ship's clock that each lasts. A second helping starts the time again and does not add to it.
const lasts={fed:6*60,slept:12*60}, packed=.5, HELP=.25;
const good=kind=>{ const left=(Ledger.state?.camp?.[kind] ?? 0)-S.wt; return left>0 && left<=lasts[kind]; };

// How fast the hands go at the bucket, the patch and the needle. Nobody works slower for having had neither.
export const workPace=()=>1+HELP*(good('fed')+good('slept'));
// Fish straight off the fire. A portion put by has gone cold and does half as much.
export function eaten(draft,cold=false) {
  const camp=campRecord.open(draft);
  camp.fed=Math.max(good('fed') ? camp.fed : 0,S.wt+lasts.fed*(cold ? packed : 1));
}
export function slept(draft) { campRecord.open(draft).slept=S.wt+lasts.slept; }
