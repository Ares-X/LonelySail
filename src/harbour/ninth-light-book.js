import { SeaRegions, Globe, chartedWorldLand } from '../world/geography.js';
import { validRelic } from './ninth-light-relic.js';
import { recordStations, validStationRecord } from './ninth-light-stations.js';
import { longislesFresh, validateLongisles, recordSecondFish } from './longisles-stories.js';

import { homewardFresh, validateHomeward } from './homeward-stories.js';

// Story choices live in the account; completed voyages remain in their own books.
const pineSources=['original','copy','archive'];
const mailSources=['captain','archive'];
const campNotes=['welcome','weather'];

export const ninthLightBook={
  section:'ninthLight',
  fresh() { return {letter:false,pine:null,compared:false,mail:null,note:null,tracking:true,relic:null,eastStation:null,northStation:null,northSource:null,longisles:longislesFresh(),homeward:homewardFresh(),migration:{star:null,fish:null,archived:false,compared:false},routes:{whale:null,east:null,west:null,north:null},ending:{south:null,west:null,archive:false,first:null,choice:null}}; },
  validate(book) {
    const {letter,pine,compared,mail,note,tracking,migration}=book;
    validateMigration(migration,mail);
    validateLongisles(book,entry=>validSighting('fish',entry));
    validateHomeward(book);
    if (book.relic!==null && !validRelic(book.relic)) throw Error('第九盏灯的六分仪旧匣记录无效。');
    for (const site of recordStations) {
      if (book[site.field]!==null && !validStationRecord(site.id,book[site.field])) throw Error('第九盏灯的旧站见闻无效。');
    }
    if (![null,'archive','station'].includes(book.northSource) || (book.northSource && !book.ending?.archive) ||
        (book.northSource==='station' && !book.northStation)) throw Error('第九盏灯的北方手记来源无效。');
    validateRoutes(book.routes,migration.compared,book.relic,book.eastStation);
    validateEnding(book.ending,book.routes.north);
    if (typeof letter!=='boolean' || typeof compared!=='boolean' || typeof tracking!=='boolean' ||
        pine!==null && !pineSources.includes(pine) || mail!==null && !mailSources.includes(mail) ||
        note!==null && !campNotes.includes(note) || compared && (!letter || !pine) ||
        mail!==null && !compared || note!==null && !['original','copy'].includes(pine))
      throw Error('第九盏灯的手记记录无效。');
  }
};

export function coastalWork(account) {
  if (account.freight.completed>0 || account.freight.lensInstalled) return 'freight';
  if (account.offshoreMail.log.mirror || account.offshoreMail.log.squall) return 'mail';
  if (account.salvage.landed>0 || Object.values(account.salvage.returned).some(items=>items.length>0)) return 'salvage';
  if (Object.values(account.fishMarket.hold).some(lot=>lot.count>0)) return 'fish';
  if (account.journal.discoveries.length || account.journal.photos.length ||
      account.ninthLight.migration.star || account.ninthLight.migration.fish || account.ninthLight.routes.whale || account.ninthLight.relic || account.ninthLight.eastStation || account.ninthLight.northStation || account.ninthLight.ending.south || account.ninthLight.ending.west ||
      account.ninthLight.homeward.legs.length || account.ninthLight.longisles.oar || account.ninthLight.pine==='original' || account.ninthLight.pine==='copy') return 'journal';
  return null;
}

export function acceptKeeperLetter(account) {
  const book=account.ninthLight;
  if (book.letter) return false;
  if (!coastalWork(account)) throw Error('先跑一趟船，或带点鱼获、见闻回来。');
  book.letter=true;
  return true;
}

export function recordPineLog(account,source) {
  if (!pineSources.includes(source)) throw Error('这份手记的来处对不上。');
  const book=account.ninthLight;
  if (book.pine===source || book.pine==='original' || book.pine==='copy') return false;
  book.pine=source;
  return true;
}

export function comparePineLog(account) {
  const book=account.ninthLight;
  if (!book.letter || !book.pine) throw Error('把老周的信和松岛手记一起翻开。');
  if (book.compared) return false;
  book.compared=true;
  return true;
}

export function recordMailDates(account,source) {
  if (!mailSources.includes(source)) throw Error('这封信的交接记录对不上。');
  const book=account.ninthLight;
  if (!book.compared) throw Error('先对照松岛手记与灯岬旧账。');
  if (source==='captain' && !account.offshoreMail.log.mirror) throw Error('阿穗和信袋还没到港。');
  if (book.mail===source || book.mail==='captain') return false;
  book.mail=source;
  return true;
}

export function leaveCampNote(account,note) {
  if (!campNotes.includes(note)) throw Error('这张便条还没写好。');
  const book=account.ninthLight;
  if (book.pine!=='original' && book.pine!=='copy') throw Error('先看看木凳下的手记。');
  if (book.note===note) return false;
  book.note=note;
  return true;
}

