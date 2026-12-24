// The old accounts of the boat under the player's feet and of those that never came back, read in the shipwright's shop.
import { chartWreckName } from '../i18n/boatyard-card.js';
import { contractRecord } from '../i18n/harbour-contracts.js';
import { t } from '../i18n/language.js';
import { ShipHistory } from '../vessels/ship-history.js';
import { dailyPlaceText, journalText, savedWaterName, temperLabels } from './text.js';

const word=(key,values)=>t('ship-history',key,values);
const place=water=>dailyPlaceText(water ?? savedWaterName);

const write=(text,parent,tag='p')=>{
  const line=document.createElement(tag);
  line.textContent=text; parent.append(line);
};
function page(title) {
  const section=document.createElement('section');
  section.className='yard-section yard-ledger';
  write(title,section,'h3');
  return section;
}
function writeHistory(history,section,sailed) {
  if (!history || history.metres<100) { write(word('blank'),section); return; }
  const {metres,seas,wave,deliveries,notes,tempers}=history;
  const visited=new Intl.ListFormat(journalText('locale'),{type:'conjunction'})
    .format(seas.map(sea=>word('sea',{water:place(sea.water),day:sea.day})));
  write(sailed({distance:journalText('nauticalMiles',{number:(metres/1852).toFixed(1)})}),section);
  if (seas.length) write(word('seas',{seas:visited}),section);
  if (wave) write(word('wave',{height:wave.height.toFixed(1),day:wave.day,water:place(wave.water)}),section);
  if (deliveries) write(word(deliveries===1?'delivery':'deliveries',{count:deliveries}),section);
  if (notes.length) {
    const list=document.createElement('ol');
    for (const {kind,day,water,cargo} of notes)
      write(word('entry',{day,water:place(water),text:word('note-'+kind,cargo && {cargo:contractRecord(cargo)})}),list,'li');
    section.append(list);
  }
  for (const id of tempers) write(journalText(temperLabels[id]),section);
}

export function shipLedger(history) {
  const section=page(word('title'));
  writeHistory(history,section,values=>word('sailed',values));
  return section;
}

// One page for the boats left at sea, the last first.
export function lostLedger(wrecks) {
  const section=page(t('old-wrecks','lostTitle'));
  for (const wreck of [...wrecks].reverse()) {
    const book=document.createElement('details'), {day,x,z}=wreck;
    write(chartWreckName(wreck),book,'summary');
    write(t('old-wrecks','sunk',{day,water:place(ShipHistory.water(x,z))}),book);
    writeHistory(wreck.history,book,values=>t('old-wrecks','sailed',values));
    if (wreck.salvaged.includes('board')) write(t('old-wrecks','board'),book);
    section.append(book);
  }
  return section;
}
