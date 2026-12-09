import { Ledger } from '../storage/ledger.js';
import { PortOffice } from './port-office.js';
import { Chart, bearingDeg } from '../navigation/chart.js';
import { UI } from '../ui/hud.js';
import { byId, officeIcon, setReadout } from '../ui/dom.js';
import { CampShore } from '../camping/shore.js';
import { Boat } from '../vessels/boat-state.js';
import { Weather } from '../world/weather.js';
import { Waves } from '../world/waves.js';
import { Globe, DEPARTURE, homeBayBerth } from '../world/geography.js';
import { underway } from '../voyage/routes.js';
import { VoyageSurvival } from '../voyage/survival.js';
import { Fishing } from '../fishing/angling.js';
import { TempleView } from '../voyage/temple-view.js';
import { SailTrial } from '../navigation/pilotage.js';
import { HomeBay } from '../voyage/home-bay.js';
import { shipClock } from '../input/helm.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import {
  ninthLightBook, coastalWork, acceptKeeperLetter, recordPineLog,
  comparePineLog, recordMailDates, leaveCampNote, storyChapter
} from './ninth-light-book.js';
import { migrationReady, readMigrationArchive, compareMigration, readRouteEvidence, compareNorthRoute,
  iceStations, atIceStation, iceReady, recordIceReading, readNorthernArchive, finishNinthLight } from './ninth-light-book.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { relicSite } from './ninth-light-relic.js';
import { stationMark } from './ninth-light-stations.js';
import { ninthLightText as words } from './ninth-light-text.js';
import { fishSpan, fishSeparation, fishDirectionDifference, fileFishReport, oarMark, returnOar } from './longisles-stories.js';

import { S } from '../voyage/state.js';
import { gateFor, gateDistance, passageSite, gateRadius, recordPassage, abandonPassage, filePassages, passageSummary } from './homeward-stories.js';

const chapters=['靠海而生','岛上的一夜','云镜海的邮差','潮声里的星光','旧航迹的两端','风暴海峡','海图之外','世界尽头的冰川','归帆'];
const endingNames={private:'只留在自己的手记',public:'留一份航海记录',warning:'留一条避冰提醒',lamp:'点亮归帆湾的灯'};
const pineNames={original:'松岛原件',copy:'松岛亲手抄页',archive:'灯岬旧抄本'};
const mailNames={captain:'阿穗核对的信封',archive:'港口交接抄录'};

function text(parent,value,className='') {
  for (const line of Array.isArray(value)?value:[value]) {
    const p=document.createElement('p');
    p.className=className; p.textContent=line; parent.append(p);
  }
}
function heading(parent,label,level='h4') {
  const h=document.createElement(level); h.textContent=label; parent.append(h);
}
function actions(parent) {
  const group=document.createElement('div'); group.className='survey-office-actions';
  parent.append(group); return group;
}
function button(parent,key,label,click,disabled=false) {
  const control=document.createElement('button');
  control.type='button'; control.dataset.officeKey='story-'+key;
  control.textContent=label; control.disabled=disabled; control.onclick=click;
  parent.append(control); return control;
}

