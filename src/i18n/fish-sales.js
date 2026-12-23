import en from './fish-sales.en.js';
import zh from './fish-sales.zh.js';
import speciesEn from './fishing-species.en.js';
import speciesZh from './fishing-species.zh.js';
import gearEn from './fishing-journal.en.js';
import gearZh from './fishing-journal.zh.js';
import suppliesEn from './provisions.en.js';
import suppliesZh from './provisions.zh.js';

const fishNames=new Map(Object.keys(speciesZh).filter(key=>key.startsWith('fish.')).map(key=>[speciesZh[key],speciesEn[key]]));
const marketNames=new Map(Object.keys(gearZh).filter(key=>/^(bait|rod)\./.test(key)).map(key=>[gearZh[key],gearEn[key]]));
const stock=new Map(['repairKit','firestarter','lampOil','lampGlass'].map(id=>[suppliesZh['supply-'+id],suppliesEn['supply-'+id]]));
const dishes=new Map(['soup','grill','stew'].map(id=>[zh['recipe-'+id],en['recipe-'+id]]));
const [soupField,soupEnd]=zh.recordedSoup.split('{fish}');
function parts(text,word,field) {
  const [before,after]=word.split('{'+field+'}');
  if (text.startsWith(before) && text.endsWith(after)) return text.slice(before.length,text.length-after.length);
}
const language=()=>document.documentElement.dataset.gameLanguage==='zh'?'zh':'en';

export function savedFishName(name,locale=language()) {
  return locale==='en' ? fishNames.get(name) ?? name : name;
}

export function restaurantDishName(dish,locale=language()) {
  if (locale==='zh') return dish;
  const known=dishes.get(dish);
  if (known) return known;
  if (!dish.startsWith(soupField) || !dish.endsWith(soupEnd)) return dish;
  const name=dish.slice(soupField.length,dish.length-soupEnd.length);
  const fish=fishNames.get(name) ?? (name===zh.unlisted ? en.unlisted : undefined);
  return fish ? en.recordedSoup.replace('{fish}',()=>fish) : dish;
}

// The existing account keeps the original label. Only sentences issued by
// these counters are translated; names outside the catalog remain literal.
export function marketEntryLabel(label) {
  if (label===zh.entrySold) return en.entrySold;
  if (label===zh.entrySeasonal) return en.entrySeasonal;
  const gear=marketNames.get(parts(label,zh.entryBought,'gear'));
  if (gear) return en.entryBought.replace('{gear}',()=>gear);
  const item=stock.get(parts(label,suppliesZh.entrySupply,'item'));
  if (item) return suppliesEn.entrySupply.replace('{item}',()=>item);
  const originalDish=parts(label,zh.entryRestaurant,'dish');
  if (originalDish) {
    const dish=restaurantDishName(originalDish,'en');
    if (dish!==originalDish) return en.entryRestaurant.replace('{dish}',()=>dish);
  }
  return label;
}