export function storyChapter(account) {
  const book=account.ninthLight;
  return book.ending.archive ? 9 : book.routes.north ? 8 : book.routes.east || book.routes.west ? 7 : book.migration.compared ? 5 : book.mail ? 4 : book.compared ? 3 : book.letter ? 2 : 1;
}

// A sighting is a dated local observation, not proof of a migration route.
// Keep the first valid record of each animal even after the album is cleared.
export const migrationWaters={star:'star-tide',fish:'flying-fish'};
const migrationTitles={star:'星潮夜游',fish:'飞鱼掠浪'};
const validSighting=(kind,entry)=>!!entry && ['note','photo'].includes(entry.source) &&
  entry.title===migrationTitles[kind] && typeof entry.clock==='string' &&
  /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.clock) &&
  Number.isFinite(entry.x) && Number.isFinite(entry.z) &&
  SeaRegions.at(entry.x,entry.z)?.id===migrationWaters[kind] &&
  Number.isInteger(entry.bearing) && entry.bearing>=0 && entry.bearing<360;

function validateMigration(page,mail) {
  if (!page || typeof page.archived!=='boolean' || typeof page.compared!=='boolean' ||
      (page.star!==null && !validSighting('star',page.star)) ||
      (page.fish!==null && !validSighting('fish',page.fish)) ||
      (page.archived && !mail) || (page.compared && (!mail || !migrationReady(page))))
    throw Error('第九盏灯的迁徙图页无效。');
}

export function migrationReady(page) {
  return !!(page.star || page.fish || page.archived);
}
export function recordMigrationSighting(account,kind,entry) {
  if (!Object.hasOwn(migrationWaters,kind) || !validSighting(kind,entry))
    throw Error('这次见闻的海域或时刻对不上。');
  const page=account.ninthLight.migration;
  if (page[kind]) return kind==='fish' && recordSecondFish(account.ninthLight,entry);
  const {source,title,clock,x,z,bearing}=entry;
  page[kind]={source,title,clock,x,z,bearing};
  return true;
}
export function readMigrationArchive(account) {
  if (!account.ninthLight.mail) throw Error('先核对信上的两枚日期。');
  const page=account.ninthLight.migration;
  if (page.archived) return false;
  page.archived=true;
  return true;
}
export function compareMigration(account) {
  const book=account.ninthLight;
  if (!book.mail || !migrationReady(book.migration)) throw Error('先带一份见闻或旧图回来。');
  if (book.migration.compared) return false;
  book.migration.compared=true;
  return true;
}

export const whaleWater='lantern-gyre';
const whaleTitles=['鲸息','鲸尾入水','鲸跃','鲸背出水'];
function validWhale(entry) {
  return !!entry && ['note','photo'].includes(entry.source) && whaleTitles.includes(entry.title) &&
    typeof entry.clock==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(entry.clock) &&
    Number.isFinite(entry.x) && Number.isFinite(entry.z) &&
    SeaRegions.at(entry.x,entry.z)?.id===whaleWater &&
    Number.isInteger(entry.bearing) && entry.bearing>=0 && entry.bearing<360;
}
function validateRoutes(routes,compared,relic,eastStation) {
  if (!routes || (routes.whale!==null && !validWhale(routes.whale)) ||
      ![null,'archive','field','station'].includes(routes.east) ||
      (routes.east==='station' && !eastStation) ||
      ![null,'archive','survey','relic'].includes(routes.west) ||
      (routes.west==='relic' && !relic) ||
      ![null,'east','west'].includes(routes.north) ||
      ((routes.east || routes.west) && !compared) ||
      (routes.east==='field' && !routes.whale) ||
      (routes.north && !routes[routes.north]))
    throw Error('第九盏灯的旧航迹记录无效。');
}
export function recordWhaleSighting(account,entry) {
  if (!validWhale(entry)) throw Error('这份鲸群见闻的海域或时刻对不上。');
  const routes=account.ninthLight.routes;
  if (routes.whale) return false;
  const {source,title,clock,x,z,bearing}=entry;
  routes.whale={source,title,clock,x,z,bearing};
  return true;
}
// The old records are actual Cape archive proxies until distant stations exist.
// Survey and wildlife evidence enrich their provenance, never re-settle a voyage.
export function recordSextantCase(account,entry) {
  if (!validRelic(entry)) throw Error('六分仪旧匣的拾取记录对不上。');
  const book=account.ninthLight;
  if (book.relic) return false;
  const {x,z,clock}=entry;
  book.relic={x,z,clock};
  return true;
}

