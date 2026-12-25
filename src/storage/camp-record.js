import { t } from '../i18n/language.js';

const record=value=>value!==null && typeof value==='object' && !Array.isArray(value);
const every=(book,test)=>book===undefined || record(book) && Object.values(book).every(test);

// What nights ashore leave in the account: hearths, the dawn each beach was last combed, what was found there, and how
// long a hot meal and a night's sleep last. All of it is absent until the first night.
export const campRecord={
  open(draft) { return draft.camp??={hearths:{}}; },
  validate(camp) {
    if (camp===undefined) return;
    const clock=value=>value===undefined || Number.isFinite(value);
    if (!record(camp) || !record(camp.hearths) || !every(camp.hearths,at=>record(at) && Number.isFinite(at.u) && Number.isFinite(at.v)) ||
        !every(camp.combed,Number.isSafeInteger) || !clock(camp.fed) || !clock(camp.slept) ||
        camp.kept!==undefined && !(Array.isArray(camp.kept) && camp.kept.every(kind=>typeof kind==='string') && new Set(camp.kept).size===camp.kept.length))
      throw Error(t('storage','ledgerFieldInvalid',{field:'camp'}));
  }
};
