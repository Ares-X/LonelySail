import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AccountSchema } from '../src/storage/account-schema.js';
import {
  ninthLightBook,coastalWork,acceptKeeperLetter,recordPineLog,comparePineLog,
  recordMailDates,leaveCampNote,storyChapter,recordMigrationSighting,readMigrationArchive,compareMigration,migrationReady,recordWhaleSighting,readRouteEvidence,compareNorthRoute,
  iceStations,atIceStation,recordIceReading,readNorthernArchive,finishNinthLight,recordSextantCase,recordStationPage
} from '../src/harbour/ninth-light-book.js';

import { SeaRegions } from '../src/world/geography.js';
import { recordStations, chooseRecordStation, validStationRecord } from '../src/harbour/ninth-light-stations.js';
import { chooseOarSite, recordOar, returnOar, fileFishReport, fishDirectionDifference } from '../src/harbour/longisles-stories.js';
const fresh=()=>AccountSchema.fresh();
const readBack=account=>AccountSchema.readAccount(JSON.parse(JSON.stringify(account)));
const arrivedMail={id:'old-post',route:'mirror',outcome:'ride',port:'home',bearings:2,pay:96};

test('old accounts gain an empty story without replaying or rewarding their completed work',()=>{
  const old=fresh();
  delete old.ninthLight;
  old.coins=640; old.freight.completed=7; old.freight.lensInstalled=true;
  const account=readBack(old);
  assert.deepEqual(account.ninthLight,ninthLightBook.fresh());
  assert.equal(storyChapter(account),1);
  assert.equal(coastalWork(account),'freight');
  assert.equal(acceptKeeperLetter(account),true);
  assert.equal(acceptKeeperLetter(account),false);
  assert.equal(account.coins,640);
  assert.equal(account.freight.completed,7);
  assert.equal(storyChapter(readBack(account)),2);
});

test('the first letter recognises real work across the existing ways to play',()=>{
  for (const [kind,record] of [
    ['freight',a=>{a.freight.completed=1;}],
    ['freight',a=>{a.freight.lensInstalled=true;}],
    ['mail',a=>{a.offshoreMail.log.mirror={...arrivedMail};}],
    ['salvage',a=>{a.salvage.landed=1;}],
    ['salvage',a=>{a.salvage.returned.home=['keepsake'];}],
    ['fish',a=>{a.fishMarket.hold.sardine={count:1,kg:.2,value:5};}],
    ['journal',a=>{a.journal.discoveries.push({id:'whale',water:'云镜海',clock:'08:20'});}],
    ['journal',a=>{a.journal.photos.push({id:'photo-1',title:'鲸背'});}]
  ]) {
    const account=fresh(); record(account);
    const before=structuredClone(account);
    assert.equal(coastalWork(account),kind);
    assert.deepEqual(account,before,'reading an accomplishment must not mutate its account');
    assert.equal(acceptKeeperLetter(account),true);
  }
  const waiting=fresh();
  waiting.coins=900;
  waiting.freight.cargo={id:'not-delivered'};
  waiting.offshoreMail.active={id:'not-landed'};
  waiting.salvage.aboard=true;
  waiting.fishMarket.hold.sardine={count:0,kg:0,value:0};
  assert.equal(coastalWork(waiting),null);
  assert.throws(()=>acceptKeeperLetter(waiting),/鱼获、见闻/);
  assert.equal(waiting.ninthLight.letter,false);
});

test('completed freight wins when several existing accomplishments could introduce the letter',()=>{
  const account=fresh();
  account.freight.completed=1;
  account.offshoreMail.log.mirror={...arrivedMail};
  account.salvage.landed=2;
  assert.equal(coastalWork(account),'freight');
});

test('an island discovery and a note survive before the player takes up the story',()=>{
  const account=fresh();
  assert.equal(recordPineLog(account,'copy'),true);
  assert.equal(coastalWork(account),'journal');
  assert.equal(leaveCampNote(account,'welcome'),true);
  assert.equal(storyChapter(account),1);
  assert.equal(recordPineLog(account,'original'),false,'the first island choice remains the player’s choice');
  assert.equal(recordPineLog(account,'archive'),false);
  acceptKeeperLetter(account);
  assert.equal(comparePineLog(account),true);
  assert.equal(comparePineLog(account),false);
  const restored=readBack(account);
  assert.equal(storyChapter(restored),3);
  assert.equal(restored.ninthLight.pine,'copy');
  assert.equal(restored.ninthLight.note,'welcome');
});

