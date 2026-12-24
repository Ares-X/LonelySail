// The old accounts of the boat under the player's feet, read in the shipwright's shop.
import { contractRecord } from '../i18n/harbour-contracts.js';
import { t } from '../i18n/language.js';
import { dailyPlaceText, journalText, savedWaterName, temperLabels } from './text.js';

const word=(key,values)=>t('ship-history',key,values);
const place=water=>dailyPlaceText(water ?? savedWaterName);

export function shipLedger(history) {
  const section=document.createElement('section'), title=document.createElement('h3');
  section.className='yard-section yard-ledger';
  title.textContent=word('title');
  section.append(title);
  const write=(text,parent=section,tag='p')=>{
    const line=document.createElement(tag);
    line.textContent=text; parent.append(line);
  };
  if (!history || history.metres<100) { write(word('blank')); return section; }
  const {metres,seas,wave,deliveries,notes,tempers}=history;
  const visited=new Intl.ListFormat(journalText('locale'),{type:'conjunction'})
    .format(seas.map(sea=>word('sea',{water:place(sea.water),day:sea.day})));
  write(word('sailed',{distance:journalText('nauticalMiles',{number:(metres/1852).toFixed(1)})}));
  if (seas.length) write(word('seas',{seas:visited}));
  if (wave) write(word('wave',{height:wave.height.toFixed(1),day:wave.day,water:place(wave.water)}));
  if (deliveries) write(word(deliveries===1?'delivery':'deliveries',{count:deliveries}));
  if (notes.length) {
    const list=document.createElement('ol');
    for (const {kind,day,water,cargo} of notes)
      write(word('entry',{day,water:place(water),text:word('note-'+kind,cargo && {cargo:contractRecord(cargo)})}),list,'li');
    section.append(list);
  }
  for (const id of tempers) write(journalText(temperLabels[id]));
  return section;
}