// The story uses the existing harbour, camping, survey and home bay systems.
// Only deliberate story actions write the account; opening a page never does.
const NinthLight={
  ...ninthLightBook,
  station:{tab:'story',group:'aboard',label:'第九盏灯',short:'旧事',icon:'book'},
  openPages:new Set(),
  get book() { return Ledger.state.ninthLight; },
  requirePort() {
    if (!PortOffice.atPort()) throw Error('靠港后再把纸页摊开。');
  },
  atPineLog() {
    return CampShore.active && CampShore.site.id==='windcut-pines' && CampShore.distanceTo(-1.3,2.25)<=2.4;
  },
  requirePineLog() {
    if (!this.atPineLog()) throw Error('走到松岛天幕的木凳旁，再翻这本手记。');
  },
  accept() {
    return Ledger.change(account=>{
      this.requirePort();
      return acceptKeeperLetter(account)?'老周的信已夹进手记。':'这封信已经收好了。';
    });
  },
  findPine(source) {
    return Ledger.change(account=>{
      if (source==='archive') {
        PortOffice.requirePort('cape');
        if (!account.ninthLight.letter) throw Error('先读老周留下的信。');
      } else this.requirePineLog();
      const changed=recordPineLog(account,source);
      if (!changed) return '这一页已经收在手记里。';
      return source==='original'?'手记已装进防水袋，旧油布折好留在凳下。':
        source==='copy'?'你把整页抄完，原件重新裹进油布。':'旧抄本已收好，页角记着灯岬的档号。';
    });
  },
  compare() {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return comparePineLog(account)?'值夜簿的页码与四十七号邮袋，已记在同一页。':'这两页已经对过了。';
    });
  },
  mail(source) {
    return Ledger.change(account=>{
      if (source==='archive') PortOffice.requirePort('cape');
      else this.requirePort();
      return recordMailDates(account,source)?'旧落款和这次交接的邮戳，都记下来了。':'两枚日期已经记下了。';
    });
  },
  migrationArchive() {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return readMigrationArchive(account)?'旧图已夹进手记。':'这张旧图已经收好了。';
    });
  },
  compareMigration() {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return compareMigration(account)?'伊莱在旧航迹旁画了两道铅笔线。':'这页图已经对过了。';
    });
  },
  routeEvidence(side,source) {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return readRouteEvidence(account,side,source)?(side==='east'?(source==='station'?'浮翠抄页已与灯岬留底对上。':'旧邮站登记已夹进手记。'):source==='relic'?'旧匣上的船队号与救援回执对上了。':'旧救援回执已夹进手记。'):'这份纸页已经收好了。';
    });
  },
  northRoute(side) {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return compareNorthRoute(account,side)?'伊莱把北行航迹描进了海图。':'北行航迹已经记好了。';
    });
  },
  iceBlock(site) {
    const x=Weather.absX(), z=Weather.absZ();
    if (!atIceStation(site,x,z)) return '先驶入冰缘测候区。';
    if (!underway || !VoyageSurvival.canAct || Fishing.phase!=='off' || TempleView.active || CampShore.active || SailTrial.phase==='sailing')
      return '回到船上，收好手边的东西再记录。';
    if (Weather.ovr!==-1 || Weather.preview.amount>.02) return '等自然天气恢复。';
    if (Boat.ground || !Globe.clearLeg(x,z,x,z)) return '离开浅水，找一处开阔水面。';
    if (Math.hypot(Boat.u,Boat.v)>2.5) return '收一点帆，降到约五节以下。';
    if (Waves.Hs>2.3) return '浪还太大，先等一等或往外海走。';
    return '';
  },
  iceMark(site) {
    // Locate a sounded point inside the area, not the glacier or its beach.
    for (const [dx,dz] of [[0,0],[-120,0],[120,0],[0,-120],[0,120],[-120,-120],[120,-120],[-120,120],[120,120]]) {
      const x=site.x+dx,z=site.z+dz;
      if (atIceStation(site,x,z) && Globe.clearLeg(x,z,x,z)) return {
        id:'ice-'+site.id,kind:'sounding',name:site.name+'测候区',x,z,R:8,radius:site.radius,
        description:'冰川外围水域。低速、浪高不超过 2.3 米时记下实况。'
      };
    }
    return null;
  },
  observeIce(id) {
    return Ledger.change(account=>{
      const site=iceStations.find(s=>s.id===id), blocked=this.iceBlock(site);
      if (blocked) throw Error(blocked);
      const x=Globe.xNear(Weather.absX(),DEPARTURE.x),z=Weather.absZ(),clock=shipClock();
      return recordIceReading(account,id,{x,z,clock,wind:Math.hypot(...Boat.tw),waves:Waves.Hs})?
        '船位、风和浪都记下了。':'这页实况已经收在手记里。';
    });
  },
  northernArchive() {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return readNorthernArchive(account)?'最后手记和南归签收条已经夹好。':'这两页纸已经收好了。';
    });
  },
  endingPlace() {
    if (!VoyageSurvival.canAct || CampShore.active) return null;
    if (HomeBay.held || HomeBay.anchored) return 'bay';
    if (PortOffice.atPort()?.id==='cape' && Math.hypot(Boat.u,Boat.v)<=.72 && Boat.area<=.10 && !Boat.ground) return 'cape';
    return null;
  },
  finish(kind) {
    return Ledger.change(account=>{
      const place=this.endingPlace();
      if (!place) throw Error('在灯岬收帆停稳，或系好归帆湾的浮标，再整理手记。');
      return finishNinthLight(account,kind,place,shipClock())?
        (kind==='lamp'?'归帆湾的灯已点亮。':'最后一页已经写好。'):'这一页没有改动。';
    });
  },
  leaveNote(note) {
    return Ledger.change(account=>{
      this.requirePineLog();
      return leaveCampNote(account,note)?'便条压在油布底下。':'这张便条还在原处。';
    });
  },
  toggleTracking() {
    return Ledger.change(account=>{
      account.ninthLight.tracking=!account.ninthLight.tracking;
      return account.ninthLight.tracking?'下次靠港时，柜台会提醒这件旧事。':'纸页仍收在手记里，想看时再翻。';
    });
  },
  mark(id) {
    UI.locateOnChart(Chart.places.find(place=>place.id===id));
  },
  quayNotice(port) {
    if (!port || !this.book.tracking || this.book.ending.choice || !this.book.letter && !coastalWork(Ledger.state)) return null;
    const detail=!this.book.letter?'灯时表里夹着老周留给你的信。':
      !this.book.pine?'松岛木凳旁的旧手记，还没翻过。':
      !this.book.compared?'带来的纸页可以和灯岬值夜簿对一对。':
      !this.book.mail?'四十七号邮袋的去处，在海上邮栈。':
      this.book.ending.archive?'回到灯岬或归帆湾，给手记写完最后一页。':
      this.book.routes.north?(iceReady(this.book.ending)?'冰缘的实况可以带给灯岬的伊莱。':'北行航迹还夹在手记里。'):
      this.book.routes.east || this.book.routes.west?'伊莱在灯岬等着核对北行航迹。':
      this.book.migration.compared?'旧邮站登记和救援回执留在灯岬。':
      migrationReady(this.book.migration)?'伊莱在灯岬等着对一对那页图。':'信背的鱼群记号，伊莱在灯岬认得。';
    return {key:'open-story',action:'翻开手记',detail};
  },
  mountCamp(parent) {
    const group=document.createElement('div'), control=document.createElement('button');
    control.id='ninth-light-pine-open'; control.type='button';
    control.onclick=()=>PortOffice.open('story');
    group.append(control); parent.append(group);
    this.camp={group,control}; this.syncCamp();
  },
  syncCamp() {
    if (!this.camp) return;
    this.camp.group.hidden=!this.atPineLog();
    setReadout(this.camp.control,this.book.pine==='original'?'看看留在木凳下的油布':
      this.book.pine==='copy'?'再翻木凳下的手记':'查看木凳下的手记');
  },
  leaveCamp() {
    this.camp.group.remove(); this.camp=null;
  },
  paper(parent,id,title,body,source='') {
    const page=document.createElement('details'), label=document.createElement('summary');
    page.className='story-paper'; page.open=this.openPages.has(id);
    page.ontoggle=()=>{
      if (!page.isConnected) return;
      if (page.open) this.openPages.add(id); else this.openPages.delete(id);
    };
    label.textContent=title; label.dataset.officeKey='story-page-'+id; page.append(label);
    if (source) text(page,source,'story-source');
    text(page,body); parent.append(page); return page;
  },
  office(root,port) {
    const account=Ledger.state, book=this.book, chapter=storyChapter(account);
    const section=document.createElement('section');
    section.className='ninth-light'; root.append(section);
    if (CampShore.active) {
      byId('office-title').textContent='松岛手记';
      byId('office-place').textContent='手记 · 岸上';
      const close=PortOffice.panel.querySelector('.panel-close');
      close.lastElementChild.textContent='回到营地'; close.setAttribute('aria-label','回到营地');
    }
    const title=document.createElement('h3'); title.className='freight-section-title';
    title.append(officeIcon('book'),'第九盏灯'); section.append(title);
    if (isVoyagePreview()) text(section,'独立试航手记','story-source');
    const run=action=>PortOffice.run(action);
    const current=document.createElement('article'); current.className='story-current'; section.append(current);
    heading(current,chapter===9?'终章 · 归帆':chapter===5?'第五、六章 · 旧航迹的两端':'第'+chapter+'章 · '+chapters[chapter-1]);
    if (!book.letter) {
      text(current,port?words.intro:'老周的信留在港务柜台。下次靠港时，可以问问。');
      const work=coastalWork(account);
      if (work && port) text(current,words[{freight:'workFreight',mail:'workMail',salvage:'workSalvage',fish:'workFish',journal:'workJournal'}[work]]);
      if (!work) text(current,'先跑一趟船，带点鱼获回来，或在图册里留下一份见闻。回港时再来看看。');
      button(actions(current),'accept','收下老周的信',()=>run(()=>this.accept()),!port || !work);
      const ways=actions(current);
      button(ways,'freight','看看港务委托',()=>PortOffice.visit('freight'));
      button(ways,'fishing','问问饭馆鱼况',()=>PortOffice.visit('market'));
      button(ways,'journal','翻开航海图册',()=>PortOffice.visit('journal'));
    } else if (!book.compared) {
      if (!book.pine) {
        text(current,words.letter);
        text(current,'驶往风剪松岛的背风锚位，收帆抛锚后登岸。木凳在林边天幕底下。');
        const choices=actions(current);
        button(choices,'pine-map','在海图标出松岛',()=>this.mark('pine-camp'));
        button(choices,'pine-archive','查灯岬旧抄本',()=>run(()=>this.findPine('archive')),port?.id!=='cape');
        if (port?.id!=='cape') button(choices,'cape-map','标出灯岬港',()=>this.mark('cape'));
      } else {
        if (port?.id==='cape') text(current,words[{original:'compareOriginal',copy:'compareCopy',archive:'compareArchive'}[book.pine]]);
        text(current,'把纸页带到灯岬，查同一夜的值灯记录。');
        const choices=actions(current);
        button(choices,'compare','与灯岬值夜簿对照',()=>run(()=>this.compare()),port?.id!=='cape');
        button(choices,'cape-map','在海图标出灯岬',()=>this.mark('cape'));
      }
    } else if (!book.mail) {
      const delivered=account.offshoreMail.log.mirror;
      if (delivered) {
        if (port) {
          text(current,delivered.outcome==='tow'?words.mailTow:words.mailRide);
          text(current,words.mailCaptain);
          this.dateCards(current);
        } else text(current,'阿穗和信袋已经回港。下次靠岸时，找她核对旧信的落款。');
        button(actions(current),'mail-captain','请阿穗核对，记下两枚日期',()=>run(()=>this.mail('captain')),!port);
      } else {
        text(current,words.mailWaiting);
        const choices=actions(current);
        button(choices,'mail-desk','去海上邮栈',()=>PortOffice.visit('mail'));
        button(choices,'mail-archive','读港口交接抄录',()=>run(()=>this.mail('archive')),port?.id!=='cape');
        if (port?.id!=='cape') button(choices,'cape-map','在海图标出灯岬',()=>this.mark('cape'));
        this.paper(current,'mail-copy','港口抄录中记下的两枚印记',words.mailArchive,'灯岬邮务留存 · 抄录');
      }
    } else {
      text(current,words.mailRecorded);
      const page=book.migration;
      if (!page.compared) {
        text(current,words.afterMail);
        text(current,words.migrationIntro);
        text(current,'星潮海选晴朗的夜，长屿水道选风浪较小的白天。举镜对准近处的游鱼，拍进图册，或只记一页见闻。两处任选其一。');
        const choices=actions(current);
        button(choices,'star-map','标出星潮海',()=>this.mark('star-tide'));
        button(choices,'fish-map','标出长屿水道',()=>this.mark('flying-fish'));
        button(choices,'journal','翻开航海图册',()=>PortOffice.visit('journal'));
        if (!page.archived) button(choices,'migration-archive','读伊莱留在灯岬的旧图',()=>run(()=>this.migrationArchive()),port?.id!=='cape');
        if (migrationReady(page)) button(choices,'migration-compare','在灯岬对照迁徙图页',()=>run(()=>this.compareMigration()),port?.id!=='cape');
        if (port?.id!=='cape') button(choices,'cape-map','标出灯岬港',()=>this.mark('cape'));
      } else {
        this.routeOffice(current,account,port,run);
      }
      const choices=actions(current);
      if (book.mail==='archive' && account.offshoreMail.log.mirror) {
        text(current,words.mailCaptain);
        button(choices,'mail-captain','再请阿穗核对原封',()=>run(()=>this.mail('captain')),!port);
      }
    }

    if (!book.routes.north && iceStations.some(site=>atIceStation(site,Weather.absX(),Weather.absZ()))) {
      const field=document.createElement('article'); field.className='story-current'; section.insertBefore(field,current);
      heading(field,'冰缘见闻'); this.iceOffice(field,account,run);
    }
    if (this.atPineLog()) {
      const found=document.createElement('article'); found.className='story-current story-camp'; section.insertBefore(found,current);
      heading(found,words.pineTitle);
      if (!book.pine || book.pine==='archive') {
        text(found,words.pineFound);
        text(found,words.pinePage,'story-handwriting'); text(found,words.pineMargin,'story-source');
        const choices=actions(found);
        button(choices,'pine-original','把原件带回灯岬',()=>run(()=>this.findPine('original')));
        button(choices,'pine-copy','抄下整页，把原件放好',()=>run(()=>this.findPine('copy')));
      } else {
        text(found,book.pine==='original'?words.pineAfterOriginal:words.pineAfterCopy);
        heading(found,'火塘旁的第二把椅子');
        text(found,words.noteIntro);
        if (book.note) text(found,book.note==='welcome'?words.noteWelcome:words.noteWeather,'story-handwriting');
        const choices=actions(found);
        button(choices,'note-welcome','留一句招呼',()=>run(()=>this.leaveNote('welcome')),book.note==='welcome');
        button(choices,'note-weather','留一句风雨提醒',()=>run(()=>this.leaveNote('weather')),book.note==='weather');
      }
    }

    this.longislesOffice(section,account,port,run);
    this.homewardOffice(section,account,port,run);
    const collected=document.createElement('div'); collected.className='story-collected'; section.append(collected);
    heading(collected,'夹在手记里的纸页');
    if (book.letter) this.paper(collected,'letter',words.letterTitle,words.letter,'老周的信');
    if (book.pine) {
      this.paper(collected,'pine',words.pineTitle,[words.pinePage,words.pineMargin],pineNames[book.pine]);
      const sourceText=book.pine==='original'?words.pineOriginal:book.pine==='copy'?words.pineCopy:words.pineArchive;
      this.paper(collected,'pine-source','这页纸的来处',sourceText,pineNames[book.pine]);
    }
    if (book.compared) {
      this.paper(collected,'comparison','与值夜簿对过的一页',words.comparison,'灯岬值夜簿');
      this.paper(collected,'light','问起那一点海光',words.compareLight,'老周');
      this.paper(collected,'bag','问起四十七号邮袋',words.compareBag,'老周');
    }
    if (book.mail) {
      this.paper(collected,'mail','两枚日期',[words.mailOldDate,words.mailNewDate,words.mailRecorded],mailNames[book.mail]);
      if (book.mail==='archive') this.paper(collected,'mail-source','这封信的抄录来源',words.mailArchive,mailNames.archive);
    }
    const migration=book.migration;
    for (const [kind,label] of [['star','星潮海'],['fish','长屿水道']]) {
      const entry=migration[kind];
      if (!entry) continue;
      this.paper(collected,'migration-'+kind,entry.title,
        [label+' · '+entry.clock+' · '+VoyageLog.coordinates(entry.x,entry.z),
          '镜内游向约 '+String(entry.bearing).padStart(3,'0')+'°。'],
        entry.source==='photo'?'亲历 · 摄影记录':'亲历 · 观察笔记');
      button(actions(collected),'migration-mark-'+kind,'标记这次见闻的船位',()=>UI.locateOnChart({
        id:'migration-'+kind,kind:'sounding',name:entry.title,x:entry.x,z:entry.z,R:8,radius:25,description:label+' · '+entry.clock
      }));
    }
    if (migration.archived) this.paper(collected,'migration-archive','旧船队的迁徙图',words.migrationArchive,'灯岬旧档 · 伊莱抄录');
    if (migration.compared) this.paper(collected,'migration-compared','对过的两条旧航迹',
      [words.migrationCompare,words.migrationEast,words.migrationWest],'灯岬 · 伊莱');
    this.routePapers(collected,account);
    this.endingPapers(collected,account);
    if (book.note) this.paper(collected,'note','留在木凳下的便条',
      book.note==='welcome'?words.noteWelcome:words.noteWeather,'你在风剪松岛留下的字');
    if (!book.letter && !book.pine && !migrationReady(migration) && !iceReady(book.ending)) text(collected,'纸页还空着。');
    if (book.letter || book.pine || migrationReady(migration)) {
      button(actions(section),'track',book.tracking?'收起靠港提醒':'恢复靠港提醒',()=>run(()=>this.toggleTracking()));
    }
  },
  longislesOffice(parent,account,port,run) {
    const state=account.ninthLight.longisles, first=account.ninthLight.migration.fish, second=state.fishSecond;
    const section=document.createElement('article'); section.className='story-current'; parent.append(section);
    heading(section,'长屿水道 · 航途短篇');
    const fish=this.paper(section,'longisles-fish','飞鱼经过的航线 · '+(state.fishReport?'已归档':second?'待回港':first?'已记一处':'尚未记录'),
      '伊莱在一张空海图上画了两个小圈。「同一处看得再多，也是同一处。你去长屿时，隔一段水再看一次，记船位和游向。我想把这两页放在一起。」');
    text(fish,'两处相隔至少 '+fishSpan+' 米。举镜拍摄或只记见闻；没遇到飞鱼，改天再来。');
    const fishActions=actions(fish);
    button(fishActions,'longisles-fish-map','标出长屿水道',()=>this.mark('flying-fish'));
    button(fishActions,'longisles-fish-journal','翻开航海图册',()=>PortOffice.visit('journal'));
    for (const [index,entry] of [first,second].entries()) {
      if (!entry) continue;
      text(fish,'第 '+(index+1)+' 处 · '+entry.clock+' · '+VoyageLog.coordinates(entry.x,entry.z)+' · 镜内游向 '+String(entry.bearing).padStart(3,'0')+'°','story-source');
      button(actions(fish),'longisles-fish-point-'+index,'标出第 '+(index+1)+' 处船位',()=>UI.locateOnChart({
        id:'longisles-fish-'+index,kind:'sounding',name:'飞鱼见闻 '+(index+1),x:entry.x,z:entry.z,R:8,radius:25,description:'观察时的船位，不是鱼群航线。'
      }));
    }
    if (second) {
      text(fish,'两处船位相隔 '+Math.round(fishSeparation(first,second))+' 米，镜内游向相差 '+fishDirectionDifference(first,second)+'°。');
      if (!state.fishReport) {
        button(actions(fish),'longisles-fish-report','请伊莱把两页合在一起',()=>run(()=>Ledger.change(draft=>{
          PortOffice.requirePort('cape');
          return fileFishReport(draft)?'飞鱼的两处见闻已夹入航海手记。':'这张图已经画好了。';
        })),port?.id!=='cape');
        if (port?.id!=='cape') button(actions(fish),'longisles-fish-cape','标出灯岬港',()=>this.mark('cape'));
      } else text(fish,'伊莱在两处船位旁各画了一支短箭头。「先这样留着。下回有人去，再添一笔。」图页留在你的手记里。','story-handwriting');
    }
    const oar=this.paper(section,'longisles-oar','潮道里的木桨 · '+(state.oarReturn?'已交还':state.oar?'已捞起':'寻物口信'),
      '灯岬柜台上有张失物条：长屿水道丢了一支木桨，桨柄刻着两道横线，缠着褪色的布。沈木在下面添了一行：「别往浅礁里追，桨丢了还能再削。」');
    if (!state.oar) {
      const mark=oarMark();
      if (mark) button(actions(oar),'longisles-oar-map','标出可能漂过的水域',()=>UI.locateOnChart(mark));
      text(oar,'从舷侧低速伸钩。若浪大，先离开浅水，等海面平些。');
    } else {
      text(oar,'桨柄上的两道刻痕都在，布条泡得发白。'+state.oar.clock+' · '+VoyageLog.coordinates(state.oar.x,state.oar.z),'story-source');
      if (!state.oarReturn) {
        text(oar,'可交给灯岬船匠，也可在起航港托柜台转交。');
        const choices=actions(oar);
        if (port) button(choices,'longisles-oar-return',port.id==='cape'?'把桨交给沈木':'托起航港柜台转交',()=>run(()=>Ledger.change(draft=>{
          PortOffice.requirePort(port.id);
          return returnOar(draft,port.id)?'木桨交出去了，失物条已收好。':'木桨已经交还。';
        })));
        button(choices,'longisles-oar-home','标出起航港',()=>this.mark('home'));
        button(choices,'longisles-oar-cape','标出灯岬港',()=>this.mark('cape'));
      } else text(oar,state.oarReturn==='direct'?'沈木把湿桨立在门外，指了指桨柄。「是这支。人家左手劲小，刻两道线就知道握在哪儿。」他把失物条还给你。':'柜台把桨裹进麻布，系好去灯岬的木签。「下班船就带过去。」你收下签条的副联。','story-handwriting');
    }
  },
  passageBlock(gate) {
    if (!gate || gateDistance({x:Weather.absX(),z:Weather.absZ()},gate)>gateRadius) return '先驶到海图标记附近。';
    if (isVoyagePreview() || !underway || !VoyageSurvival.canAct || CampShore.active ||
      TempleView.active || Fishing.phase!=='off' || SailTrial.phase==='sailing') return '回到正式航行再记。';
    if (Weather.ovr!==-1 || Weather.preview.amount>.02) return '等自然天气恢复。';
    const x=Weather.absX(),z=Weather.absZ();
    if (Boat.ground || !Globe.clearLeg(x,z,x,z)) return '离开浅水，找一处开阔水面。';
    return '';
  },
  observePassage(id,direction) {
    const expected=JSON.stringify(this.book.homeward);
    return Ledger.change(account=>{
      const state=account.ninthLight.homeward;
      if (JSON.stringify(state)!==expected) throw Error('航记已更新，请重新翻开这一页。');
      if (account.navigation.epoch!==VoyageSurvival.epoch || account.fleet.active!==Boat.ship.id)
        throw Error('船况已变，回到船上再记。');
      if (id!== (state.site ?? passageSite())) throw Error('这条航线还没测好。');
      const gate=gateFor(id,direction,state.active?.samples.length ?? 0), blocked=this.passageBlock(gate);
      if (blocked) throw Error(blocked);
      const wind=Math.hypot(...Boat.tw);
      const count=recordPassage(account,id,direction,{
        x:Globe.xNear(Weather.absX(),DEPARTURE.x),z:Weather.absZ(),clock:shipClock(),
        time:S.wt,distance:S.dist,wind,from:wind<.7?null:bearingDeg(Math.atan2(Boat.tw[0],-Boat.tw[1])),
        heading:bearingDeg(-Boat.heading),speed:Math.hypot(Boat.u,Boat.v),sail:Boat.area,
        ship:Boat.ship.id,epoch:VoyageSurvival.epoch
      });
      return count===3?'这一程记齐了。':'风和船位已记下，接着去下一处。';
    });
  },
  homewardOffice(parent,account,port,run) {
    const state=account.ninthLight.homeward;
    const section=document.createElement('article'); section.className='story-current'; parent.append(section);
    heading(section,'回帆海盆 · 航途短篇');
    const page=this.paper(section,'homeward-wind','同一条路，两种风 · '+(state.filed?'已归档':state.legs.length===2?'待回港':state.active?'航行中':state.legs.length?'还差返程':'阿岚的航记'),
      '阿岚把尺子横在海图上。「回帆海盆有段开阔水面。我去的时候几乎没动舵，回来却换了好几次舷。你若路过，从两头各跑一遍，帮我记记风。」');
    const id=state.site ?? passageSite();
    if (id===null) {text(page,'这段水道暂未测出合适的净空。先留着这张纸。');return;}
    text(page,'南、北端相距960米，中间记一次。可以换舷绕行、暂停或择日再走；不用赶时间。两程都记好后带回灯岬。');
    for (const leg of state.legs) {
      const result=passageSummary(leg), label=leg.direction==='north'?'北行':'南行';
      text(page,label+' · 实航 '+Math.round(result.distance)+' 米 · 首末船位相距 '+Math.round(result.direct)+' 米','story-source');
      for (const [i,sample] of leg.samples.entries()) {
        const angle=result.angles[i];
        text(page,sample.clock+' · '+VoyageLog.coordinates(sample.x,sample.z)+' · '+(angle===null?'风微':Math.round(sample.wind*1.944)+'节，航线'+(angle<0?'左':'右')+Math.round(Math.abs(angle))+'°来风')+' · 船首 '+Math.round(sample.heading)+'° · 船速 '+(sample.speed*1.944).toFixed(1)+'节 · 帆量 '+Math.round(sample.sail*100)+'%','story-source');
        button(actions(page),'homeward-point-'+leg.direction+'-'+i,'标出'+label+'第'+(i+1)+'处船位',()=>UI.locateOnChart({
          id:'homeward-log-'+leg.direction+'-'+i,kind:'sounding',name:label+'见闻 '+(i+1),x:sample.x,z:sample.z,R:8,radius:25,description:sample.clock
        }));
      }
    }
    if (state.active) {
      text(page,'本程已记 '+state.active.samples.length+'/3 处。');
      const last=state.active.samples.at(-1);
      if (last.ship!==Boat.ship.id || last.epoch!==VoyageSurvival.epoch)
        text(page,'这次换了船或航程已中断。前一程的记录还在，可重记这一程。');
      button(actions(page),'homeward-restart','重新记这一程',()=>run(()=>Ledger.change(draft=>{
        if (JSON.stringify(draft.ninthLight.homeward.active)!==JSON.stringify(state.active))
          throw Error('航记已更新，请重新翻开这一页。');
        return abandonPassage(draft)?'这一程的草稿已收起。':'没有未完的航记。';
      })));
    }
    if (state.legs.length<2) {
      const directions=state.active?[state.active.direction]:['north','south'].filter(d=>!state.legs.some(l=>l.direction===d));
      for (const direction of directions) {
        const gate=gateFor(id,direction,state.active?.samples.length ?? 0), blocked=this.passageBlock(gate);
        const label=direction==='north'?'北行':'南行';
        const controls=actions(page);
        button(controls,'homeward-map-'+direction,'标出'+label+'下一处 · '+gate.name.split(' · ')[1],()=>UI.locateOnChart(gate));
        button(controls,'homeward-record-'+direction,'记下'+label+'这一处',()=>run(()=>this.observePassage(id,direction)),!!blocked);
        if (blocked) text(page,blocked,'story-source');
      }
    } else if (!state.filed) {
      button(actions(page),'homeward-cape','标出灯岬港',()=>this.mark('cape'));
      button(actions(page),'homeward-file','给阿岚看两程航记',()=>run(()=>Ledger.change(draft=>{
        PortOffice.requirePort('cape');
        return filePassages(draft)?'两程航记夹在了一起。':'这两页已经收好了。';
      })),port?.id!=='cape');
    } else text(page,'阿岚把两页纸并排摆好。「下回我跑这段，先看看风，再看看你的航记。」她把尺子收回抽屉。两程的船位和风都留在手记里。','story-handwriting');
  },
  routeOffice(parent,account,port,run) {
    const routes=account.ninthLight.routes, cape=port?.id==='cape';
    if (routes.north) {
      this.endingOffice(parent,account,port,run);
      const old=document.createElement('details'), summary=document.createElement('summary');
      summary.textContent='再看看东、西两条旧航迹'; summary.dataset.officeKey='story-remaining-routes'; old.className='story-paper'; old.append(summary);
      old.open=this.openPages.has('remaining-routes');
      old.ontoggle=()=>{if(old.isConnected) {if(old.open)this.openPages.add('remaining-routes');else this.openPages.delete('remaining-routes');}};
      parent.append(old); parent=old;
    }
    if (!cape) button(actions(parent),'cape-map','标出灯岬港',()=>this.mark('cape'));
    heading(parent,'第五章 · 鲸群经过的地方');
    text(parent,words.migrationEast);
    text(parent,routes.whale?words.whaleReturn:words.whaleRequest);
    const east=actions(parent);
    button(east,'east-map','标出南回海盆',()=>this.mark('lantern-gyre'));
    button(east,'atoll-map','标出浮翠环礁',()=>this.mark('verdant-atoll'));
    button(east,'journal','翻开航海图册',()=>PortOffice.visit('journal'));
    const station=stationMark('east');
    if (!account.ninthLight.eastStation) {
      text(parent,words.eastStationRequest);
      if (station) button(east,'east-station-map','标出浮翠登记浮标',()=>UI.locateOnChart(station));
    } else {
      text(parent,words.eastStationRead);
      if (routes.east!=='station') button(east,'east-station','与伊莱核对浮翠抄页',()=>run(()=>this.routeEvidence('east','station')),!cape);
      else text(parent,words.eastStationReturn);
    }
    if (routes.whale && !['field','station'].includes(routes.east))
      button(east,'east-field','让伊莱对照鲸群见闻与旧登记',()=>run(()=>this.routeEvidence('east','field')),!cape);
    if (!routes.east) button(east,'east-archive','查灯岬留存的旧邮站登记',()=>run(()=>this.routeEvidence('east','archive')),!cape);
    if (routes.east) text(parent,words.eastRegister);
    heading(parent,'第六章 · 风暴海峡');
    text(parent,words.migrationWest);
    text(parent,account.weatherSurvey.receipt?words.surveyReturn:words.surveyRequest);
    const west=actions(parent);
    button(west,'swell-map','标出回帆海盆',()=>this.mark('rose-swell'));
    button(west,'west-map','标出风暴海峡',()=>this.mark('squall-passage'));
    button(west,'survey-desk','翻开外海测候簿',()=>PortOffice.visit('weather-survey'));
    if (!account.ninthLight.relic) {
      text(parent,words.relicRequest);
      const mark=relicSite();
      if (mark) button(west,'relic-map','标出渔船留下的红浮标',()=>UI.locateOnChart(mark));
      else text(parent,'这片水暂未找到安全的靠近点。也可走测候或旧档路线。','story-source');
    } else {
      text(parent,words.relicFound);
      if (routes.west!=='relic') button(west,'west-relic','请沈木辨认六分仪旧匣',()=>run(()=>this.routeEvidence('west','relic')),!cape);
      else text(parent,words.relicCompared);
    }
    if (account.weatherSurvey.receipt && !['survey','relic'].includes(routes.west))
      button(west,'west-survey','请沈木对照测候簿与旧回执',()=>run(()=>this.routeEvidence('west','survey')),!cape);
    if (!routes.west) button(west,'west-archive','查船匠留存的旧救援回执',()=>run(()=>this.routeEvidence('west','archive')),!cape);
    if (routes.west) text(parent,words.westReceipt);
    if (!routes.north && (routes.east || routes.west)) {
      heading(parent,'第七章 · 海图之外');
      text(parent,words.northIntro);
      const controls=actions(parent);
      if (routes.east) button(controls,'north-east','用东线登记与旧信对图',()=>run(()=>this.northRoute('east')),!cape);
      if (routes.west) button(controls,'north-west','用西线回执与旧信对图',()=>run(()=>this.northRoute('west')),!cape);
    }
  },
  iceOffice(parent,account,run) {
    const ending=account.ninthLight.ending;
    text(parent,'两处冰缘水域，任选一处减速记下实况。风浪不合适就往外退，改天再来。');
    for (const site of iceStations) {
      const recorded=ending[site.id], mark=this.iceMark(site), blocked=recorded?'':this.iceBlock(site);
      const group=actions(parent);
      if (mark) button(group,'ice-map-'+site.id,'标出'+site.name,()=>UI.locateOnChart(mark));
      if (!recorded) {
        button(group,'ice-read-'+site.id,'记录'+site.name+'实况',()=>run(()=>this.observeIce(site.id)),!!blocked);
        text(parent,site.name+'：'+(blocked || '现在可以记录。'),'story-source');
      } else text(parent,site.name+' · '+recorded.clock+' 已记下。','story-source');
    }
  },
  endingOffice(parent,account,port,run) {
    const ending=account.ninthLight.ending;
    const station=stationMark('north');
    if (!account.ninthLight.northStation) {
      text(parent,words.northStationRequest);
      if (station) button(actions(parent),'north-station-map','标出冰缘记录浮标',()=>UI.locateOnChart(station));
    } else {
      text(parent,words.northStationRead);
      if (account.ninthLight.northSource==='station') text(parent,words.northStationReturn);
      else if (ending.archive) button(actions(parent),'north-station-verify','请伊莱核对现场抄页',()=>run(()=>this.northernArchive()),port?.id!=='cape');
    }
    if (!ending.archive) {
      text(parent,words.iceIntro);
      const controls=actions(parent);
      button(controls,'north-map','标出北冕外海',()=>this.mark('polar-drift'));
      this.iceOffice(parent,account,run);
      if (iceReady(ending)) {
        text(parent,words.iceReturn);
        button(actions(parent),'north-archive','与伊莱核对最后手记和南归签收条',()=>run(()=>this.northernArchive()),port?.id!=='cape');
      }
      return;
    }
    text(parent,[words.finalJournal,words.returnReceipt,words.keeperReturn]);
    const place=this.endingPlace(), controls=actions(parent);
    button(controls,'bay-map','标出归帆湾泊位',()=>UI.locateOnChart(homeBayBerth));
    if (place==='bay') {
      text(parent,account.homeBay.owned?'船已停在归帆湾。灯塔就在栈桥后面。':'可以在归帆湾面板记下这个泊位，也可以只在这里写一页手记。');
      button(controls,'finish-lamp',endingNames.lamp,()=>run(()=>this.finish('lamp')),!account.homeBay.owned || (ending.choice?.kind==='lamp' && account.homeBay.lit));
    } else if (!place) text(parent,'在灯岬收帆停稳，或到归帆湾系好浮标，再写最后一页。');
    for (const kind of ['public','warning','private']) {
      button(controls,'finish-'+kind,endingNames[kind],()=>run(()=>this.finish(kind)),!place || (ending.choice?.kind===kind && ending.choice?.place===place));
    }
    if (ending.choice) text(parent,words['finish_'+ending.choice.kind]);
    if (ending.choice) text(parent,'手记仍随船保存。出海、回港、补完旧航迹，都照常。');
    if (!ending.south || !ending.west) {
      const detail=document.createElement('details'), summary=document.createElement('summary');
      detail.className='story-paper'; summary.textContent='再去看看另一片冰缘水域';
      summary.dataset.officeKey='story-remaining-ice'; detail.append(summary); parent.append(detail);
      detail.open=this.openPages.has('remaining-ice');
      detail.ontoggle=()=>{if(detail.isConnected) {if(detail.open)this.openPages.add('remaining-ice');else this.openPages.delete('remaining-ice');}};
      this.iceOffice(detail,account,run);
    }
  },
  endingPapers(parent,account) {
    const ending=account.ninthLight.ending;
    for (const site of iceStations) {
      const entry=ending[site.id];
      if (!entry) continue;
      this.paper(parent,'ice-'+site.id,site.name+'实况',[entry.clock+' · '+VoyageLog.coordinates(entry.x,entry.z),
        '风速 '+Math.round(entry.wind*1.944)+' 节，浪高 '+entry.waves.toFixed(1)+' 米。'],'亲历 · 船上测候');
      button(actions(parent),'ice-mark-'+site.id,'标记这次测候的船位',()=>UI.locateOnChart({
        id:'ice-reading-'+site.id,kind:'sounding',name:site.name+'实况',x:entry.x,z:entry.z,R:8,radius:25,description:entry.clock+' · 冰缘测候'
      }));
    }
    if (account.ninthLight.northStation) {
      const entry=account.ninthLight.northStation;
      this.paper(parent,'north-station','冰缘记录浮标',[words.northStationRead,entry.clock+' · '+VoyageLog.coordinates(entry.x,entry.z)],'亲历 · 现场抄页');
      button(actions(parent),'north-station-found','标记抄页水面',()=>UI.locateOnChart({
        id:'north-station-found',kind:'sounding',name:'冰缘记录浮标',x:entry.x,z:entry.z,R:8,radius:24,description:entry.clock
      }));
    }
    if (ending.archive) {
      const field=account.ninthLight.northSource==='station';
      this.paper(parent,'final-journal','观测站最后手记',words.finalJournal,field?'冰缘浮标抄页 · 与灯岬留底核对':'灯岬留底 · 北方观测站抄录');
      this.paper(parent,'return-receipt','南归签收条',words.returnReceipt,field?'冰缘浮标抄页 · 与灯岬回执核对':'灯岬留底 · 补给船签收抄录');
    }
    if (ending.first) this.paper(parent,'first-ending','第一次写下的归帆记录',words['finish_'+ending.first.kind],
      ending.first.clock+' · '+(ending.first.place==='bay'?'归帆湾':'灯岬港'));
    if (ending.choice && (ending.first.kind!==ending.choice.kind || ending.first.place!==ending.choice.place))
      this.paper(parent,'current-ending','后来添上的一页',words['finish_'+ending.choice.kind],
        ending.choice.clock+' · '+(ending.choice.place==='bay'?'归帆湾':'灯岬港'));
  },
  routePapers(parent,account) {
    const routes=account.ninthLight.routes, whale=routes.whale;
    if (whale) {
      this.paper(parent,'route-whale',whale.title,['南回海盆 · '+whale.clock+' · '+VoyageLog.coordinates(whale.x,whale.z),
        '鲸的游向约 '+String(whale.bearing).padStart(3,'0')+'°。'],whale.source==='photo'?'亲历 · 摄影记录':'亲历 · 观察笔记');
      button(actions(parent),'whale-mark','标记这次鲸群见闻的船位',()=>UI.locateOnChart({
        id:'route-whale',kind:'sounding',name:whale.title,x:whale.x,z:whale.z,R:8,radius:25,description:'南回海盆 · '+whale.clock
      }));
    }
    if (account.ninthLight.eastStation) {
      const entry=account.ninthLight.eastStation;
      this.paper(parent,'east-station','浮翠登记浮标',[words.eastStationRead,entry.clock+' · '+VoyageLog.coordinates(entry.x,entry.z)],'亲历 · 现场抄页');
      button(actions(parent),'east-station-found','标记抄页水面',()=>UI.locateOnChart({
        id:'east-station-found',kind:'sounding',name:'浮翠登记浮标',x:entry.x,z:entry.z,R:8,radius:24,description:entry.clock
      }));
    }
    if (routes.east) this.paper(parent,'east-register','旧邮站登记',words.eastRegister,
      routes.east==='station'?'浮翠浮标抄页 · 与灯岬留底核对':routes.east==='field'?'灯岬旧档 · 附本人鲸群见闻':'灯岬旧档 · 邮站抄录');
    if (account.ninthLight.relic) {
      const item=account.ninthLight.relic;
      this.paper(parent,'sextant-case','六分仪旧匣',[words.relicFound,item.clock+' · '+VoyageLog.coordinates(item.x,item.z)],'亲历 · 海峡南缘拾物');
      button(actions(parent),'relic-mark','标记拾取旧匣的水面',()=>UI.locateOnChart({
        id:'relic-found',kind:'sounding',name:'六分仪旧匣拾取处',x:item.x,z:item.z,R:8,radius:20,description:'海峡南缘 · '+item.clock
      }));
    }
    if (routes.west) this.paper(parent,'west-receipt','旧救援回执',routes.west==='relic'?[words.westReceipt,words.relicCompared]:words.westReceipt,
      routes.west==='relic'?'船匠旧档 · 与实物核对':routes.west==='survey'?'船匠旧档 · 附本人测候回执':'船匠旧档 · 救援抄录');
    const reading=account.weatherSurvey.receipt?.reading;
    if (['survey','relic'].includes(routes.west) && reading) {
      this.paper(parent,'west-reading','这一次的海峡实况',[
        (reading.site==='channel-station'?'风口测候区':'海峡南缘测候区')+' · '+VoyageLog.coordinates(reading.x,reading.z),
        '风速 '+Math.round(reading.wind*1.944)+' 节，浪高 '+reading.waves.toFixed(1)+' 米。'
      ],'亲历 · 已交回外海测候簿');
      button(actions(parent),'survey-mark','标记这次测候的船位',()=>UI.locateOnChart({
        id:'route-survey',kind:'sounding',name:'海峡测候',x:reading.x,z:reading.z,R:8,radius:25,description:'外海测候回执'
      }));
    }
    if (routes.north) this.paper(parent,'north-route','北行航迹',[words.northKeeper,words.northRoute],
      (routes.north==='east'?'东线旧登记':'西线旧救援回执')+' · 与四十七号旧信对照');
  },
  dateCards(parent) {
    const cards=document.createElement('div'); cards.className='story-dates'; parent.append(cards);
    for (const [title,body] of [['信纸的旧落款',words.mailOldDate],['外封的交接印',words.mailNewDate]]) {
      const card=document.createElement('section'); heading(card,title); text(card,body); cards.append(card);
    }
  }
};

export { NinthLight };