test('a harbour copy can later be replaced with a first-hand island source',()=>{
  for (const choice of ['original','copy']) {
    const account=fresh();
    assert.equal(recordPineLog(account,'archive'),true);
    assert.equal(coastalWork(account),null,'reading a harbour copy is not a voyage accomplishment');
    assert.equal(recordPineLog(account,'archive'),false);
    assert.throws(()=>leaveCampNote(account,'weather'),/木凳/);
    assert.equal(recordPineLog(account,choice),true);
    assert.equal(coastalWork(account),'journal');
    assert.equal(recordPineLog(account,'archive'),false);
    assert.equal(recordPineLog(account,choice==='copy'?'original':'copy'),false);
    assert.equal(readBack(account).ninthLight.pine,choice);
  }
});

test('unfinished comparisons and undelivered mail cannot advance the later chapters',()=>{
  const account=fresh(), before=structuredClone(account);
  assert.throws(()=>comparePineLog(account),/老周的信/);
  assert.throws(()=>recordMailDates(account,'archive'),/对照/);
  assert.throws(()=>recordPineLog(account,'unknown'),/来处/);
  assert.throws(()=>recordMailDates(account,'unknown'),/交接/);
  assert.throws(()=>leaveCampNote(account,'unknown'),/便条/);
  assert.deepEqual(account,before);
  account.freight.completed=1;
  acceptKeeperLetter(account); recordPineLog(account,'original'); comparePineLog(account);
  const ready=structuredClone(account);
  assert.throws(()=>recordMailDates(account,'captain'),/还没到港/);
  assert.deepEqual(account,ready);
});

test('a historical mirror delivery supplies the dates, with an archive route that can be enriched later',()=>{
  for (const outcome of ['ride','tow']) {
    const account=fresh();
    account.offshoreMail.log.mirror={...arrivedMail,outcome};
    acceptKeeperLetter(account); recordPineLog(account,'archive'); comparePineLog(account);
    assert.equal(recordMailDates(account,'captain'),true);
    assert.equal(recordMailDates(account,'captain'),false);
    assert.equal(recordMailDates(account,'archive'),false);
    assert.equal(storyChapter(readBack(account)),4);
    assert.equal(account.offshoreMail.log.mirror.outcome,outcome);
  }
  const account=fresh();
  account.freight.completed=1;
  acceptKeeperLetter(account); recordPineLog(account,'copy'); comparePineLog(account);
  assert.equal(recordMailDates(account,'archive'),true);
  assert.equal(storyChapter(account),4);
  account.offshoreMail.log.mirror={...arrivedMail};
  assert.equal(recordMailDates(account,'captain'),true);
  assert.equal(readBack(account).ninthLight.mail,'captain');
});

test('camp notes can change and story choices never change money, freight or insurance',()=>{
  const account=fresh();
  account.freight.completed=1;
  account.shipyard.sloop={policy:{remaining:3,total:4}};
  const {ninthLight:oldStory,...before}=structuredClone(account);
  assert.equal(oldStory.note,null);
  acceptKeeperLetter(account); recordPineLog(account,'original'); comparePineLog(account);
  recordMailDates(account,'archive');
  assert.equal(leaveCampNote(account,'welcome'),true);
  assert.equal(leaveCampNote(account,'welcome'),false);
  assert.equal(leaveCampNote(account,'weather'),true);
  account.ninthLight.tracking=false;
  const {ninthLight:story,...after}=structuredClone(account);
  assert.deepEqual(after,before);
  assert.equal(story.note,'weather');
  assert.equal(readBack(account).ninthLight.tracking,false);
});

test('account reads reject damaged story values and impossible saved combinations',()=>{
  for (const damage of [
    b=>{b.letter=1;}, b=>{b.tracking='yes';}, b=>{b.pine='wet';}, b=>{b.compared=1;},
    b=>{b.mail=true;}, b=>{b.note='farewell';}, b=>{b.compared=true;},
    b=>{b.mail='archive';}, b=>{b.note='welcome';}, b=>{b.pine='archive';b.note='weather';}
  ]) {
    const account=fresh(); damage(account.ninthLight);
    assert.throws(()=>readBack(account),/第九盏灯/);
  }
  const old=fresh(); delete old.ninthLight.tracking;
  assert.equal(readBack(old).ninthLight.tracking,true);
});