export function recordStationPage(account,id,entry) {
  if (!validStationRecord(id,entry)) throw Error('旧站的船位或时刻对不上。');
  const site=recordStations.find(site=>site.id===id), book=account.ninthLight;
  if (book[site.field]) return false;
  const {x,z,clock}=entry;
  book[site.field]={x,z,clock};
  return true;
}
export function readRouteEvidence(account,side,source) {
  const book=account.ninthLight, routes=book.routes;
  if (!book.migration.compared) throw Error('先对照迁徙图页。');
  if (side==='east') {
    if (!['archive','field','station'].includes(source)) throw Error('旧登记的来处对不上。');
    if (source==='station' && !book.eastStation) throw Error('先去浮翠浮标抄一页登记。');
    if (source==='field' && !routes.whale) throw Error('先带回南回海盆的鲸群见闻。');
  } else if (side==='west') {
    if (!['archive','survey','relic'].includes(source)) throw Error('旧回执的来处对不上。');
    if (source==='survey' && !account.weatherSurvey.receipt) throw Error('先交回外海测候簿。');
    if (source==='relic' && !book.relic) throw Error('先把六分仪旧匣带回灯岬。');
  } else throw Error('旧航迹的方向对不上。');
  if (routes[side]===source || routes[side] && source==='archive' ||
      side==='west' && routes.west==='relic' || side==='east' && routes.east==='station') return false;
  routes[side]=source;
  return true;
}
export function compareNorthRoute(account,side) {
  const book=account.ninthLight, routes=book.routes;
  if (!['east','west'].includes(side) || !book.mail || !book.migration.compared || !routes[side])
    throw Error('先把一份旧登记或救援回执带来。');
  if (routes.north) return false;
  routes.north=side;
  return true;
}

 
// Two survey areas outside the existing glacier geometry. The runtime also
// sounds the actual coast and checks conditions before writing a reading.
const glacier=chartedWorldLand.find(part=>part.glacier);
export const iceStations=[
  {id:'south',name:'冰川南缘',x:glacier.x-250,z:glacier.z-1620,radius:230},
  {id:'west',name:'冰川西缘',x:glacier.x-1560,z:glacier.z-480,radius:230}
];
export function atIceStation(site,x,z) {
  return !!site && Number.isFinite(x) && Number.isFinite(z) &&
    Math.hypot(Globe.dx(x-site.x),z-site.z)<=site.radius &&
    SeaRegions.at(x,z)?.id==='polar-drift';
}
function validClock(clock) {return typeof clock==='string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(clock);}
function validIceReading(site,reading) {
  return !!reading && atIceStation(site,reading.x,reading.z) && validClock(reading.clock) &&
    Number.isFinite(reading.wind) && reading.wind>=0 && reading.wind<=100 &&
    Number.isFinite(reading.waves) && reading.waves>=0 && reading.waves<=2.3;
}
export function iceReady(ending) {return !!(ending.south || ending.west);}
export const endingChoices=['private','public','warning','lamp'];
function validEndingChoice(value) {
  return !!value && endingChoices.includes(value.kind) && ['cape','bay'].includes(value.place) &&
    validClock(value.clock) && (value.kind!=='lamp' || value.place==='bay');
}
function validateEnding(ending,north) {
  if (!ending || typeof ending.archive!=='boolean' ||
      iceStations.some(site=>ending[site.id]!==null && !validIceReading(site,ending[site.id])) ||
      (ending.archive && (!north || !iceReady(ending))) ||
      ((ending.first===null)!==(ending.choice===null)) ||
      (ending.first!==null && (!ending.archive || !validEndingChoice(ending.first) || !validEndingChoice(ending.choice))))
    throw Error('第九盏灯的北行与归帆记录无效。');
}
export function recordIceReading(account,id,reading) {
  const site=iceStations.find(s=>s.id===id);
  if (!validIceReading(site,reading)) throw Error('这页冰缘记录的船位或海况对不上。');
  const ending=account.ninthLight.ending;
  if (ending[id]) return false;
  const {x,z,clock,wind,waves}=reading;
  ending[id]={x,z,clock,wind,waves};
  return true;
}
export function readNorthernArchive(account) {
  const book=account.ninthLight;
  if (!book.routes.north || !iceReady(book.ending)) throw Error('先带回北行航迹与一页冰缘实况。');
  if (book.ending.archive) {
    if (!book.northStation || book.northSource==='station') return false;
    book.northSource='station';
    return true;
  }
  book.ending.archive=true;
  book.northSource=book.northStation?'station':'archive';
  return true;
}
export function finishNinthLight(account,kind,place,clock) {
  const ending=account.ninthLight.ending, choice={kind,place,clock};
  if (!ending.archive || !validEndingChoice(choice)) throw Error('先把北方的手记和签收条整理好。');
  if (kind==='lamp' && !account.homeBay.owned) throw Error('在归帆湾记下自己的泊位后，就能点灯。');
  // Lighting the real home bay lamp is part of the same ledger transaction.
  const lightChanged=kind==='lamp' && !account.homeBay.lit;
  if (kind==='lamp') account.homeBay.lit=true;
  if (ending.choice?.kind===kind && ending.choice?.place===place) return lightChanged;
  ending.first ??= choice;
  ending.choice=choice;
  return true;
}
