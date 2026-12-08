import { Ledger } from '../storage/ledger.js';
import { PortOffice } from './port-office.js';
import { Chart } from '../navigation/chart.js';
import { UI } from '../ui/hud.js';
import { byId, officeIcon, setReadout } from '../ui/dom.js';
import { CampShore } from '../camping/shore.js';
import { isVoyagePreview } from '../voyage/catalog.js';
import {
  ninthLightBook, coastalWork, acceptKeeperLetter, recordPineLog,
  comparePineLog, recordMailDates, leaveCampNote, storyChapter
} from './ninth-light-book.js';
import { migrationReady, readMigrationArchive, compareMigration, readRouteEvidence, compareNorthRoute } from './ninth-light-book.js';
import { VoyageLog } from '../journal/voyage-log.js';
import { ninthLightText as words } from './ninth-light-text.js';

const chapters=['靠海而生','岛上的一夜','云镜海的邮差','潮声里的星光','旧航迹的两端','风暴海峡','海图之外','世界尽头的冰川'];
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

// Three chapters use the existing harbour, camping and mail systems.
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
      return readRouteEvidence(account,side,source)?(side==='east'?'旧邮站登记已夹进手记。':'旧救援回执已夹进手记。'):'这份纸页已经收好了。';
    });
  },
  northRoute(side) {
    return Ledger.change(account=>{
      PortOffice.requirePort('cape');
      return compareNorthRoute(account,side)?'伊莱把北行航迹描进了海图。':'北行航迹已经记好了。';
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
    if (!port || !this.book.tracking || this.book.routes.north || !this.book.letter && !coastalWork(Ledger.state)) return null;
    const detail=!this.book.letter?'灯时表里夹着老周留给你的信。':
      !this.book.pine?'松岛木凳旁的旧手记，还没翻过。':
      !this.book.compared?'带来的纸页可以和灯岬值夜簿对一对。':
      !this.book.mail?'四十七号邮袋的去处，在海上邮栈。':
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
    text(page,body); parent.append(page);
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
    heading(current,chapter===5?'第五、六章 · 旧航迹的两端':'第'+chapter+'章 · '+chapters[chapter-1]);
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
    if (book.note) this.paper(collected,'note','留在木凳下的便条',
      book.note==='welcome'?words.noteWelcome:words.noteWeather,'你在风剪松岛留下的字');
    if (!book.letter && !book.pine && !migrationReady(migration)) text(collected,'纸页还空着。');
    if (book.letter || book.pine || migrationReady(migration)) {
      button(actions(section),'track',book.tracking?'收起靠港提醒':'恢复靠港提醒',()=>run(()=>this.toggleTracking()));
    }
  },
  routeOffice(parent,account,port,run) {
    const routes=account.ninthLight.routes, cape=port?.id==='cape';
    if (routes.north) {
      text(parent,words.northRoute);
      const controls=actions(parent);
      button(controls,'north-map','标出北冕外海',()=>this.mark('polar-drift'));
      text(parent,'可以继续查另一条旧航迹，再出发。');
    }
    if (!cape) button(actions(parent),'cape-map','标出灯岬港',()=>this.mark('cape'));
    heading(parent,'第五章 · 鲸群经过的地方');
    text(parent,words.migrationEast);
    text(parent,routes.whale?words.whaleReturn:words.whaleRequest);
    const east=actions(parent);
    button(east,'east-map','标出南回海盆',()=>this.mark('lantern-gyre'));
    button(east,'atoll-map','标出浮翠环礁',()=>this.mark('verdant-atoll'));
    button(east,'journal','翻开航海图册',()=>PortOffice.visit('journal'));
    if (routes.whale && routes.east!=='field')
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
    if (account.weatherSurvey.receipt && routes.west!=='survey')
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
  routePapers(parent,account) {
    const routes=account.ninthLight.routes, whale=routes.whale;
    if (whale) {
      this.paper(parent,'route-whale',whale.title,['南回海盆 · '+whale.clock+' · '+VoyageLog.coordinates(whale.x,whale.z),
        '鲸的游向约 '+String(whale.bearing).padStart(3,'0')+'°。'],whale.source==='photo'?'亲历 · 摄影记录':'亲历 · 观察笔记');
      button(actions(parent),'whale-mark','标记这次鲸群见闻的船位',()=>UI.locateOnChart({
        id:'route-whale',kind:'sounding',name:whale.title,x:whale.x,z:whale.z,R:8,radius:25,description:'南回海盆 · '+whale.clock
      }));
    }
    if (routes.east) this.paper(parent,'east-register','旧邮站登记',words.eastRegister,
      routes.east==='field'?'灯岬旧档 · 附本人鲸群见闻':'灯岬旧档 · 邮站抄录');
    if (routes.west) this.paper(parent,'west-receipt','旧救援回执',words.westReceipt,
      routes.west==='survey'?'船匠旧档 · 附本人测候回执':'船匠旧档 · 救援抄录');
    const reading=account.weatherSurvey.receipt?.reading;
    if (routes.west==='survey' && reading) {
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