test('migration accepts a real regional sighting before the letter, and keeps it after album removal',()=>{
  const a=fresh(), old=fresh();
  delete old.ninthLight.migration;
  assert.deepEqual(readBack(old).ninthLight.migration,ninthLightBook.fresh().migration);
  const star={source:'note',title:'星潮夜游',clock:'00:42',x:-285412,z:60816,bearing:72};
  const fish={source:'photo',title:'飞鱼掠浪',clock:'14:20',x:-268712,z:55516,bearing:91};
  assert.throws(()=>recordMigrationSighting(a,'star',{...star,x:fish.x,z:fish.z}),/海域/);
  assert.throws(()=>recordMigrationSighting(a,'star',{...star,bearing:360}),/海域/);
  assert.equal(recordMigrationSighting(a,'star',star),true);
  assert.equal(coastalWork(a),'journal','a written field observation is a real voyage accomplishment');
  assert.equal(recordMigrationSighting(a,'star',{...star,bearing:180}),false);
  assert.equal(recordMigrationSighting(a,'fish',fish),true);
  assert.equal(storyChapter(a),1);
  assert.throws(()=>compareMigration(a),/先带/);
  a.freight.completed=1;acceptKeeperLetter(a);recordPineLog(a,'archive');comparePineLog(a);recordMailDates(a,'archive');
  assert.equal(storyChapter(a),4);
  assert.equal(migrationReady(a.ninthLight.migration),true);
  assert.equal(compareMigration(a),true);
  assert.equal(compareMigration(a),false);
  a.journal.photos=[];
  assert.equal(storyChapter(readBack(a)),5);
  assert.deepEqual(readBack(a).ninthLight.migration.star,star);
  assert.deepEqual(readBack(a).ninthLight.migration.fish,fish);
});
test('migration archive is an alternative, and later direct observations can supplement it',()=>{
  const a=fresh();
  assert.throws(()=>readMigrationArchive(a),/日期/);
  a.freight.completed=1;acceptKeeperLetter(a);recordPineLog(a,'archive');comparePineLog(a);recordMailDates(a,'archive');
  assert.throws(()=>compareMigration(a),/先带/);
  assert.equal(readMigrationArchive(a),true);
  assert.equal(readMigrationArchive(a),false);
  assert.equal(compareMigration(a),true);
  const fish={source:'note',title:'飞鱼掠浪',clock:'14:20',x:-268712,z:55516,bearing:91};
  assert.equal(recordMigrationSighting(a,'fish',fish),true);
  assert.equal(readBack(a).ninthLight.migration.archived,true);
  assert.equal(storyChapter(readBack(a)),5);
  const broken=fresh();broken.ninthLight.migration.compared=true;
  assert.throws(()=>readBack(broken),/迁徙图页/);
});

function afterMigration(a) {
  a.freight.completed=1;acceptKeeperLetter(a);recordPineLog(a,'archive');comparePineLog(a);
  recordMailDates(a,'archive');readMigrationArchive(a);compareMigration(a);
}
test('east whale observation can precede the story and enrich archived evidence',()=>{
  const a=fresh(), site=SeaRegions.places.find(p=>p.id==='lantern-gyre');
  const whale={source:'note',title:'鲸背出水',clock:'12:30',x:site.x,z:site.z,bearing:30};
  assert.throws(()=>recordWhaleSighting(a,{...whale,x:SeaRegions.places[0].x,z:SeaRegions.places[0].z}),/海域/);
  assert.equal(recordWhaleSighting(a,whale),true);
  assert.equal(recordWhaleSighting(a,{...whale,bearing:40}),false);
  assert.equal(coastalWork(a),'journal');
  assert.throws(()=>readRouteEvidence(a,'east','field'),/迁徙/);
  afterMigration(a);
  assert.equal(readRouteEvidence(a,'east','archive'),true);
  assert.equal(readRouteEvidence(a,'east','field'),true);
  assert.equal(readRouteEvidence(a,'east','archive'),false);
  assert.equal(compareNorthRoute(a,'east'),true);
  assert.equal(storyChapter(readBack(a)),8);
  assert.deepEqual(readBack(a).ninthLight.routes.whale,whale);
});
test('either route unlocks north and the first comparison survives later enrichment',()=>{
  for (const side of ['east','west']) {
    const a=fresh(); afterMigration(a);
    const coins=a.coins;
    assert.throws(()=>compareNorthRoute(a,side),/先把/);
    assert.throws(()=>readRouteEvidence(a,'west','survey'),/测候/);
    assert.equal(readRouteEvidence(a,side,'archive'),true);
    assert.equal(storyChapter(a),7);
    assert.equal(compareNorthRoute(a,side),true);
    const other=side==='east'?'west':'east';
    assert.equal(readRouteEvidence(a,other,'archive'),true);
    assert.equal(compareNorthRoute(a,other),false);
    assert.equal(readBack(a).ninthLight.routes.north,side);
    assert.equal(a.coins,coins);
  }
});
test('completed weather survey can supply west evidence without settling twice',()=>{
  const a=fresh(); afterMigration(a);
  const survey=a.weatherSurvey, id='squall-observation-v1/'+ 'a'.repeat(32);
  const squall=SeaRegions.places[5];
  survey.receipt={id,port:'cape',gross:260,net:260,reading:{
    id:id+'/reading',site:'south-station',x:squall.x+3100,z:squall.z-4400,
    hour:8,time:10,wind:5,from:90,waves:1,rain:0,fog:0
  }};
  const before=structuredClone(survey), coins=a.coins;
  assert.equal(readRouteEvidence(a,'west','survey'),true);
  assert.equal(readRouteEvidence(a,'west','survey'),false);
  assert.equal(readRouteEvidence(a,'west','archive'),false);
  assert.equal(compareNorthRoute(a,'west'),true);
  assert.deepEqual(readBack(a).weatherSurvey,before);
  assert.equal(a.coins,coins);
});
test('old fourth-chapter saves migrate and damaged route combinations are rejected',()=>{
  const a=fresh(); afterMigration(a); delete a.ninthLight.routes;
  assert.deepEqual(readBack(a).ninthLight.routes,ninthLightBook.fresh().routes);
  for (const damage of [r=>r.north='east',r=>r.east='field',r=>r.west='unknown']) {
    const broken=fresh();afterMigration(broken);damage(broken.ninthLight.routes);
    assert.throws(()=>readBack(broken),/旧航迹/);
  }
});

function northbound(a,side='west') {
  afterMigration(a);readRouteEvidence(a,side,'archive');compareNorthRoute(a,side);
}
const iceReading=(site)=>({x:site.x,z:site.z,clock:'07:40',wind:6,waves:1.2});
test('ice observations are real regional records, independent of quest order',()=>{
  const a=fresh(), old=fresh();delete old.ninthLight.ending;
  assert.deepEqual(readBack(old).ninthLight.ending,ninthLightBook.fresh().ending);
  for (const site of iceStations) assert.equal(atIceStation(site,site.x,site.z),true);
  const [south,west]=iceStations;
  assert.throws(()=>recordIceReading(a,'south',iceReading(west)),/船位/);
  assert.throws(()=>recordIceReading(a,'south',{...iceReading(south),waves:2.31}),/海况/);
  assert.throws(()=>recordIceReading(a,'south',{...iceReading(south),clock:'29:00'}),/海况/);
  assert.equal(recordIceReading(a,'south',iceReading(south)),true);
  assert.equal(recordIceReading(a,'south',{...iceReading(south),wind:8}),false);
  assert.equal(coastalWork(a),'journal');
  assert.throws(()=>readNorthernArchive(a),/北行/);
  northbound(a);
  assert.equal(storyChapter(a),8);
  assert.equal(readNorthernArchive(a),true);
  assert.equal(readNorthernArchive(a),false);
  assert.equal(storyChapter(readBack(a)),9);
  assert.equal(recordIceReading(a,'west',iceReading(west)),true);
  assert.deepEqual(readBack(a).ninthLight.ending.south,iceReading(south));
});
test('the finale can be finished at the public cape without property, and choices remain editable',()=>{
  const a=fresh(), coins=a.coins;
  northbound(a,'east');
  assert.throws(()=>readNorthernArchive(a),/冰缘/);
  recordIceReading(a,'west',iceReading(iceStations[1]));readNorthernArchive(a);
  assert.throws(()=>finishNinthLight(a,'lamp','cape','10:00'),/签收/);
  assert.throws(()=>finishNinthLight(a,'lamp','bay','10:00'),/泊位/);
  assert.equal(finishNinthLight(a,'private','cape','10:00'),true);
  assert.equal(finishNinthLight(a,'private','cape','11:00'),false);
  assert.equal(finishNinthLight(a,'warning','cape','11:00'),true);
  const b=readBack(a);
  assert.equal(b.ninthLight.ending.first.kind,'private');
  assert.equal(b.ninthLight.ending.choice.kind,'warning');
  assert.equal(b.coins,coins);assert.equal(b.homeBay.owned,false);
});
test('an existing home bay lamp is lit atomically, with no purchase or repeat reward',()=>{
  const a=fresh(),coins=a.coins;northbound(a);
  recordIceReading(a,'south',iceReading(iceStations[0]));readNorthernArchive(a);
  a.homeBay.owned=true;
  assert.equal(finishNinthLight(a,'lamp','bay','22:30'),true);
  assert.equal(a.homeBay.lit,true);
  assert.equal(finishNinthLight(a,'lamp','bay','23:00'),false);
  a.homeBay.lit=false;
  assert.equal(finishNinthLight(a,'lamp','bay','23:00'),true);
  assert.equal(a.homeBay.lit,true);assert.equal(readBack(a).coins,coins);
  assert.equal(readBack(a).ninthLight.ending.first.clock,'22:30');
  a.homeBay.lit=false;assert.equal(readBack(a).homeBay.lit,false);
});
test('broken northern or finale records fail the same account validation',()=>{
  for (const change of [e=>e.archive=true,e=>e.south={x:0,z:0},e=>e.choice={kind:'public',place:'cape',clock:'12:00'}]) {
    const a=fresh();northbound(a);change(a.ninthLight.ending);
    assert.throws(()=>readBack(a),/北行与归帆/);
  }
});

test('sextant case: old save migration, early find, archive upgrade and first route preserved',()=>{
  const a=fresh(),old=fresh();delete old.ninthLight.relic;
  assert.equal(readBack(old).ninthLight.relic,null);
  const item={x:-298612,z:59616,clock:'14:30'};
  assert.throws(()=>recordSextantCase(a,{...item,x:0}),/旧匣/);
  assert.equal(recordSextantCase(a,item),true);
  assert.equal(coastalWork(a),'journal');
  assert.equal(recordSextantCase(a,{...item,clock:'15:00'}),false);
  const coins=a.coins,salvage=structuredClone(a.salvage);
  afterMigration(a);readRouteEvidence(a,'east','archive');compareNorthRoute(a,'east');
  assert.equal(readRouteEvidence(a,'west','archive'),true);
  assert.equal(readRouteEvidence(a,'west','relic'),true);
  assert.equal(readRouteEvidence(a,'west','archive'),false);
  assert.equal(readBack(a).ninthLight.routes.north,'east');
  assert.deepEqual(readBack(a).ninthLight.relic,item);
  assert.deepEqual(a.salvage,salvage);assert.equal(a.coins,coins);
  const broken=fresh();afterMigration(broken);
  assert.throws(()=>readRouteEvidence(broken,'west','relic'),/旧匣/);
  broken.ninthLight.routes.west='relic';
  assert.throws(()=>readBack(broken),/旧航迹/);
});

test('record floats require regional sounded manoeuvring water, never an unchecked fallback',()=>{
  for (const site of recordStations) {
    assert.equal(chooseRecordStation(site,()=>false),null);
    assert.equal(chooseRecordStation(site,(x,z,a,b)=>x===a && z===b),null);
    const mark=chooseRecordStation(site,()=>true);
    assert.ok(mark,site.id);
    assert.equal(validStationRecord(site.id,{...mark,clock:'12:10'}),true);
    assert.equal(validStationRecord(site.id,{...mark,x:mark.x+76800,clock:'12:10'}),true);
    assert.equal(validStationRecord(site.id,{...mark,clock:'24:10'}),false);
  }
});
test('early east float copies survive reload and upgrade the archive without replacing the first route',()=>{
  const a=fresh(), east=chooseRecordStation(recordStations[0],()=>true);
  const entry={x:east.x,z:east.z,clock:'09:04'};
  assert.throws(()=>recordStationPage(a,'north',entry),/旧站/);
  assert.equal(recordStationPage(a,'east',entry),true);
  assert.equal(recordStationPage(a,'east',{...entry,clock:'10:05'}),false);
  assert.equal(coastalWork(a),'journal');
  assert.deepEqual(readBack(a).ninthLight.eastStation,entry);
  afterMigration(a);
  assert.equal(readRouteEvidence(a,'east','archive'),true);
  compareNorthRoute(a,'east');
  assert.equal(readRouteEvidence(a,'east','station'),true);
  assert.equal(readRouteEvidence(a,'east','archive'),false);
  assert.equal(readBack(a).ninthLight.routes.north,'east');
  const old=fresh(); delete old.ninthLight.eastStation; delete old.ninthLight.northStation; delete old.ninthLight.northSource;
  assert.equal(readBack(old).ninthLight.northSource,null);
  const damaged=fresh(); afterMigration(damaged); damaged.ninthLight.routes.east='station';
  assert.throws(()=>readBack(damaged),/第九盏灯/);
});
test('north copy upgrades a verified archive without replaying the ending or paying coins',()=>{
  const a=fresh(); afterMigration(a); readRouteEvidence(a,'east','archive');compareNorthRoute(a,'east');
  const site=iceStations[0], mark=chooseRecordStation(recordStations[1],()=>true);
  recordIceReading(a,site.id,{x:mark.x,z:mark.z,clock:'08:00',wind:4,waves:1});
  readNorthernArchive(a); assert.equal(a.ninthLight.northSource,'archive');
  finishNinthLight(a,'private','cape','09:00');
  const before=structuredClone(a);
  assert.equal(recordStationPage(a,'north',{x:mark.x,z:mark.z,clock:'10:00'}),true);
  assert.equal(readNorthernArchive(a),true);
  assert.equal(readNorthernArchive(a),false);
  assert.equal(readBack(a).ninthLight.northSource,'station');
  assert.deepEqual(a.ninthLight.ending,before.ninthLight.ending);
  assert.equal(a.coins,before.coins);
});

test('longisles flying fish: two genuinely separate observations, archive and reload without main story or payment',()=>{
  const a=fresh(), water=SeaRegions.places.find(s=>s.id==='flying-fish');
  const first={source:'note',title:'飞鱼掠浪',clock:'12:00',x:water.x,z:water.z,bearing:350};
  const second={...first,x:first.x+700,clock:'13:00',bearing:10};
  const old=fresh();delete old.ninthLight.longisles;
  assert.deepEqual(readBack(old).ninthLight.longisles,a.ninthLight.longisles);
  assert.throws(()=>fileFishReport(a),/六百米/);
  assert.equal(recordMigrationSighting(a,'fish',first),true);
  assert.equal(recordMigrationSighting(a,'fish',{...first,x:first.x+599}),false);
  assert.equal(recordMigrationSighting(a,'fish',{...first,x:first.x+76800}),false);
  assert.equal(recordMigrationSighting(a,'fish',second),true);
  assert.equal(recordMigrationSighting(a,'fish',{...second,x:second.x+700}),false);
  assert.equal(fishDirectionDifference(first,second),20);
  assert.equal(fileFishReport(a),true);assert.equal(fileFishReport(a),false);
  const b=readBack(a);
  assert.deepEqual(b.ninthLight.migration.fish,first);
  assert.deepEqual(b.ninthLight.longisles.fishSecond,second);
  assert.equal(b.ninthLight.longisles.fishReport,true);
  assert.equal(b.ninthLight.letter,false);assert.equal(b.coins,120);
  b.ninthLight.longisles.fishSecond={...first};
  assert.throws(()=>readBack(b),/长屿/);
});
test('longisles oar: sounded candidates, early recovery, direct or forwarded handover, no repeat economy',()=>{
  assert.equal(chooseOarSite(()=>false),null);
  assert.equal(chooseOarSite((x,z,a,b)=>x===a && z===b),null);
  const p=chooseOarSite(()=>true);assert.ok(p);
  const entry={x:p.x,z:p.z,clock:'14:05'};
  for (const [port,choice] of [['cape','direct'],['home','forward']]) {
    const a=fresh(), before=structuredClone(a.salvage);
    assert.throws(()=>returnOar(a,port),/没找到/);
    assert.throws(()=>recordOar(a,{...entry,x:0}),/木桨/);
    assert.equal(recordOar(a,entry),true);
    assert.equal(recordOar(a,{...entry,clock:'15:00'}),false);
    assert.equal(coastalWork(a),'journal');
    assert.throws(()=>returnOar(a,'elsewhere'),/起航港/);
    assert.equal(returnOar(a,port),true);
    assert.equal(returnOar(a,port==='cape'?'home':'cape'),false);
    const b=readBack(a);
    assert.equal(b.ninthLight.longisles.oarReturn,choice);
    assert.deepEqual(b.ninthLight.longisles.oar,entry);
    assert.deepEqual(b.salvage,before);assert.equal(b.coins,120);
    b.ninthLight.longisles.oar=null;assert.throws(()=>readBack(b),/长屿/);
  }
});

import { choosePassage, passageGates, gateFor, gateDistance, recordPassage, abandonPassage, filePassages, passageSummary } from '../src/harbour/homeward-stories.js';

test('homeward reciprocal passage: surveyed route, real checkpoints, round trip and archive',()=>{
  assert.equal(choosePassage(()=>false),null);
  const id=choosePassage(()=>true);assert.notEqual(id,null);
  const gates=passageGates(id);assert.equal(gateDistance(gates[0],gates[2]),960);
  const old=fresh();delete old.ninthLight.homeward;
  assert.deepEqual(readBack(old).ninthLight.homeward,fresh().ninthLight.homeward);
  let a=fresh();
  const sample=(direction,i,distance,time)=>({...gateFor(id,direction,i),clock:'08:20',time,distance,wind:5,from:10,heading:direction==='north'?0:180,speed:2,sail:.5,ship:'sloop',epoch:0});
  assert.throws(()=>filePassages(a),/往返/);
  assert.throws(()=>recordPassage(a,id,'north',sample('north',1,0,1)),/标记/);
  assert.equal(recordPassage(a,id,'north',sample('north',0,0,1)),1);
  assert.throws(()=>recordPassage(a,id,'south',sample('south',0,0,1)),/下一处/);
  assert.throws(()=>recordPassage(a,id,'north',sample('north',1,100,2)),/接不上/);
  assert.throws(()=>recordPassage(a,id,'north',{...sample('north',1,480,2),epoch:1}),/接不上/);
  a=readBack(a);
  assert.equal(recordPassage(a,id,'north',sample('north',1,520,100)),2);
  assert.equal(recordPassage(a,id,'north',sample('north',2,1050,200)),3);
  assert.equal(coastalWork(a),'journal');
  assert.throws(()=>recordPassage(a,id,'north',sample('north',0,1200,201)),/下一处/);
  assert.equal(recordPassage(a,id,'south',sample('south',0,1050,201)),1);
  assert.equal(abandonPassage(a),true);assert.equal(a.ninthLight.homeward.legs.length,1);
  assert.equal(recordPassage(a,id,'south',sample('south',0,1050,202)),1);
  assert.equal(recordPassage(a,id,'south',sample('south',1,1600,300)),2);
  assert.equal(recordPassage(a,id,'south',sample('south',2,2100,400)),3);
  assert.deepEqual(passageSummary(a.ninthLight.homeward.legs[0]).angles,[10,10,10]);
  assert.deepEqual(passageSummary(a.ninthLight.homeward.legs[1]).angles,[-170,-170,-170]);
  assert.equal(filePassages(a),true);assert.equal(filePassages(a),false);
  assert.equal(readBack(a).ninthLight.homeward.filed,true);
  assert.equal(a.coins,120);assert.equal(a.ninthLight.letter,false);
  a.ninthLight.homeward.legs[1].samples[1].distance=1100;
  assert.throws(()=>readBack(a),/两程航记/);
});
